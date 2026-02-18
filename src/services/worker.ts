import { Pool } from 'pg';
import { ExtractionQueueJob, Document, DocumentType, DocumentTypeExample } from '../types';
import { AIClient } from '../ai/client';
import { profileDocument } from './profiler';
import { classify } from './classifier';
import { extract, ExtractionResult } from './extractor';
import { chunkDocument, mergeExtractions } from './chunker';
import { Embedder } from './embedder';
import { flattenFieldsForStorage } from './field-flattener';

export interface WorkerOptions {
  pollIntervalMs?: number;
}

export interface Worker {
  claimJob(): Promise<ExtractionQueueJob | null>;
  completeJob(jobId: string): Promise<void>;
  failJob(jobId: string, error: string): Promise<void>;
  start(): void;
  stop(): Promise<void>;
}

export interface StoreExtractionInput {
  pool: Pool;
  documentId: string;
  docType: DocumentType;
  extraction: ExtractionResult;
  classificationConfidence: number;
  embedder?: Embedder;
  originalText: string;
}

/**
 * Store extraction results: insert extraction record, flatten fields
 * into extracted_fields rows, and optionally generate an embedding.
 */
export async function storeExtractionResults(input: StoreExtractionInput): Promise<string> {
  const { pool, documentId, docType, extraction, classificationConfidence, embedder, originalText } = input;

  const { rows: extRows } = await pool.query<{ id: string }>(
    `INSERT INTO extractions (document_id, document_type_id, schema_version, extracted_data, confidence, field_confidences, extraction_notes, field_provenance)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      documentId,
      docType.id,
      docType.version,
      JSON.stringify(extraction.fields),
      classificationConfidence,
      JSON.stringify(extraction.field_confidences),
      extraction.extraction_notes || null,
      extraction.field_provenance ? JSON.stringify(extraction.field_provenance) : null,
    ],
  );
  const extractionId = extRows[0].id;

  const flattenedFields = flattenFieldsForStorage(
    extraction.fields,
    docType.extraction_schema.fields,
    extraction.field_confidences,
    extraction.field_provenance,
  );

  for (const field of flattenedFields) {
    await pool.query(
      `INSERT INTO extracted_fields (extraction_id, document_id, field_name, field_value, field_type, confidence, source_snippet)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [extractionId, documentId, field.fieldName, field.fieldValue, field.fieldType, field.confidence, field.sourceSnippet],
    );
  }

  if (embedder) {
    const embeddingText = `${originalText}\n\n${JSON.stringify(extraction.fields)}`;
    const vector = await embedder.embed(embeddingText);
    await pool.query(
      `UPDATE extractions SET embedding = $1::vector WHERE id = $2`,
      [`[${vector.join(',')}]`, extractionId],
    );
  }

  return extractionId;
}

/**
 * Process a single document through the full pipeline:
 * profile → classify → chunk → extract → store results
 */
export async function processDocument(pool: Pool, client: AIClient, documentId: string, embedder?: Embedder): Promise<void> {
  // 1. Fetch document
  const { rows: docs } = await pool.query<Document>(
    'SELECT * FROM documents WHERE id = $1',
    [documentId],
  );
  if (docs.length === 0) throw new Error(`Document ${documentId} not found`);
  const doc = docs[0];

  // 2. Profile document
  const profile = profileDocument(doc.original_text);
  await pool.query(
    `UPDATE documents SET section_count = $1, has_tables = $2, language = $3, updated_at = NOW() WHERE id = $4`,
    [profile.section_count, profile.has_tables, profile.language, doc.id],
  );

  // 3. Fetch document types and examples for classification
  const { rows: types } = await pool.query<DocumentType>(
    'SELECT * FROM document_types WHERE is_active = true',
  );
  const { rows: examples } = await pool.query<DocumentTypeExample>(
    'SELECT * FROM document_type_examples',
  );

  // 4. Classify
  const classification = await classify(client, doc.original_text, types, examples, profile, {
    reviewInstructions: doc.review_instructions,
  });

  await pool.query(
    `UPDATE documents SET document_type_id = $1, classification_confidence = $2, classification_reasoning = $3, updated_at = NOW() WHERE id = $4`,
    [classification.document_type_id, classification.confidence, classification.reasoning, doc.id],
  );

  // 5. If unknown classification, mark as classified and stop
  if (classification.type_name === 'unknown' || !classification.document_type_id) {
    await pool.query(
      `UPDATE documents SET status = $1, updated_at = NOW() WHERE id = $2`,
      ['classified', doc.id],
    );
    return;
  }

  // 6. Fetch the matched document type for extraction
  const { rows: matchedTypes } = await pool.query<DocumentType>(
    'SELECT * FROM document_types WHERE id = $1',
    [classification.document_type_id],
  );
  const docType = matchedTypes[0];

  // 7. Chunk and extract
  const chunks = chunkDocument(doc.original_text);
  const chunkResults = [];
  for (const chunk of chunks) {
    const result = await extract(client, chunk, docType, {
      reviewInstructions: doc.review_instructions,
    });
    chunkResults.push(result);
  }
  const extraction = chunkResults.length === 1 ? chunkResults[0] : mergeExtractions(chunkResults);

  // 8. Store extraction results (record + flattened fields + optional embedding)
  await storeExtractionResults({
    pool,
    documentId: doc.id,
    docType,
    extraction,
    classificationConfidence: classification.confidence,
    embedder,
    originalText: doc.original_text,
  });

  // 9. Update document status and clear consumed review instructions
  await pool.query(
    `UPDATE documents SET status = $1, review_instructions = NULL, updated_at = NOW() WHERE id = $2`,
    ['extracted', doc.id],
  );
}

export function createWorker(pool: Pool, options: WorkerOptions & { aiClient?: AIClient; embedder?: Embedder } = {}): Worker {
  const pollIntervalMs = options.pollIntervalMs ?? 2000;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let currentJobPromise: Promise<void> | null = null;

  async function claimJob(): Promise<ExtractionQueueJob | null> {
    if (stopped) return null;

    const { rows } = await pool.query<ExtractionQueueJob>(
      `UPDATE extraction_queue
       SET status = 'processing',
           started_at = NOW(),
           attempts = attempts + 1
       WHERE id = (
         SELECT id FROM extraction_queue
         WHERE status = 'pending'
         ORDER BY priority DESC, created_at ASC
         LIMIT 1
         FOR UPDATE SKIP LOCKED
       )
       RETURNING *`,
    );

    return rows[0] ?? null;
  }

  async function completeJob(jobId: string): Promise<void> {
    await pool.query(
      `UPDATE extraction_queue
       SET status = 'completed', completed_at = NOW()
       WHERE id = $1`,
      [jobId],
    );
  }

  async function failJob(jobId: string, error: string): Promise<void> {
    const { rows } = await pool.query<{ attempts: number; max_attempts: number }>(
      `SELECT attempts, max_attempts FROM extraction_queue WHERE id = $1`,
      [jobId],
    );

    if (rows.length === 0) return;

    const { attempts, max_attempts } = rows[0];
    const newStatus = attempts >= max_attempts ? 'failed' : 'pending';

    await pool.query(
      `UPDATE extraction_queue
       SET status = $1, error_message = $2, started_at = NULL
       WHERE id = $3`,
      [newStatus, error, jobId],
    );
  }

  async function processNextJob(): Promise<void> {
    const job = await claimJob();
    if (!job) return;

    try {
      if (options.aiClient) {
        await processDocument(pool, options.aiClient, job.document_id, options.embedder);
      }
      await completeJob(job.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await failJob(job.id, message);
    }
  }

  function poll(): void {
    if (stopped) return;

    currentJobPromise = processNextJob()
      .catch((err) => {
        console.error('Worker poll error:', err);
      })
      .finally(() => {
        currentJobPromise = null;
        if (!stopped) {
          timer = setTimeout(poll, pollIntervalMs);
        }
      });
  }

  function start(): void {
    stopped = false;
    poll();
  }

  async function stop(): Promise<void> {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (currentJobPromise) {
      await currentJobPromise;
    }
  }

  return { claimJob, completeJob, failJob, start, stop };
}
