import request from 'supertest';
import { app } from '../../src/app';
import { getTestPool, resetTestDb, closeTestDb } from '../helpers/test-db';

beforeAll(() => {
  app.locals.pool = getTestPool();
});

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

const validSchema = {
  name: 'Invoice',
  description: 'Standard invoice document',
  extraction_schema: {
    fields: [
      { name: 'vendor_name', type: 'string', required: true },
    ],
  },
};

async function createSchema(): Promise<string> {
  const res = await request(app).post('/api/schemas').send(validSchema);
  return res.body.id;
}

describe('POST /api/schemas/:id/examples', () => {
  it('adds an example with content and label, returns 201', async () => {
    const schemaId = await createSchema();

    const res = await request(app)
      .post(`/api/schemas/${schemaId}/examples`)
      .send({
        content: 'Invoice #1234 from Acme Corp. Total: $500.00',
        label: 'positive',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      document_type_id: schemaId,
      content: 'Invoice #1234 from Acme Corp. Total: $500.00',
      label: 'positive',
    });
    expect(res.body.id).toBeDefined();
    expect(res.body.created_at).toBeDefined();
  });

  it('saves optional notes field', async () => {
    const schemaId = await createSchema();

    const res = await request(app)
      .post(`/api/schemas/${schemaId}/examples`)
      .send({
        content: 'Invoice #5678 from Beta LLC. Total: $1200.00',
        label: 'positive',
        notes: 'Classic two-column invoice layout',
      });

    expect(res.status).toBe(201);
    expect(res.body.notes).toBe('Classic two-column invoice layout');
  });

  it('returns 400 when content is missing', async () => {
    const schemaId = await createSchema();

    const res = await request(app)
      .post(`/api/schemas/${schemaId}/examples`)
      .send({ label: 'positive' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('returns 404 for non-existent schema', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';

    const res = await request(app)
      .post(`/api/schemas/${fakeId}/examples`)
      .send({
        content: 'Some content',
        label: 'positive',
      });

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });

  it('defaults label to positive when not specified', async () => {
    const schemaId = await createSchema();

    const res = await request(app)
      .post(`/api/schemas/${schemaId}/examples`)
      .send({ content: 'Invoice content here' });

    expect(res.status).toBe(201);
    expect(res.body.label).toBe('positive');
  });
});

describe('GET /api/schemas/:id/examples', () => {
  it('lists all examples for a schema', async () => {
    const schemaId = await createSchema();

    await request(app)
      .post(`/api/schemas/${schemaId}/examples`)
      .send({ content: 'Positive example', label: 'positive' });

    await request(app)
      .post(`/api/schemas/${schemaId}/examples`)
      .send({ content: 'Negative example', label: 'negative' });

    const res = await request(app).get(`/api/schemas/${schemaId}/examples`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].content).toBeDefined();
    expect(res.body[0].label).toBeDefined();
  });

  it('returns 404 for non-existent schema', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';

    const res = await request(app).get(`/api/schemas/${fakeId}/examples`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });
});
