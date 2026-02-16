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
  classification_config: { keywords: ['invoice', 'billing'] },
  extraction_schema: {
    fields: [
      { name: 'vendor_name', type: 'string', required: true },
      { name: 'total_amount', type: 'number', required: true },
    ],
  },
};

describe('POST /api/schemas', () => {
  it('creates a document type and returns 201', async () => {
    const res = await request(app)
      .post('/api/schemas')
      .send(validSchema);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Invoice',
      description: 'Standard invoice document',
      version: 1,
      is_active: true,
    });
    expect(res.body.id).toBeDefined();
    expect(res.body.extraction_schema).toEqual(validSchema.extraction_schema);
    expect(res.body.classification_config).toEqual(validSchema.classification_config);
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/schemas')
      .send({ name: 'Invoice' }); // missing description and extraction_schema

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('defaults classification_config to {} when not provided', async () => {
    const { classification_config, ...withoutConfig } = validSchema;
    const res = await request(app)
      .post('/api/schemas')
      .send(withoutConfig);

    expect(res.status).toBe(201);
    expect(res.body.classification_config).toEqual({});
  });
});

describe('GET /api/schemas', () => {
  it('lists active schemas only', async () => {
    // Create two schemas
    await request(app).post('/api/schemas').send(validSchema);
    await request(app).post('/api/schemas').send({
      ...validSchema,
      name: 'Receipt',
      description: 'Receipt document',
    });

    const res = await request(app).get('/api/schemas');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it('does not return soft-deleted schemas', async () => {
    const created = await request(app).post('/api/schemas').send(validSchema);
    await request(app).delete(`/api/schemas/${created.body.id}`);

    const res = await request(app).get('/api/schemas');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(0);
  });

  it('returns schemas ordered by created_at DESC', async () => {
    await request(app).post('/api/schemas').send(validSchema);
    await request(app).post('/api/schemas').send({
      ...validSchema,
      name: 'Receipt',
      description: 'Receipt document',
    });

    const res = await request(app).get('/api/schemas');

    expect(res.status).toBe(200);
    // Most recently created should be first
    expect(res.body[0].name).toBe('Receipt');
    expect(res.body[1].name).toBe('Invoice');
  });
});

describe('GET /api/schemas/:id', () => {
  it('returns a single schema by ID', async () => {
    const created = await request(app).post('/api/schemas').send(validSchema);

    const res = await request(app).get(`/api/schemas/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
    expect(res.body.name).toBe('Invoice');
  });

  it('returns 404 for non-existent ID', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await request(app).get(`/api/schemas/${fakeId}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });
});

describe('PUT /api/schemas/:id', () => {
  it('updates schema fields', async () => {
    const created = await request(app).post('/api/schemas').send(validSchema);

    const res = await request(app)
      .put(`/api/schemas/${created.body.id}`)
      .send({ name: 'Updated Invoice', description: 'Updated description' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Updated Invoice');
    expect(res.body.description).toBe('Updated description');
  });

  it('bumps version when extraction_schema changes', async () => {
    const created = await request(app).post('/api/schemas').send(validSchema);
    expect(created.body.version).toBe(1);

    const newExtractionSchema = {
      fields: [
        { name: 'vendor_name', type: 'string', required: true },
        { name: 'total_amount', type: 'number', required: true },
        { name: 'due_date', type: 'string', required: false },
      ],
    };

    const res = await request(app)
      .put(`/api/schemas/${created.body.id}`)
      .send({ extraction_schema: newExtractionSchema });

    expect(res.status).toBe(200);
    expect(res.body.version).toBe(2);
    expect(res.body.extraction_schema).toEqual(newExtractionSchema);
  });

  it('does NOT bump version when only name/description change', async () => {
    const created = await request(app).post('/api/schemas').send(validSchema);
    expect(created.body.version).toBe(1);

    const res = await request(app)
      .put(`/api/schemas/${created.body.id}`)
      .send({ name: 'Renamed Invoice' });

    expect(res.status).toBe(200);
    expect(res.body.version).toBe(1);
    expect(res.body.name).toBe('Renamed Invoice');
  });

  it('returns 404 for non-existent ID', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await request(app)
      .put(`/api/schemas/${fakeId}`)
      .send({ name: 'Nope' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });
});

describe('DELETE /api/schemas/:id', () => {
  it('soft deletes a schema and returns 204', async () => {
    const created = await request(app).post('/api/schemas').send(validSchema);

    const res = await request(app).delete(`/api/schemas/${created.body.id}`);

    expect(res.status).toBe(204);
  });

  it('deleted schema no longer appears in GET /api/schemas list', async () => {
    const created = await request(app).post('/api/schemas').send(validSchema);
    await request(app).delete(`/api/schemas/${created.body.id}`);

    const res = await request(app).get('/api/schemas');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(0);
  });

  it('returns 404 when deleting non-existent ID', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await request(app).delete(`/api/schemas/${fakeId}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });
});
