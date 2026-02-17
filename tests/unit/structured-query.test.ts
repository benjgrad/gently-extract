import request from 'supertest';
import { app } from '../../src/app';

const mockQuery = jest.fn();
jest.mock('pg', () => {
  const mPool = { query: (...args: any[]) => mockQuery(...args) };
  return { Pool: jest.fn(() => mPool) };
});

beforeAll(() => {
  const { Pool } = require('pg');
  app.locals.pool = new Pool();
});

beforeEach(() => {
  mockQuery.mockReset();
});

describe('GET /api/extractions', () => {
  it('queries by type and field value', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({
      rows: [{
        id: 'ef-1',
        extraction_id: 'ext-1',
        document_id: 'doc-1',
        field_name: 'vendor_name',
        field_value: '"Acme"',
        field_type: 'string',
      }],
    });

    const res = await request(app)
      .get('/api/extractions?type=invoice&field=vendor_name&value=Acme');

    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(1);
    expect(res.body.results[0].field_name).toBe('vendor_name');
  });

  it('supports numeric gt comparison', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({
      rows: [{
        id: 'ef-1',
        field_name: 'total_amount',
        field_value: '15000',
      }],
    });

    const res = await request(app)
      .get('/api/extractions?type=invoice&field=total_amount&gt=10000');

    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(1);

    // Should use CAST for numeric comparison
    const sql = mockQuery.mock.calls[1][0];
    expect(sql).toContain('CAST');
  });

  it('supports numeric lt comparison', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get('/api/extractions?type=invoice&field=total_amount&lt=100');

    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([]);
  });

  it('returns empty results for no matches (not 404)', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '0' }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get('/api/extractions?type=invoice&field=vendor_name&value=NonExistent');

    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([]);
    expect(res.body.total).toBe(0);
  });

  it('uses LIKE for wildcard array sub-field queries', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({
      rows: [{
        id: 'ef-1',
        field_name: 'line_items.0.description',
        field_value: '"Chair"',
        field_type: 'string',
      }],
    });

    const res = await request(app)
      .get('/api/extractions?type=invoice&field=line_items.description&value=Chair');

    expect(res.status).toBe(200);

    // Should use LIKE with wildcard for the field name
    const countSql = mockQuery.mock.calls[0][0];
    expect(countSql).toContain('LIKE');
    const countParams = mockQuery.mock.calls[0][1];
    expect(countParams).toContain('line_items.%.description');
  });

  it('uses LIKE for deep wildcard array queries', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '0' }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get('/api/extractions?type=contract&field=clauses.sub_clauses.text&value=terminate');

    expect(res.status).toBe(200);

    const countSql = mockQuery.mock.calls[0][0];
    expect(countSql).toContain('LIKE');
    const countParams = mockQuery.mock.calls[0][1];
    expect(countParams).toContain('clauses.%.sub_clauses.%.text');
  });

  it('uses exact match for fully-qualified dotted paths with indices', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({
      rows: [{
        id: 'ef-1',
        field_name: 'line_items.0.description',
        field_value: '"Chair"',
      }],
    });

    const res = await request(app)
      .get('/api/extractions?type=invoice&field=line_items.0.description&value=Chair');

    expect(res.status).toBe(200);

    // Should use exact match for field_name (= not LIKE)
    const countSql = mockQuery.mock.calls[0][0];
    expect(countSql).toContain('ef.field_name =');
    expect(countSql).not.toContain('ef.field_name LIKE');
    const countParams = mockQuery.mock.calls[0][1];
    expect(countParams).toContain('line_items.0.description');
  });

  it('returns 400 when required params missing', async () => {
    const res = await request(app).get('/api/extractions');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/extractions/:id', () => {
  it('returns single extraction with provenance', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{
        id: 'ext-1',
        document_id: 'doc-1',
        document_type_id: 'type-1',
        extracted_data: { invoice_number: 'INV-001' },
        field_provenance: { invoice_number: { section: 'header', text_snippet: '#INV-001' } },
      }],
    });

    const res = await request(app).get('/api/extractions/ext-1');

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('ext-1');
    expect(res.body.field_provenance).toBeDefined();
  });

  it('returns 404 for nonexistent extraction', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(app).get('/api/extractions/nonexistent');

    expect(res.status).toBe(404);
  });
});
