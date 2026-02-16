import { getTestPool, resetTestDb, closeTestDb } from '../helpers/test-db';

let pool: ReturnType<typeof getTestPool>;

beforeAll(() => {
  pool = getTestPool();
});

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

// We'll import ingest after it exists
const getIngest = () => require('../../src/services/ingestion').ingest;

describe('ingestion service', () => {
  it('computes SHA-256 content hash correctly', async () => {
    const ingest = getIngest();
    const result = await ingest(pool, { text: 'hello world' });
    // SHA-256 of 'hello world'
    expect(result.doc.content_hash).toBe(
      'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'
    );
  });

  it('creates document + queue job for new content', async () => {
    const ingest = getIngest();
    const result = await ingest(pool, { text: 'new document content' });

    expect(result.is_duplicate).toBe(false);
    expect(result.doc.id).toBeDefined();
    expect(result.doc.status).toBe('pending');
    expect(result.doc.original_text).toBe('new document content');

    // Verify queue job was created
    const { rows } = await pool.query(
      'SELECT * FROM extraction_queue WHERE document_id = $1',
      [result.doc.id]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('pending');
  });

  it('returns existing document for duplicate content hash', async () => {
    const ingest = getIngest();
    const first = await ingest(pool, { text: 'same content' });
    const second = await ingest(pool, { text: 'same content' });

    expect(first.is_duplicate).toBe(false);
    expect(second.is_duplicate).toBe(true);
    expect(second.doc.id).toBe(first.doc.id);
  });

  it('does not create a second queue job for duplicates', async () => {
    const ingest = getIngest();
    await ingest(pool, { text: 'same content' });
    await ingest(pool, { text: 'same content' });

    const { rows } = await pool.query('SELECT * FROM extraction_queue');
    expect(rows).toHaveLength(1);
  });

  it('calculates word count', async () => {
    const ingest = getIngest();
    const result = await ingest(pool, { text: 'one two three four five' });
    expect(result.doc.word_count).toBe(5);
  });

  it('stores source_filename when provided', async () => {
    const ingest = getIngest();
    const result = await ingest(pool, {
      text: 'document content',
      source_filename: 'invoice.txt',
    });
    expect(result.doc.source_filename).toBe('invoice.txt');
  });
});
