import { parsePagination, getPool } from '../../src/routes/helpers';
import { Request } from 'express';
import { Pool } from 'pg';

describe('parsePagination', () => {
  it('returns defaults when no query params provided', () => {
    const result = parsePagination({});
    expect(result).toEqual({ limit: 20, offset: 0 });
  });

  it('parses limit and offset from query', () => {
    const result = parsePagination({ limit: '50', offset: '10' });
    expect(result).toEqual({ limit: 50, offset: 10 });
  });

  it('clamps limit to default maxLimit of 100', () => {
    const result = parsePagination({ limit: '500' });
    expect(result.limit).toBe(100);
  });

  it('accepts custom maxLimit', () => {
    const result = parsePagination({ limit: '500' }, 1000);
    expect(result.limit).toBe(500);
  });

  it('clamps to custom maxLimit', () => {
    const result = parsePagination({ limit: '2000' }, 1000);
    expect(result.limit).toBe(1000);
  });

  it('handles NaN limit gracefully', () => {
    const result = parsePagination({ limit: 'abc' });
    expect(result.limit).toBe(20);
  });

  it('handles NaN offset gracefully', () => {
    const result = parsePagination({ offset: 'abc' });
    expect(result.offset).toBe(0);
  });

  it('handles negative values', () => {
    const result = parsePagination({ limit: '-5', offset: '-10' });
    // parseInt('-5') = -5, Math.min(-5, 100) = -5 — edge case
    // This matches current behavior in route files
    expect(result.limit).toBe(-5);
    expect(result.offset).toBe(-10);
  });
});

describe('getPool', () => {
  it('returns pool from app.locals', () => {
    const mockPool = { query: jest.fn() } as unknown as Pool;
    const req = {
      app: { locals: { pool: mockPool } },
    } as unknown as Request;

    expect(getPool(req)).toBe(mockPool);
  });
});
