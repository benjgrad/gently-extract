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

describe('GET /api/queue', () => {
  it('returns status counts and recent jobs', async () => {
    // Status counts query (::int cast returns numbers from real PG)
    mockQuery.mockResolvedValueOnce({
      rows: [
        { status: 'pending', count: 5 },
        { status: 'processing', count: 2 },
        { status: 'completed', count: 10 },
        { status: 'failed', count: 1 },
      ],
    });
    // Recent jobs query
    mockQuery.mockResolvedValueOnce({
      rows: [
        { id: 'job-1', document_id: 'doc-1', status: 'pending', created_at: new Date() },
        { id: 'job-2', document_id: 'doc-2', status: 'completed', created_at: new Date() },
      ],
    });

    const res = await request(app).get('/api/queue');

    expect(res.status).toBe(200);
    expect(res.body.counts).toBeDefined();
    expect(res.body.counts.pending).toBe(5);
    expect(res.body.counts.processing).toBe(2);
    expect(res.body.counts.completed).toBe(10);
    expect(res.body.counts.failed).toBe(1);
    expect(res.body.recent).toHaveLength(2);
  });
});

describe('POST /api/queue/retry-failed', () => {
  it('resets failed jobs to pending', async () => {
    mockQuery.mockResolvedValueOnce({ rowCount: 3 });

    const res = await request(app).post('/api/queue/retry-failed');

    expect(res.status).toBe(200);
    expect(res.body.reset_count).toBe(3);

    const sql = mockQuery.mock.calls[0][0];
    expect(sql).toContain("status = 'pending'");
    expect(sql).toContain("status = 'failed'");
  });

  it('returns 0 when no failed jobs', async () => {
    mockQuery.mockResolvedValueOnce({ rowCount: 0 });

    const res = await request(app).post('/api/queue/retry-failed');

    expect(res.status).toBe(200);
    expect(res.body.reset_count).toBe(0);
  });
});
