import request from 'supertest';
import { app } from '../../src/app';
import { getTestPool, resetTestDb, closeTestDb } from '../helpers/test-db';
import { Pool } from 'pg';

let pool: Pool;

beforeAll(() => {
  pool = getTestPool();
  app.locals.pool = pool;
});

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

describe('POST /api/documents', () => {
  it('returns 202 for a new document', async () => {
    const res = await request(app)
      .post('/api/documents')
      .send({ text: 'INVOICE #INV-001\nFrom: Acme Corp', source_filename: 'invoice.txt' });

    expect(res.status).toBe(202);
    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('pending');
    expect(res.body.is_duplicate).toBe(false);
  });

  it('returns 200 with is_duplicate for duplicate text', async () => {
    const text = 'INVOICE #INV-001\nFrom: Acme Corp';
    await request(app).post('/api/documents').send({ text });
    const res = await request(app).post('/api/documents').send({ text });

    expect(res.status).toBe(200);
    expect(res.body.is_duplicate).toBe(true);
  });

  it('returns 400 for empty text', async () => {
    const res = await request(app).post('/api/documents').send({ text: '' });
    expect(res.status).toBe(400);
  });

  it('returns 400 for missing text', async () => {
    const res = await request(app).post('/api/documents').send({});
    expect(res.status).toBe(400);
  });
});

describe('GET /api/documents', () => {
  it('lists documents', async () => {
    await request(app).post('/api/documents').send({ text: 'doc one' });
    await request(app).post('/api/documents').send({ text: 'doc two' });

    const res = await request(app).get('/api/documents');
    expect(res.status).toBe(200);
    expect(res.body.documents).toHaveLength(2);
    expect(res.body.total).toBe(2);
  });

  it('paginates with limit and offset', async () => {
    await request(app).post('/api/documents').send({ text: 'doc one' });
    await request(app).post('/api/documents').send({ text: 'doc two' });
    await request(app).post('/api/documents').send({ text: 'doc three' });

    const res = await request(app).get('/api/documents?limit=2&offset=0');
    expect(res.body.documents).toHaveLength(2);
    expect(res.body.total).toBe(3);
  });

  it('filters by status', async () => {
    await request(app).post('/api/documents').send({ text: 'doc one' });

    const res = await request(app).get('/api/documents?status=pending');
    expect(res.body.documents).toHaveLength(1);

    const empty = await request(app).get('/api/documents?status=extracted');
    expect(empty.body.documents).toHaveLength(0);
  });
});

describe('GET /api/documents/:id', () => {
  it('returns a single document', async () => {
    const created = await request(app).post('/api/documents').send({ text: 'my document' });
    const res = await request(app).get(`/api/documents/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
    expect(res.body.original_text).toBe('my document');
  });

  it('returns 404 for non-existent document', async () => {
    const res = await request(app).get('/api/documents/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
  });
});

describe('POST /api/documents/:id/reprocess', () => {
  it('re-queues a document', async () => {
    const created = await request(app).post('/api/documents').send({ text: 'reprocess me' });

    // Mark original queue job as completed
    await pool.query(
      `UPDATE extraction_queue SET status = 'completed' WHERE document_id = $1`,
      [created.body.id]
    );

    const res = await request(app).post(`/api/documents/${created.body.id}/reprocess`);
    expect(res.status).toBe(202);

    // Verify new pending queue job exists
    const { rows } = await pool.query(
      `SELECT * FROM extraction_queue WHERE document_id = $1 AND status = 'pending'`,
      [created.body.id]
    );
    expect(rows).toHaveLength(1);
  });

  it('returns 404 for non-existent document', async () => {
    const res = await request(app).post('/api/documents/00000000-0000-0000-0000-000000000000/reprocess');
    expect(res.status).toBe(404);
  });

  it('stores review instructions when provided', async () => {
    const created = await request(app).post('/api/documents').send({ text: 'reprocess with instructions' });

    await pool.query(
      `UPDATE extraction_queue SET status = 'completed' WHERE document_id = $1`,
      [created.body.id]
    );

    const res = await request(app)
      .post(`/api/documents/${created.body.id}/reprocess`)
      .send({ instructions: 'This is an invoice from Acme Corp' });

    expect(res.status).toBe(202);

    // Verify instructions were stored
    const { rows } = await pool.query(
      `SELECT review_instructions FROM documents WHERE id = $1`,
      [created.body.id]
    );
    expect(rows[0].review_instructions).toBe('This is an invoice from Acme Corp');
  });

  it('clears stale extractions on reprocess', async () => {
    const created = await request(app).post('/api/documents').send({ text: 'will be reprocessed' });
    const docId = created.body.id;

    // Simulate having an old extraction
    const typeRes = await pool.query(
      `INSERT INTO document_types (name, description, extraction_schema) VALUES ($1, $2, $3) RETURNING id`,
      ['TestType', 'test', JSON.stringify({ fields: [] })]
    );
    const typeId = typeRes.rows[0].id;

    await pool.query(
      `INSERT INTO extractions (document_id, document_type_id, schema_version, extracted_data) VALUES ($1, $2, 1, $3)`,
      [docId, typeId, '{}']
    );

    await pool.query(
      `UPDATE extraction_queue SET status = 'completed' WHERE document_id = $1`,
      [docId]
    );

    // Reprocess
    await request(app).post(`/api/documents/${docId}/reprocess`);

    // Verify old extractions were cleared
    const { rows } = await pool.query(
      `SELECT * FROM extractions WHERE document_id = $1`,
      [docId]
    );
    expect(rows).toHaveLength(0);
  });
});
