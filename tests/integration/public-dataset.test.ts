import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { getTestPool, resetTestDb, closeTestDb } from '../helpers/test-db';
import { mockClassificationResponse, mockExtractionResponse } from '../helpers/mock-openai';
import { ingest } from '../../src/services/ingestion';
import { processDocument } from '../../src/services/worker';
import { AIClient } from '../../src/ai/client';
import { loadDatasetGroundTruth } from '../benchmarks/ground-truth-loader';
import { DATASETS } from '../benchmarks/benchmark.config';

const PUBLIC_FIXTURES = path.resolve(__dirname, '../fixtures/public');

const mockChatJSON = jest.fn();
const mockVision = jest.fn();
const mockAIClient: AIClient = { chatJSON: mockChatJSON, vision: mockVision };

let pool: Pool;

beforeAll(async () => {
  pool = getTestPool();
  await resetTestDb();
});

afterEach(async () => {
  mockChatJSON.mockReset();
  mockVision.mockReset();
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

// --- Helper: seed a document type and return its ID ---

async function seedType(name: string, schema: Record<string, unknown>, config: Record<string, unknown>): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO document_types (name, description, version, is_active, classification_config, extraction_schema)
     VALUES ($1, $2, 1, true, $3, $4)
     ON CONFLICT (name) DO UPDATE SET extraction_schema = $4, updated_at = NOW()
     RETURNING id`,
    [name, `${name} documents`, JSON.stringify(config), JSON.stringify(schema)],
  );
  return rows[0].id;
}

// --- Kleister-NDA: text files, no OCR needed ---

const kleisterTextDir = path.join(PUBLIC_FIXTURES, 'kleister-nda/text');
const kleisterAvailable = fs.existsSync(kleisterTextDir) &&
  fs.readdirSync(kleisterTextDir).filter(f => f.endsWith('.txt')).length > 0;

const describeKleister = kleisterAvailable ? describe : describe.skip;

describeKleister('public dataset: kleister-nda', () => {
  it('ingests a real NDA text file and processes through pipeline', async () => {
    const textFiles = fs.readdirSync(kleisterTextDir).filter(f => f.endsWith('.txt')).sort();
    const firstFile = textFiles[0];
    const text = fs.readFileSync(path.join(kleisterTextDir, firstFile), 'utf-8');

    // Seed Contract type
    const typeId = await seedType('Contract', {
      fields: [
        { name: 'contract_number', type: 'string', required: true, description: 'Contract ID' },
        { name: 'party_a', type: 'string', required: true, description: 'First party' },
        { name: 'party_b', type: 'string', required: true, description: 'Second party' },
        { name: 'effective_date', type: 'date', required: true, description: 'Effective date' },
        { name: 'governing_law', type: 'string', required: false, description: 'Governing law' },
        { name: 'terms_summary', type: 'string', required: false, description: 'Terms summary' },
      ],
    }, {
      keywords: ['agreement', 'parties', 'nda', 'confidential'],
      structural_patterns: ['numbered clauses'],
      negative_indicators: ['invoice', 'receipt'],
      expected_sections: ['parties', 'terms'],
    });

    // Mock classification
    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: typeId, type_name: 'Contract', confidence: 0.93 }),
    );

    // Mock extraction with realistic NDA fields (use mockResolvedValue, not Once,
    // because real NDAs have no blank lines so chunker may hardSplit into multiple chunks)
    mockChatJSON.mockResolvedValue(
      mockExtractionResponse({
        fields: {
          contract_number: null,
          party_a: 'Acme Corp',
          party_b: 'Beta LLC',
          effective_date: '2023-01-15',
          governing_law: 'Delaware',
          terms_summary: '2 years',
        },
        field_confidences: {
          party_a: 0.92,
          party_b: 0.88,
          effective_date: 0.95,
          governing_law: 0.85,
          terms_summary: 0.80,
        },
      }),
    );

    // Ingest
    const result = await ingest(pool, { text, source_filename: firstFile });
    expect(result.is_duplicate).toBe(false);
    expect(result.doc.word_count).toBeGreaterThan(50); // Real NDAs are substantial

    // Process
    await processDocument(pool, mockAIClient, result.doc.id);

    // Verify status
    const { rows: docs } = await pool.query('SELECT status FROM documents WHERE id = $1', [result.doc.id]);
    expect(docs[0].status).toBe('extracted');

    // Verify extraction stored
    const { rows: extractions } = await pool.query(
      'SELECT extracted_data FROM extractions WHERE document_id = $1',
      [result.doc.id],
    );
    expect(extractions).toHaveLength(1);
    expect(extractions[0].extracted_data).toHaveProperty('party_a');
  });

  it('handles multi-page NDA with chunking', async () => {
    const textFiles = fs.readdirSync(kleisterTextDir).filter(f => f.endsWith('.txt')).sort();
    // Find a longer document (real NDAs are typically multi-page)
    let longestFile = textFiles[0];
    let longestSize = 0;
    for (const f of textFiles) {
      const size = fs.statSync(path.join(kleisterTextDir, f)).size;
      if (size > longestSize) { longestSize = size; longestFile = f; }
    }

    const text = fs.readFileSync(path.join(kleisterTextDir, longestFile), 'utf-8');

    const typeId = await seedType('Contract', {
      fields: [
        { name: 'party_a', type: 'string', required: true, description: 'First party' },
        { name: 'effective_date', type: 'date', required: true, description: 'Effective date' },
      ],
    }, {
      keywords: ['agreement', 'nda'],
      structural_patterns: [],
      negative_indicators: [],
      expected_sections: [],
    });

    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: typeId, type_name: 'Contract', confidence: 0.90 }),
    );

    // The extractor may be called multiple times if the document is chunked
    mockChatJSON.mockResolvedValue(
      mockExtractionResponse({
        fields: { party_a: 'Test Corp', effective_date: '2023-06-01' },
        field_confidences: { party_a: 0.90, effective_date: 0.88 },
      }),
    );

    const result = await ingest(pool, { text, source_filename: longestFile });
    await processDocument(pool, mockAIClient, result.doc.id);

    const { rows: docs } = await pool.query('SELECT status FROM documents WHERE id = $1', [result.doc.id]);
    expect(docs[0].status).toBe('extracted');
  });
});

// --- CORD: receipt images with annotations containing OCR text ---

const cordAnnDir = path.join(PUBLIC_FIXTURES, 'cord/annotations');
const cordAvailable = fs.existsSync(cordAnnDir) &&
  fs.readdirSync(cordAnnDir).filter(f => f.endsWith('.json')).length > 0;

const describeCord = cordAvailable ? describe : describe.skip;

describeCord('public dataset: cord receipts', () => {
  it('processes a receipt with OCR text from CORD annotation', async () => {
    const annFiles = fs.readdirSync(cordAnnDir).filter(f => f.endsWith('.json')).sort();
    const raw = JSON.parse(fs.readFileSync(path.join(cordAnnDir, annFiles[0]), 'utf-8'));

    // Extract OCR text from CORD annotation (valid_line contains word-level text)
    let ocrText = '';
    if (raw.valid_line) {
      ocrText = raw.valid_line.map((line: { words: { text: string }[] }) =>
        line.words.map((w: { text: string }) => w.text).join(' ')
      ).join('\n');
    } else if (raw.text) {
      // Some CORD formats have a text field directly
      ocrText = typeof raw.text === 'string' ? raw.text : JSON.stringify(raw.text);
    } else {
      // Fallback: stringify the annotation
      ocrText = JSON.stringify(raw.gt_parse || raw);
    }

    const typeId = await seedType('Receipt', {
      fields: [
        { name: 'merchant_name', type: 'string', required: true, description: 'Merchant' },
        { name: 'total', type: 'number', required: true, description: 'Total amount' },
        {
          name: 'items', type: 'array', required: true, description: 'Items',
          items: { fields: [
            { name: 'description', type: 'string', required: true, description: 'Item name' },
            { name: 'price', type: 'number', required: true, description: 'Price' },
          ]},
        },
      ],
    }, {
      keywords: ['receipt', 'total'],
      structural_patterns: [],
      negative_indicators: [],
      expected_sections: [],
    });

    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: typeId, type_name: 'Receipt', confidence: 0.91 }),
    );
    mockChatJSON.mockResolvedValueOnce(
      mockExtractionResponse({
        fields: { merchant_name: 'Test Store', total: 58000, items: [{ description: 'Item 1', price: 58000 }] },
        field_confidences: { merchant_name: 0.85, total: 0.92, items: 0.80 },
      }),
    );

    const result = await ingest(pool, { text: ocrText, source_filename: annFiles[0] });
    await processDocument(pool, mockAIClient, result.doc.id);

    const { rows: docs } = await pool.query('SELECT status FROM documents WHERE id = $1', [result.doc.id]);
    expect(docs[0].status).toBe('extracted');
  });
});

// --- SROIE: receipt images with key files ---

const sroieKeyDir = path.join(PUBLIC_FIXTURES, 'sroie/key');
const sroieAvailable = fs.existsSync(sroieKeyDir) &&
  fs.readdirSync(sroieKeyDir).length > 0;

const describeSroie = sroieAvailable ? describe : describe.skip;

describeSroie('public dataset: sroie receipts', () => {
  it('processes a receipt with SROIE ground truth key file', async () => {
    const keyFiles = fs.readdirSync(sroieKeyDir).sort();
    const firstKey = keyFiles[0];
    const keyContent = fs.readFileSync(path.join(sroieKeyDir, firstKey), 'utf-8');

    // Parse key file (JSON or 4-line text format)
    let parsedKey: { company: string; total: string };
    try {
      parsedKey = JSON.parse(keyContent);
    } catch {
      const lines = keyContent.trim().split('\n');
      parsedKey = { company: lines[0] || 'Unknown', total: lines[3] || '0' };
    }

    // Use the company name + total as document text (simulating OCR output)
    const text = `RECEIPT\n\n${parsedKey.company}\n\nTotal: $${parsedKey.total}\n\nThank you`;

    const typeId = await seedType('Receipt', {
      fields: [
        { name: 'merchant_name', type: 'string', required: true, description: 'Merchant' },
        { name: 'total', type: 'number', required: true, description: 'Total' },
      ],
    }, {
      keywords: ['receipt'],
      structural_patterns: [],
      negative_indicators: [],
      expected_sections: [],
    });

    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: typeId, type_name: 'Receipt', confidence: 0.88 }),
    );
    mockChatJSON.mockResolvedValueOnce(
      mockExtractionResponse({
        fields: { merchant_name: parsedKey.company, total: parseFloat(parsedKey.total) },
        field_confidences: { merchant_name: 0.90, total: 0.95 },
      }),
    );

    const result = await ingest(pool, { text, source_filename: `sroie-${firstKey}` });
    await processDocument(pool, mockAIClient, result.doc.id);

    const { rows: docs } = await pool.query('SELECT status FROM documents WHERE id = $1', [result.doc.id]);
    expect(docs[0].status).toBe('extracted');
  });
});

// --- FATURA: synthetic invoices with annotations ---

const faturaAnnDir = path.join(PUBLIC_FIXTURES, 'fatura/annotations');
const faturaAvailable = fs.existsSync(faturaAnnDir) &&
  fs.readdirSync(faturaAnnDir).filter(f => f.endsWith('.json')).length > 0;

const describeFatura = faturaAvailable ? describe : describe.skip;

describeFatura('public dataset: fatura invoices', () => {
  it('processes an invoice through pipeline', async () => {
    const annFiles = fs.readdirSync(faturaAnnDir).filter(f => f.endsWith('.json')).sort();
    const rawContent = fs.readFileSync(path.join(faturaAnnDir, annFiles[0]), 'utf-8');
    const raw = JSON.parse(rawContent);

    // Build text from annotation fields
    const fields = Array.isArray(raw)
      ? raw.map((f: { label: string; value: string }) => `${f.label}: ${f.value}`).join('\n')
      : JSON.stringify(raw);
    const text = `INVOICE\n\n${fields}`;

    const typeId = await seedType('Invoice', {
      fields: [
        { name: 'invoice_number', type: 'string', required: true, description: 'Invoice number' },
        { name: 'vendor_name', type: 'string', required: true, description: 'Vendor' },
        { name: 'total_amount', type: 'number', required: true, description: 'Total' },
      ],
    }, {
      keywords: ['invoice', 'total'],
      structural_patterns: [],
      negative_indicators: [],
      expected_sections: [],
    });

    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: typeId, type_name: 'Invoice', confidence: 0.91 }),
    );
    mockChatJSON.mockResolvedValueOnce(
      mockExtractionResponse({
        fields: { invoice_number: 'INV-001', vendor_name: 'Test Vendor', total_amount: 1000 },
        field_confidences: { invoice_number: 0.90, vendor_name: 0.88, total_amount: 0.95 },
      }),
    );

    const result = await ingest(pool, { text, source_filename: annFiles[0] });
    await processDocument(pool, mockAIClient, result.doc.id);

    const { rows: docs } = await pool.query('SELECT status FROM documents WHERE id = $1', [result.doc.id]);
    expect(docs[0].status).toBe('extracted');
  });
});

// --- VRDU: registration forms with OCR text ---

const vrduTextDir = path.join(PUBLIC_FIXTURES, 'vrdu/text');
const vrduAvailable = fs.existsSync(vrduTextDir) &&
  fs.readdirSync(vrduTextDir).filter(f => f.endsWith('.txt')).length > 0;

const describeVrdu = vrduAvailable ? describe : describe.skip;

describeVrdu('public dataset: vrdu registration forms', () => {
  it('processes a registration form through pipeline', async () => {
    const textFiles = fs.readdirSync(vrduTextDir).filter(f => f.endsWith('.txt')).sort();
    const firstFile = textFiles[0];
    const text = fs.readFileSync(path.join(vrduTextDir, firstFile), 'utf-8');

    const typeId = await seedType('Registration Form', {
      fields: [
        { name: 'registration_number', type: 'string', required: true, description: 'Registration number' },
        { name: 'registrant_name', type: 'string', required: true, description: 'Registrant name' },
        { name: 'file_date', type: 'date', required: true, description: 'Filing date' },
      ],
    }, {
      keywords: ['registration', 'registrant', 'FARA'],
      structural_patterns: [],
      negative_indicators: [],
      expected_sections: [],
    });

    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: typeId, type_name: 'Registration Form', confidence: 0.89 }),
    );
    mockChatJSON.mockResolvedValue(
      mockExtractionResponse({
        fields: { registration_number: '5765', registrant_name: 'Test Corp', file_date: '2023-01-15' },
        field_confidences: { registration_number: 0.92, registrant_name: 0.88, file_date: 0.90 },
      }),
    );

    const result = await ingest(pool, { text, source_filename: firstFile });
    await processDocument(pool, mockAIClient, result.doc.id);

    const { rows: docs } = await pool.query('SELECT status FROM documents WHERE id = $1', [result.doc.id]);
    expect(docs[0].status).toBe('extracted');
  });
});

// --- Kleister-Charity: financial reports (text) ---

const charityTextDir = path.join(PUBLIC_FIXTURES, 'kleister-charity/text');
const charityAvailable = fs.existsSync(charityTextDir) &&
  fs.readdirSync(charityTextDir).filter(f => f.endsWith('.txt')).length > 0;

const describeCharity = charityAvailable ? describe : describe.skip;

describeCharity('public dataset: kleister-charity financial reports', () => {
  it('processes a charity financial report through pipeline', async () => {
    const textFiles = fs.readdirSync(charityTextDir).filter(f => f.endsWith('.txt')).sort();
    const firstFile = textFiles[0];
    const text = fs.readFileSync(path.join(charityTextDir, firstFile), 'utf-8');

    const typeId = await seedType('Financial Report', {
      fields: [
        { name: 'charity_name', type: 'string', required: true, description: 'Charity name' },
        { name: 'charity_number', type: 'string', required: true, description: 'Charity number' },
        { name: 'income', type: 'number', required: true, description: 'Annual income' },
        { name: 'spending', type: 'number', required: true, description: 'Annual spending' },
      ],
    }, {
      keywords: ['charity', 'annual report', 'trustees'],
      structural_patterns: [],
      negative_indicators: [],
      expected_sections: [],
    });

    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: typeId, type_name: 'Financial Report', confidence: 0.87 }),
    );
    mockChatJSON.mockResolvedValue(
      mockExtractionResponse({
        fields: { charity_name: 'Test Charity', charity_number: '123456', income: 500000, spending: 450000 },
        field_confidences: { charity_name: 0.90, charity_number: 0.92, income: 0.85, spending: 0.83 },
      }),
    );

    const result = await ingest(pool, { text, source_filename: firstFile });
    await processDocument(pool, mockAIClient, result.doc.id);

    const { rows: docs } = await pool.query('SELECT status FROM documents WHERE id = $1', [result.doc.id]);
    expect(docs[0].status).toBe('extracted');
  });
});

// --- Ground truth loading ---

describe('ground truth loading', () => {
  const kleisterGtDir = DATASETS['kleister-nda'].groundTruthDir;
  const gtAvailable = fs.existsSync(path.join(kleisterGtDir, 'manifest.json'));
  const describeGt = gtAvailable ? describe : describe.skip;

  describeGt('with curated ground truth', () => {
    it('loads kleister-nda ground truth documents', () => {
      const docs = loadDatasetGroundTruth(kleisterGtDir);
      expect(docs.length).toBeGreaterThan(0);
      expect(docs[0].dataset).toBe('kleister-nda');
      expect(docs[0].documentType).toBe('Contract');
      expect(docs[0].fields).toBeDefined();
    });
  });
});
