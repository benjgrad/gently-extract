import { Router } from 'express';

const router = Router();

router.get('/', async (req, res) => {
  const pool = (req.app as any).locals?.pool;
  if (pool) {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'unhealthy', error: 'Database unreachable' });
    }
  } else {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  }
});

export default router;
