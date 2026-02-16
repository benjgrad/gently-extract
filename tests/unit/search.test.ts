import request from 'supertest';
import { app } from '../../src/app';

const mockQuery = jest.fn();
jest.mock('pg', () => {
  const mPool = { query: (...args: any[]) => mockQuery(...args) };
  return { Pool: jest.fn(() => mPool) };
});

// Mock the embedder for semantic search
const mockEmbed = jest.fn();
jest.mock('../../src/services/embedder', () => ({
  createEmbedder: () => ({ embed: mockEmbed }),
}));

beforeAll(() => {
  const { Pool } = require('pg');
  app.locals.pool = new Pool();
  app.locals.embedder = require('../../src/services/embedder').createEmbedder('test-key');
});

beforeEach(() => {
  mockQuery.mockReset();
  mockEmbed.mockReset();
});

describe('GET /api/search', () => {
  it('returns 400 when no query provided', async () => {
    const res = await request(app).get('/api/search');
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('query');
  });

  it('performs keyword search via tsvector by default', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({
      rows: [{
        id: 'doc-1',
        source_filename: 'test.txt',
        status: 'extracted',
        rank: 0.5,
      }],
    });

    const res = await request(app).get('/api/search?q=invoice');

    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(1);
    expect(res.body.results[0].id).toBe('doc-1');

    // Should use ts_rank in the query
    const sql = mockQuery.mock.calls[1][0];
    expect(sql).toContain('ts_rank');
    expect(sql).toContain('to_tsquery');
  });

  it('performs keyword search when mode=keyword', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: 'doc-1', rank: 0.8 }],
    });

    const res = await request(app).get('/api/search?q=acme&mode=keyword');

    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(1);
  });

  it('performs semantic search when mode=semantic', async () => {
    const fakeVector = Array(1536).fill(0.1);
    mockEmbed.mockResolvedValueOnce(fakeVector);
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: 'doc-1', document_id: 'doc-1', similarity: 0.9 }],
    });

    const res = await request(app).get('/api/search?q=large invoices&mode=semantic');

    expect(res.status).toBe(200);
    expect(mockEmbed).toHaveBeenCalledWith('large invoices');

    const sql = mockQuery.mock.calls[1][0];
    expect(sql).toContain('<=>');
  });

  it('supports pagination with limit and offset', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '10' }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(app).get('/api/search?q=test&limit=5&offset=5');

    expect(res.status).toBe(200);
    expect(res.body.limit).toBe(5);
    expect(res.body.offset).toBe(5);
    expect(res.body.total).toBe(10);
  });

  it('returns empty results for no matches', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ count: '0' }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(app).get('/api/search?q=nonexistent');

    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([]);
  });
});
