import crypto from 'crypto';
import { Pool } from 'pg';
import { Document, IngestionRequest, IngestionResponse } from '../types';

function computeHash(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export interface IngestResult {
  doc: Document;
  is_duplicate: boolean;
}

export async function ingest(pool: Pool, input: IngestionRequest): Promise<IngestResult> {
  const contentHash = computeHash(input.text);
  const wordCount = countWords(input.text);

  // Attempt insert — ON CONFLICT DO NOTHING for atomic dedup
  const { rows: inserted } = await pool.query<Document>(
    `INSERT INTO documents (original_text, content_hash, source_filename, word_count, original_file_path)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (content_hash) DO NOTHING
     RETURNING *`,
    [input.text, contentHash, input.source_filename || null, wordCount, input.original_file_path || null]
  );

  if (inserted.length > 0) {
    // New document — create queue job
    await pool.query(
      `INSERT INTO extraction_queue (document_id) VALUES ($1)`,
      [inserted[0].id]
    );
    return { doc: inserted[0], is_duplicate: false };
  }

  // Duplicate — return existing
  const { rows: existing } = await pool.query<Document>(
    `SELECT * FROM documents WHERE content_hash = $1`,
    [contentHash]
  );

  return { doc: existing[0], is_duplicate: true };
}

/** Build the API response from an ingest result */
export function toIngestionResponse(result: IngestResult): IngestionResponse {
  return {
    id: result.doc.id,
    status: result.doc.status,
    is_duplicate: result.is_duplicate,
  };
}
