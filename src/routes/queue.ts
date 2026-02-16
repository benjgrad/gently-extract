import { Router, Request, Response } from 'express';
import { Pool } from 'pg';

const router = Router();

function getPool(req: Request): Pool {
  return req.app.locals.pool;
}

// GET /api/queue — status counts + recent jobs
router.get('/', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);

    const { rows: countRows } = await pool.query(
      `SELECT status, COUNT(*)::int AS count FROM extraction_queue GROUP BY status`,
    );

    const counts: Record<string, number> = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
    };
    for (const row of countRows) {
      counts[row.status] = row.count;
    }

    const { rows: recent } = await pool.query(
      `SELECT id, document_id, status, priority, attempts, error_message, created_at, started_at, completed_at
       FROM extraction_queue
       ORDER BY created_at DESC
       LIMIT 20`,
    );

    res.json({ counts, recent });
  } catch (err) {
    console.error('Queue status error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/queue/retry-failed — reset failed jobs to pending
router.post('/retry-failed', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);

    const result = await pool.query(
      `UPDATE extraction_queue
       SET status = 'pending', error_message = NULL, started_at = NULL
       WHERE status = 'failed'`,
    );

    res.json({ reset_count: result.rowCount ?? 0 });
  } catch (err) {
    console.error('Queue retry error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
