import { Pool } from 'pg';
import { ExtractionQueueJob } from '../types';

export interface WorkerOptions {
  pollIntervalMs?: number;
}

export interface Worker {
  claimJob(): Promise<ExtractionQueueJob | null>;
  completeJob(jobId: string): Promise<void>;
  failJob(jobId: string, error: string): Promise<void>;
  start(): void;
  stop(): Promise<void>;
}

export function createWorker(pool: Pool, options: WorkerOptions = {}): Worker {
  const pollIntervalMs = options.pollIntervalMs ?? 2000;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let currentJobPromise: Promise<void> | null = null;

  async function claimJob(): Promise<ExtractionQueueJob | null> {
    if (stopped) return null;

    const { rows } = await pool.query<ExtractionQueueJob>(
      `UPDATE extraction_queue
       SET status = 'processing',
           started_at = NOW(),
           attempts = attempts + 1
       WHERE id = (
         SELECT id FROM extraction_queue
         WHERE status = 'pending'
         ORDER BY priority DESC, created_at ASC
         LIMIT 1
         FOR UPDATE SKIP LOCKED
       )
       RETURNING *`,
    );

    return rows[0] ?? null;
  }

  async function completeJob(jobId: string): Promise<void> {
    await pool.query(
      `UPDATE extraction_queue
       SET status = 'completed', completed_at = NOW()
       WHERE id = $1`,
      [jobId],
    );
  }

  async function failJob(jobId: string, error: string): Promise<void> {
    const { rows } = await pool.query<{ attempts: number; max_attempts: number }>(
      `SELECT attempts, max_attempts FROM extraction_queue WHERE id = $1`,
      [jobId],
    );

    if (rows.length === 0) return;

    const { attempts, max_attempts } = rows[0];
    const newStatus = attempts >= max_attempts ? 'failed' : 'pending';

    await pool.query(
      `UPDATE extraction_queue
       SET status = $1, error_message = $2, started_at = NULL
       WHERE id = $3`,
      [newStatus, error, jobId],
    );
  }

  async function processNextJob(): Promise<void> {
    const job = await claimJob();
    if (!job) return;

    try {
      // Pipeline processing will be wired in Phase 4
      // For now, just complete the job
      await completeJob(job.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await failJob(job.id, message);
    }
  }

  function poll(): void {
    if (stopped) return;

    currentJobPromise = processNextJob()
      .catch((err) => {
        console.error('Worker poll error:', err);
      })
      .finally(() => {
        currentJobPromise = null;
        if (!stopped) {
          timer = setTimeout(poll, pollIntervalMs);
        }
      });
  }

  function start(): void {
    stopped = false;
    poll();
  }

  async function stop(): Promise<void> {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (currentJobPromise) {
      await currentJobPromise;
    }
  }

  return { claimJob, completeJob, failJob, start, stop };
}
