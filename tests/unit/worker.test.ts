import { Pool } from 'pg';
import { ExtractionQueueJob } from '../../src/types';

// Mock pool helper
function createMockPool() {
  return {
    query: jest.fn(),
  } as unknown as Pool;
}

describe('worker', () => {
  let createWorker: typeof import('../../src/services/worker').createWorker;

  beforeAll(() => {
    createWorker = require('../../src/services/worker').createWorker;
  });

  describe('claimJob', () => {
    it('claims a pending job using FOR UPDATE SKIP LOCKED', async () => {
      const mockJob: ExtractionQueueJob = {
        id: 'job-1',
        document_id: 'doc-1',
        status: 'processing',
        priority: 0,
        attempts: 1,
        max_attempts: 3,
        error_message: null,
        created_at: new Date(),
        started_at: new Date(),
        completed_at: null,
      };

      const pool = createMockPool();
      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [mockJob] });

      const worker = createWorker(pool);
      const job = await worker.claimJob();

      expect(job).toEqual(mockJob);

      // Verify the SQL uses FOR UPDATE SKIP LOCKED
      const sql = (pool.query as jest.Mock).mock.calls[0][0];
      expect(sql).toContain('FOR UPDATE SKIP LOCKED');
      expect(sql).toContain("status = 'pending'");
    });

    it('returns null when no jobs available', async () => {
      const pool = createMockPool();
      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const worker = createWorker(pool);
      const job = await worker.claimJob();

      expect(job).toBeNull();
    });

    it('marks job as processing with started_at timestamp', async () => {
      const pool = createMockPool();
      (pool.query as jest.Mock).mockResolvedValueOnce({
        rows: [{
          id: 'job-1',
          document_id: 'doc-1',
          status: 'processing',
          priority: 0,
          attempts: 1,
          max_attempts: 3,
          error_message: null,
          created_at: new Date(),
          started_at: new Date(),
          completed_at: null,
        }],
      });

      const worker = createWorker(pool);
      await worker.claimJob();

      const sql = (pool.query as jest.Mock).mock.calls[0][0];
      expect(sql).toContain("status = 'processing'");
      expect(sql).toContain('started_at');
      expect(sql).toContain('attempts = attempts + 1');
    });
  });

  describe('completeJob', () => {
    it('marks job as completed with completed_at timestamp', async () => {
      const pool = createMockPool();
      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const worker = createWorker(pool);
      await worker.completeJob('job-1');

      const [sql, params] = (pool.query as jest.Mock).mock.calls[0];
      expect(sql).toContain("status = 'completed'");
      expect(sql).toContain('completed_at');
      expect(params).toContain('job-1');
    });
  });

  describe('failJob', () => {
    it('resets to pending if attempts < max_attempts', async () => {
      const pool = createMockPool();
      (pool.query as jest.Mock).mockResolvedValueOnce({
        rows: [{ attempts: 1, max_attempts: 3 }],
      });
      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const worker = createWorker(pool);
      await worker.failJob('job-1', 'something went wrong');

      const calls = (pool.query as jest.Mock).mock.calls;
      // Should query current job state first
      expect(calls[0][0]).toContain('SELECT');
      expect(calls[0][1]).toContain('job-1');

      // Then update — status passed as param, should be 'pending' (retry)
      const [updateSql, updateParams] = calls[1];
      expect(updateSql).toContain('status');
      expect(updateSql).toContain('error_message');
      expect(updateParams).toContain('pending');
      expect(updateParams).toContain('something went wrong');
    });

    it('marks as failed if attempts >= max_attempts', async () => {
      const pool = createMockPool();
      (pool.query as jest.Mock).mockResolvedValueOnce({
        rows: [{ attempts: 3, max_attempts: 3 }],
      });
      (pool.query as jest.Mock).mockResolvedValueOnce({ rows: [] });

      const worker = createWorker(pool);
      await worker.failJob('job-1', 'permanent failure');

      const calls = (pool.query as jest.Mock).mock.calls;
      const [updateSql, updateParams] = calls[1];
      expect(updateSql).toContain('status');
      expect(updateSql).toContain('error_message');
      expect(updateParams).toContain('failed');
      expect(updateParams).toContain('permanent failure');
    });
  });

  describe('start/stop', () => {
    it('stop() prevents claiming new jobs', async () => {
      const pool = createMockPool();
      // Return no jobs so polling exits quickly
      (pool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const worker = createWorker(pool, { pollIntervalMs: 50 });
      worker.start();

      // Let it poll once
      await new Promise((r) => setTimeout(r, 80));
      await worker.stop();

      // After stop, claimJob should return null without querying
      (pool.query as jest.Mock).mockClear();
      const job = await worker.claimJob();
      expect(job).toBeNull();
      expect(pool.query).not.toHaveBeenCalled();
    });

    it('start() begins polling for jobs', async () => {
      const pool = createMockPool();
      (pool.query as jest.Mock).mockResolvedValue({ rows: [] });

      const worker = createWorker(pool, { pollIntervalMs: 30 });
      worker.start();

      // Let it poll a few times
      await new Promise((r) => setTimeout(r, 100));
      await worker.stop();

      // Should have polled at least once
      expect((pool.query as jest.Mock).mock.calls.length).toBeGreaterThanOrEqual(1);
    });
  });
});
