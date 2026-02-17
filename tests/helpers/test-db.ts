import { Pool } from 'pg';

const TEST_DB_URL = process.env.DATABASE_URL || 'postgresql://gently:gently_dev@localhost:5434/gently_extract_test';

let pool: Pool;

export function getTestPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: TEST_DB_URL });
  }
  return pool;
}

export async function resetTestDb(): Promise<void> {
  const p = getTestPool();
  await p.query('BEGIN');
  await p.query(`
    TRUNCATE extracted_fields, extractions, extraction_queue, documents,
             document_type_examples, document_types CASCADE
  `);
  await p.query('COMMIT');
}

export async function closeTestDb(): Promise<void> {
  if (pool) {
    await pool.end();
  }
}
