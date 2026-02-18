#!/usr/bin/env ts-node
// tests/benchmarks/benchmark-runner.ts
//
// Standalone benchmark harness. NOT a Jest test — uses the real OpenAI API.
// Ingests documents from public datasets, runs extraction, scores against ground truth.
//
// Usage: npx ts-node tests/benchmarks/benchmark-runner.ts
//   OR:  npm run benchmark
//
// Requires:
//   - OPENAI_API_KEY in environment
//   - Postgres running (benchmark DB)
//   - Data downloaded: npm run benchmark:download
//   - Ground truth curated: npm run benchmark:curate

import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { createAIClient, AIClient } from '../../src/ai/client';
import { extractText, isImageFile } from '../../src/services/text-extractor';
import { ingest } from '../../src/services/ingestion';
import { processDocument } from '../../src/services/worker';
import { loadDatasetGroundTruth } from './ground-truth-loader';
import { scoreDocument, scoreDataset, formatReport } from './metrics';
import {
  DATASETS,
  BENCHMARK_DB_URL,
  BENCHMARK_CONCURRENCY,
  DatasetName,
  DatasetDefinition,
  GroundTruthDocument,
  GroundTruthValue,
  DocumentScore,
  BenchmarkReport,
} from './benchmark.config';

// --- Database setup ---

async function createPool(): Promise<Pool> {
  const pool = new Pool({ connectionString: BENCHMARK_DB_URL });
  // Verify connection
  await pool.query('SELECT 1');
  return pool;
}

async function runMigrations(pool: Pool): Promise<void> {
  const migrationsDir = path.resolve(__dirname, '../../src/db/migrations');
  const files = fs.readdirSync(migrationsDir).sort();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  for (const file of files) {
    if (!file.endsWith('.sql')) continue;
    const { rows } = await pool.query('SELECT 1 FROM _migrations WHERE name = $1', [file]);
    if (rows.length > 0) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    await pool.query(sql);
    await pool.query('INSERT INTO _migrations (name) VALUES ($1)', [file]);
  }
}

async function resetBenchmarkDb(pool: Pool): Promise<void> {
  await pool.query(`
    TRUNCATE extracted_fields, extractions, extraction_queue, documents,
             document_type_examples, document_types CASCADE
  `);
}

// --- Concurrency pool ---

async function processWithConcurrency<T>(
  items: T[],
  fn: (item: T, index: number) => Promise<void>,
  concurrency: number
): Promise<void> {
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const currentIndex = index++;
      await fn(items[currentIndex], currentIndex);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
}

// --- Few-shot examples ---

async function seedExamples(
  pool: Pool,
  typeId: string,
  examples: Array<{ content: string; label: 'positive' | 'negative'; notes: string }>,
): Promise<void> {
  await pool.query('DELETE FROM document_type_examples WHERE document_type_id = $1', [typeId]);
  for (const ex of examples) {
    await pool.query(
      'INSERT INTO document_type_examples (document_type_id, content, label, notes) VALUES ($1, $2, $3, $4)',
      [typeId, ex.content, ex.label, ex.notes],
    );
  }
}

const RECEIPT_EXAMPLE_MINIMAL = `Fried Rice                    35,000
Ice Tea              2        16,000

Subtotal            51,000
Tax (10%)            5,100
Total               56,100`;

const RECEIPT_EXAMPLE_FULL = `SUNSHINE BAKERY
22 Main St

Croissant        2    $7.00
Latte            1    $5.50
Muffin           1    $3.25

Subtotal:  $15.75
Tax (8%):   $1.26
Total:     $17.01

Cash
Change: $2.99
Thank you!`;

const RECEIPT_NEGATIVE_INVOICE = `INVOICE #INV-2024-0847
Date: March 15, 2024

From: Pacific Supply Co.
      800 Harbor Blvd, Suite 300
      Long Beach, CA 90802

Bill To: Greenfield Manufacturing
         1200 Industrial Pkwy
         Anaheim, CA 92801

Item                    Qty    Unit Price    Amount
Steel brackets           50       $12.50    $625.00
Mounting hardware       100        $3.75    $375.00

                              Subtotal:  $1,000.00
                              Tax (9%):     $90.00
                              Total Due: $1,090.00

Payment Terms: Net 30
Due Date: April 14, 2024`;

// --- Document type seeding ---

async function seedDocumentType(
  pool: Pool,
  typeName: string
): Promise<string> {
  switch (typeName) {
    case 'Receipt': return seedReceiptType(pool);
    case 'Contract': return seedContractType(pool);
    case 'Invoice': return seedInvoiceType(pool);
    case 'Registration Form': return seedRegistrationFormType(pool);
    case 'Financial Report': return seedFinancialReportType(pool);
    default: throw new Error(`Unknown document type: ${typeName}`);
  }
}

async function seedReceiptType(pool: Pool): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO document_types (name, description, version, is_active, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [
      'Receipt',
      'A proof-of-purchase document issued by a merchant at the point of sale.',
      1,
      true,
      JSON.stringify({
        keywords: ['receipt', 'transaction', 'cash', 'credit card', 'change due', 'thank you', 'subtotal', 'total'],
        structural_patterns: [
          'short format, typically under 20 lines',
          'lists items with prices, often food or retail goods',
          'shows subtotal, tax, and total',
          'may include payment method and change',
          'no vendor address block or invoice number header',
        ],
        negative_indicators: ['invoice number', 'purchase order', 'ship to', 'net 30', 'bill to', 'due date', 'payment terms', 'remittance'],
        expected_sections: ['merchant_info', 'items', 'totals', 'payment_info'],
      }),
      JSON.stringify({
        fields: [
          { name: 'merchant_name', type: 'string', required: true, description: 'Name of the merchant or store' },
          { name: 'date', type: 'date', required: true, description: 'Transaction date' },
          {
            name: 'items', type: 'array', required: true, description: 'Purchased items',
            items: {
              fields: [
                { name: 'description', type: 'string', required: true, description: 'Item name or description' },
                { name: 'quantity', type: 'number', required: true, description: 'Quantity purchased' },
                { name: 'price', type: 'number', required: true, description: 'Price for this line' },
              ],
            },
          },
          { name: 'subtotal', type: 'number', required: false, description: 'Sum before tax' },
          { name: 'tax', type: 'number', required: false, description: 'Tax amount' },
          { name: 'total', type: 'number', required: true, description: 'Total amount charged' },
          { name: 'payment_method', type: 'string', required: false, description: 'How the customer paid' },
        ],
      }),
    ],
  );
  const typeId = rows[0].id;
  await seedExamples(pool, typeId, [
    { content: RECEIPT_EXAMPLE_MINIMAL, label: 'positive', notes: 'Minimal receipt — just items, subtotal, tax, total. No merchant name or payment method.' },
    { content: RECEIPT_EXAMPLE_FULL, label: 'positive', notes: 'Full receipt with merchant name, payment method, and change due.' },
    { content: RECEIPT_NEGATIVE_INVOICE, label: 'negative', notes: 'Invoice — NOT a receipt. Has invoice number, vendor address, bill-to, payment terms.' },
  ]);
  return typeId;
}

async function seedContractType(pool: Pool): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO document_types (name, description, version, is_active, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [
      'Contract',
      'A legal agreement between two or more parties outlining obligations, terms, compensation, and governing law.',
      1,
      true,
      JSON.stringify({
        keywords: ['contract', 'agreement', 'parties', 'effective date', 'termination', 'governing law', 'whereas', 'hereinafter'],
        structural_patterns: ['begins with identification of contracting parties', 'contains numbered clauses or articles', 'includes signature block with dates'],
        negative_indicators: ['invoice', 'receipt', 'purchase order', 'resume'],
        expected_sections: ['parties', 'recitals', 'terms_and_conditions', 'compensation', 'termination', 'signatures'],
      }),
      JSON.stringify({
        fields: [
          { name: 'contract_number', type: 'string', required: true, description: 'Unique contract identifier' },
          { name: 'party_a', type: 'string', required: true, description: 'The first named party in the agreement, usually the Disclosing Party. Include the full legal entity name (Inc., LLC, Corp., Ltd., etc.)' },
          { name: 'party_b', type: 'string', required: true, description: 'The second named party, usually the Receiving Party. Include the full legal entity name (Inc., LLC, Corp., Ltd., etc.)' },
          { name: 'effective_date', type: 'date', required: true, description: 'The date this agreement becomes effective. Look for "Effective Date:", "dated as of", or the date near the signature block. Format: YYYY-MM-DD' },
          { name: 'termination_date', type: 'date', required: false, description: 'Date the contract ends' },
          { name: 'contract_value', type: 'number', required: false, description: 'Total monetary value' },
          { name: 'governing_law', type: 'string', required: false, description: 'The U.S. state or jurisdiction whose laws govern this agreement. Look for "governed by the laws of" or a "Governing Law" section. Return only the state or jurisdiction name (e.g. "Delaware", "New York", "State of California")' },
          { name: 'terms_summary', type: 'string', required: false, description: 'The duration or term of the agreement. Look for "Term" or "Duration" sections. Return as a simple duration like "2 years", "12 months". If perpetual, return "perpetual"' },
        ],
      }),
    ],
  );
  return rows[0].id;
}

async function seedInvoiceType(pool: Pool): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO document_types (name, description, version, is_active, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [
      'Invoice',
      'A commercial document requesting payment for goods or services rendered.',
      1,
      true,
      JSON.stringify({
        keywords: ['invoice', 'bill to', 'ship to', 'due date', 'payment terms', 'net 30', 'invoice number', 'po number'],
        structural_patterns: [
          'vendor information with full address at top',
          'itemized table of goods/services with formal headers',
          'subtotal/tax/total at bottom',
          'includes invoice number and billing address',
        ],
        negative_indicators: ['receipt', 'thank you for your purchase', 'change due', 'cash register', 'order #', 'transaction #'],
        expected_sections: ['vendor_info', 'billing_info', 'line_items', 'totals'],
      }),
      JSON.stringify({
        fields: [
          { name: 'invoice_number', type: 'string', required: true, description: 'Unique invoice identifier' },
          { name: 'vendor_name', type: 'string', required: true, description: 'Name of the vendor or supplier' },
          { name: 'issue_date', type: 'date', required: true, description: 'Date the invoice was issued' },
          { name: 'due_date', type: 'date', required: false, description: 'Payment due date' },
          {
            name: 'line_items', type: 'array', required: true, description: 'Line items on the invoice',
            items: {
              fields: [
                { name: 'description', type: 'string', required: true, description: 'Item description' },
                { name: 'quantity', type: 'number', required: true, description: 'Quantity' },
                { name: 'unit_price', type: 'number', required: true, description: 'Price per unit' },
              ],
            },
          },
          { name: 'subtotal', type: 'number', required: false, description: 'Sum before tax' },
          { name: 'tax', type: 'number', required: false, description: 'Tax amount' },
          { name: 'total_amount', type: 'number', required: true, description: 'Total amount due' },
          { name: 'currency', type: 'string', required: false, description: 'Currency code' },
          { name: 'payment_terms', type: 'string', required: false, description: 'Payment terms' },
        ],
      }),
    ],
  );
  return rows[0].id;
}

async function seedRegistrationFormType(pool: Pool): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO document_types (name, description, version, is_active, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [
      'Registration Form',
      'A government registration form filed under the Foreign Agents Registration Act (FARA).',
      1,
      true,
      JSON.stringify({
        keywords: ['registration', 'registrant', 'foreign principal', 'FARA', 'Department of Justice', 'registration statement'],
        structural_patterns: ['numbered form fields', 'registration number at top', 'signature block with title'],
        negative_indicators: ['invoice', 'receipt', 'contract', 'agreement'],
        expected_sections: ['registrant_info', 'foreign_principal', 'filing_info'],
      }),
      JSON.stringify({
        fields: [
          { name: 'registration_number', type: 'string', required: true, description: 'FARA registration number' },
          { name: 'registrant_name', type: 'string', required: true, description: 'Name of the registrant' },
          { name: 'file_date', type: 'date', required: true, description: 'Date the form was filed' },
          { name: 'signer_name', type: 'string', required: false, description: 'Name of the person who signed the form' },
          { name: 'foreign_principal_name', type: 'string', required: false, description: 'Name of the foreign principal' },
          { name: 'signer_title', type: 'string', required: false, description: 'Title of the signer' },
        ],
      }),
    ],
  );
  return rows[0].id;
}

async function seedFinancialReportType(pool: Pool): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO document_types (name, description, version, is_active, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [
      'Financial Report',
      'An annual report or financial statement from a registered charity, including income and expenditure.',
      1,
      true,
      JSON.stringify({
        keywords: ['charity', 'annual report', 'trustees', 'income', 'expenditure', 'charitable objects', 'charity commission'],
        structural_patterns: ['charity name and number at top', 'financial tables with income and expenditure', 'signed by trustees'],
        negative_indicators: ['invoice', 'receipt', 'contract', 'purchase order'],
        expected_sections: ['charity_info', 'financial_summary', 'trustees_report'],
      }),
      JSON.stringify({
        fields: [
          { name: 'charity_name', type: 'string', required: true, description: 'The full official name of the charity as registered' },
          { name: 'charity_number', type: 'string', required: true, description: 'Registered charity number (e.g. "1234567")' },
          { name: 'address', type: 'string', required: false, description: 'Registered office address of the charity. Look for "Registered office" or "Principal office". Include street, city/town, and postcode' },
          { name: 'income', type: 'number', required: true, description: 'Total annual income for the reporting period in British pounds (GBP). Look for "Total income", "Total funds received", or the grand total on the income side of the financial statements. Return as a plain number without currency symbol' },
          { name: 'spending', type: 'number', required: true, description: 'Total annual expenditure for the reporting period in British pounds (GBP). Look for "Total expenditure", "Total resources expended", or the grand total on the expenditure side. Return as a plain number without currency symbol' },
          { name: 'report_date', type: 'date', required: true, description: 'Date of the report or financial year end. Look for "Year ended" or "Period ended". Format: YYYY-MM-DD' },
        ],
      }),
    ],
  );
  return rows[0].id;
}

// --- Document processing ---

async function loadDocumentText(
  dataset: DatasetDefinition,
  sourceFile: string,
  aiClient: AIClient
): Promise<string> {
  const fullPath = path.join(path.resolve(__dirname, '../fixtures/public'), sourceFile);

  if (!fs.existsSync(fullPath)) {
    throw new Error(`Source file not found: ${fullPath}. Run npm run benchmark:download first.`);
  }

  const buffer = fs.readFileSync(fullPath);
  const filename = path.basename(fullPath);

  return extractText(buffer, filename, aiClient);
}

// --- Progress tracking ---

function formatEta(startTime: number, completed: number, total: number): string {
  if (completed === 0) return 'calculating...';
  const elapsed = Date.now() - startTime;
  const rate = completed / elapsed;
  const remaining = (total - completed) / rate;
  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return `${minutes}m${seconds}s`;
}

// --- Reliability tracking ---

interface DatasetReliability {
  totalDocuments: number;
  successfulExtractions: number;
  duplicates: number;
  errors: { type: string; count: number }[];
}

// --- File persistence for benchmark docs ---

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

async function saveSourceFile(
  pool: Pool,
  documentId: string,
  sourceFile: string
): Promise<void> {
  try {
    const sourcePath = path.join(path.resolve(__dirname, '../fixtures/public'), sourceFile);
    if (!fs.existsSync(sourcePath)) return;

    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const ext = path.extname(sourceFile).toLowerCase();
    const destPath = path.join(UPLOADS_DIR, `${documentId}${ext}`);
    fs.copyFileSync(sourcePath, destPath);

    const relativePath = `uploads/${documentId}${ext}`;
    await pool.query(
      `UPDATE documents SET original_file_path = $1 WHERE id = $2`,
      [relativePath, documentId]
    );
  } catch (err) {
    console.error(`  Failed to save source file for ${documentId}:`, err);
  }
}

async function benchmarkDataset(
  pool: Pool,
  aiClient: AIClient,
  dataset: DatasetDefinition
): Promise<{ scores: DocumentScore[]; reliability: DatasetReliability }> {
  // Load ground truth
  const groundTruth = loadDatasetGroundTruth(dataset.groundTruthDir);
  if (groundTruth.length === 0) {
    console.log(`  [${dataset.name}] No ground truth found. Run npm run benchmark:curate first.`);
    return { scores: [], reliability: { totalDocuments: 0, successfulExtractions: 0, duplicates: 0, errors: [] } };
  }

  // Seed the document type
  await seedDocumentType(pool, dataset.documentType);

  const scores: DocumentScore[] = [];
  const startTime = Date.now();
  let completed = 0;
  let successfulExtractions = 0;
  let duplicates = 0;
  const errorCounts: Record<string, number> = {};

  // Process documents with concurrency
  await processWithConcurrency(
    groundTruth,
    async (gt: GroundTruthDocument, index: number) => {
      const docLabel = `${dataset.name}/${gt.id}`;
      try {
        console.log(`  Processing ${docLabel}...`);

        const text = await loadDocumentText(dataset, gt.sourceFile, aiClient);

        // Ingest
        const result = await ingest(pool, { text, source_filename: gt.sourceFile });
        if (result.is_duplicate) {
          console.log(`  [${docLabel}] Skipped (duplicate).`);
          duplicates++;
          return;
        }

        // Save source file for UI browsing
        if (KEEP_DATA) {
          await saveSourceFile(pool, result.doc.id, gt.sourceFile);
        }

        // Process through pipeline (classify + extract) with retry for rate limits
        await processDocument(pool, aiClient, result.doc.id);

        // Read back extraction results
        const { rows: extractions } = await pool.query(
          `SELECT extracted_data FROM extractions WHERE document_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [result.doc.id],
        );

        if (extractions.length === 0) {
          console.log(`  [${docLabel}] No extraction produced (classification may have failed).`);
          errorCounts['classification_failure'] = (errorCounts['classification_failure'] || 0) + 1;
          scores.push(scoreDocument(gt, {}, dataset.fieldTypes));
          completed++;
          return;
        }

        const actual = extractions[0].extracted_data as Record<string, GroundTruthValue>;
        const score = scoreDocument(gt, actual, dataset.fieldTypes);
        scores.push(score);
        successfulExtractions++;

        completed++;
        const eta = formatEta(startTime, completed, groundTruth.length);
        console.log(`  [${docLabel}] F1=${score.f1.toFixed(3)} (${completed}/${groundTruth.length}, ETA: ${eta})`);
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        console.error(`  [${docLabel}] ERROR: ${errorMsg}`);

        // Categorize error
        const errorType = errorMsg.includes('rate limit') || errorMsg.includes('429')
          ? 'rate_limit'
          : errorMsg.includes('API') || errorMsg.includes('openai')
          ? 'api_failure'
          : 'other';
        errorCounts[errorType] = (errorCounts[errorType] || 0) + 1;

        // Score with empty actual so the document is counted
        scores.push(scoreDocument(gt, {}, dataset.fieldTypes));
        completed++;
      }
    },
    BENCHMARK_CONCURRENCY
  );

  const reliability: DatasetReliability = {
    totalDocuments: groundTruth.length,
    successfulExtractions,
    duplicates,
    errors: Object.entries(errorCounts).map(([type, count]) => ({ type, count })),
  };

  return { scores, reliability };
}

// --- Main ---

const KEEP_DATA = process.env.BENCHMARK_KEEP_DATA === 'true';

async function seedAllDocumentTypes(pool: Pool): Promise<void> {
  const seenTypes = new Set<string>();
  for (const dataset of Object.values(DATASETS)) {
    if (seenTypes.has(dataset.documentType)) continue;
    seenTypes.add(dataset.documentType);
    await seedDocumentType(pool, dataset.documentType);
  }
}

async function main(): Promise<void> {
  console.log('=== Gently Extract Benchmark ===\n');
  console.log(`Concurrency: ${BENCHMARK_CONCURRENCY} parallel docs (set BENCHMARK_CONCURRENCY to adjust)`);
  if (KEEP_DATA) {
    console.log('Keep data mode: ON (results will persist for browsing)');
    console.log(`  Browse after run: DATABASE_URL=${BENCHMARK_DB_URL} npm run dev`);
  }
  console.log('');

  // Check for API key
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error('ERROR: OPENAI_API_KEY not set. Benchmarks require real API calls.');
    process.exit(1);
  }

  const aiClient = createAIClient(apiKey, {
    maxRetries: 10,
    maxConcurrentRequests: 3,
  });
  const pool = await createPool();

  try {
    // Setup
    console.log('Setting up benchmark database...');
    await runMigrations(pool);
    await resetBenchmarkDb(pool);

    if (KEEP_DATA) {
      // Seed all document types upfront so classification works across types
      console.log('Seeding all document types...');
      await seedAllDocumentTypes(pool);
    }

    const report: BenchmarkReport = {
      timestamp: new Date().toISOString(),
      datasets: [],
      overallF1: 0,
    };

    const totalStart = Date.now();

    // Run each dataset
    for (const [name, dataset] of Object.entries(DATASETS)) {
      console.log(`\n--- ${name} (${dataset.docCount} docs) ---`);

      // Check if ground truth exists
      const manifestPath = path.join(dataset.groundTruthDir, 'manifest.json');
      if (!fs.existsSync(manifestPath)) {
        console.log(`  Skipping ${name}: no ground truth found. Run npm run benchmark:curate.`);
        continue;
      }

      const { scores: docScores, reliability } = await benchmarkDataset(pool, aiClient, dataset);
      if (docScores.length === 0) continue;

      const datasetScore = scoreDataset(name as DatasetName, docScores, dataset.fieldTypes);

      // Exclude datasets where all ground truth values are null (no real data to score)
      const hasNonNullExpected = datasetScore.fieldScores.some(fs => fs.totalExpected > 0);
      if (!hasNonNullExpected) {
        console.warn(`  WARNING: ${name} has no non-null expected values in ground truth. Excluding from overall F1.`);
        continue;
      }

      report.datasets.push(datasetScore);

      const successRate = reliability.totalDocuments > 0
        ? ((reliability.successfulExtractions / reliability.totalDocuments) * 100).toFixed(1)
        : '0.0';
      console.log(`  ${name} complete: F1=${datasetScore.macroF1.toFixed(3)} (${docScores.length} scored, ${successRate}% extraction success)`);
      if (reliability.duplicates > 0) {
        console.log(`  ${name} duplicates: ${reliability.duplicates}`);
      }
      if (reliability.errors.length > 0) {
        console.log(`  ${name} errors: ${reliability.errors.map(e => `${e.type}=${e.count}`).join(', ')}`);
      }

      if (!KEEP_DATA) {
        // Reset DB between datasets to avoid cross-contamination
        await resetBenchmarkDb(pool);
      }
    }

    // Compute overall F1
    if (report.datasets.length > 0) {
      report.overallF1 =
        report.datasets.reduce((sum, ds) => sum + ds.macroF1, 0) / report.datasets.length;
    }

    const totalElapsed = ((Date.now() - totalStart) / 1000).toFixed(0);
    console.log(`\nTotal time: ${totalElapsed}s`);

    // Print report
    console.log(formatReport(report));

    // Save report
    const reportsDir = path.resolve(__dirname, 'reports');
    fs.mkdirSync(reportsDir, { recursive: true });
    const reportPath = path.join(reportsDir, `benchmark-${Date.now()}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
    console.log(`Report saved to ${reportPath}`);

    if (KEEP_DATA) {
      console.log(`\nData preserved in benchmark DB. Browse with:`);
      console.log(`  DATABASE_URL=${BENCHMARK_DB_URL} npm run dev`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
