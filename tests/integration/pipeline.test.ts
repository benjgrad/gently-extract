import request from 'supertest';
import { app } from '../../src/app';
import { getTestPool, resetTestDb, closeTestDb } from '../helpers/test-db';
import { processDocument } from '../../src/services/worker';
import { mockClassificationResponse, mockExtractionResponse } from '../helpers/mock-openai';
import { AIClient } from '../../src/ai/client';
import { Pool } from 'pg';

// Mock the AI client for deterministic responses
const mockChatJSON = jest.fn();
const mockAIClient: AIClient = { chatJSON: mockChatJSON, vision: jest.fn() };

let pool: Pool;

beforeAll(async () => {
  pool = getTestPool();
  app.locals.pool = pool;
  await resetTestDb();
});

afterEach(async () => {
  mockChatJSON.mockReset();
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

async function seedInvoiceType(): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO document_types (name, description, version, is_active, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      'Invoice',
      'A bill from a vendor for goods or services',
      1,
      true,
      JSON.stringify({
        keywords: ['invoice', 'bill to', 'amount due'],
        structural_patterns: ['contains line items table'],
        negative_indicators: ['purchase order'],
        expected_sections: ['vendor_info', 'line_items', 'totals'],
      }),
      JSON.stringify({
        fields: [
          { name: 'invoice_number', type: 'string', required: true, description: 'Invoice ID' },
          { name: 'vendor_name', type: 'string', required: true, description: 'Vendor name' },
          { name: 'total_amount', type: 'number', required: true, description: 'Total amount' },
        ],
      }),
    ],
  );
  return rows[0].id;
}

const sampleInvoice = `INVOICE #INV-2024-001
Date: January 15, 2024

From: Acme Supplies Inc.
      123 Industrial Way

Bill To: Widget Corp

Item          Qty    Price    Amount
-----------------------------------------
Office Chairs  10   $249.99  $2,499.90
Standing Desks  5   $599.99  $2,999.95

Total Due: $5,499.85
Payment Terms: Net 30`;

describe('pipeline integration', () => {
  it('ingests a document via API and returns 202', async () => {
    const res = await request(app)
      .post('/api/documents')
      .send({ text: sampleInvoice, source_filename: 'test-invoice.txt' });

    expect(res.status).toBe(202);
    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('pending');
    expect(res.body.is_duplicate).toBe(false);
  });

  it('deduplicates identical documents', async () => {
    const res1 = await request(app)
      .post('/api/documents')
      .send({ text: sampleInvoice });

    const res2 = await request(app)
      .post('/api/documents')
      .send({ text: sampleInvoice });

    expect(res1.status).toBe(202);
    expect(res2.status).toBe(200);
    expect(res2.body.is_duplicate).toBe(true);
    expect(res2.body.id).toBe(res1.body.id);
  });

  it('processes document through full pipeline with mocked OpenAI', async () => {
    const typeId = await seedInvoiceType();

    // Ingest document
    const ingestRes = await request(app)
      .post('/api/documents')
      .send({ text: sampleInvoice, source_filename: 'invoice.txt' });

    const docId = ingestRes.body.id;

    // Mock classification response
    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({
        document_type_id: typeId,
        type_name: 'Invoice',
        confidence: 0.95,
      }),
    );

    // Mock extraction response
    mockChatJSON.mockResolvedValueOnce(
      mockExtractionResponse({
        fields: {
          invoice_number: 'INV-2024-001',
          vendor_name: 'Acme Supplies Inc.',
          total_amount: 5499.85,
        },
        field_confidences: {
          invoice_number: 0.98,
          vendor_name: 0.95,
          total_amount: 0.97,
        },
      }),
    );

    // Run worker pipeline
    await processDocument(pool, mockAIClient, docId);

    // Verify document status is 'extracted'
    const docRes = await request(app).get(`/api/documents/${docId}`);
    expect(docRes.status).toBe(200);
    expect(docRes.body.status).toBe('extracted');
    expect(docRes.body.document_type_id).toBe(typeId);
    expect(docRes.body.classification_confidence).toBe(0.95);

    // Verify extraction was stored
    expect(docRes.body.extractions).toHaveLength(1);
    expect(docRes.body.extractions[0].extracted_data).toBeDefined();

    // Verify extracted fields
    const { rows: fields } = await pool.query(
      'SELECT * FROM extracted_fields WHERE document_id = $1 ORDER BY field_name',
      [docId],
    );
    expect(fields.length).toBe(3);
    expect(fields.find((f: any) => f.field_name === 'invoice_number')?.field_value).toContain('INV-2024-001');
  });

  it('lists documents with pagination', async () => {
    // Ingest multiple documents
    await request(app).post('/api/documents').send({ text: 'Document one content' });
    await request(app).post('/api/documents').send({ text: 'Document two content' });
    await request(app).post('/api/documents').send({ text: 'Document three content' });

    const res = await request(app).get('/api/documents?limit=2&offset=0');

    expect(res.status).toBe(200);
    expect(res.body.documents).toHaveLength(2);
    expect(res.body.total).toBe(3);
    expect(res.body.limit).toBe(2);
    expect(res.body.offset).toBe(0);
  });

  it('returns 404 for nonexistent document', async () => {
    const res = await request(app).get('/api/documents/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
  });

  it('shows queue status', async () => {
    await request(app).post('/api/documents').send({ text: 'Queue test document' });

    const res = await request(app).get('/api/queue');
    expect(res.status).toBe(200);
    expect(res.body.counts.pending).toBeGreaterThanOrEqual(1);
  });
});
