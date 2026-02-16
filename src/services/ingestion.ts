import crypto from 'crypto';
import { Pool } from 'pg';

interface IngestInput {
  text: string;
  source_filename?: string;
}

interface IngestResult {
  doc: {
    id: string;
    original_text: string;
    content_hash: string;
    source_filename: string | null;
    status: string;
    word_count: number;
    created_at: Date;
    updated_at: Date;
    [key: string]: unknown;
  };
  is_duplicate: boolean;
}

function computeHash(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export async function ingest(pool: Pool, input: IngestInput): Promise<IngestResult> {
  const contentHash = computeHash(input.text);
  const wordCount = countWords(input.text);

  // Attempt insert — ON CONFLICT DO NOTHING for atomic dedup
  const { rows: inserted } = await pool.query(
    `INSERT INTO documents (original_text, content_hash, source_filename, word_count)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (content_hash) DO NOTHING
     RETURNING *`,
    [input.text, contentHash, input.source_filename || null, wordCount]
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
  const { rows: existing } = await pool.query(
    `SELECT * FROM documents WHERE content_hash = $1`,
    [contentHash]
  );

  return { doc: existing[0], is_duplicate: true };
}
