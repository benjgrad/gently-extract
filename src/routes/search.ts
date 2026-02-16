import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { Embedder } from '../services/embedder';

const router = Router();

function getPool(req: Request): Pool {
  return req.app.locals.pool;
}

function getEmbedder(req: Request): Embedder {
  return req.app.locals.embedder;
}

// GET /api/search?q=...&mode=keyword|semantic|hybrid&limit=20&offset=0
router.get('/', async (req: Request, res: Response) => {
  try {
    const q = req.query.q as string;
    if (!q || q.trim().length === 0) {
      return res.status(400).json({ error: 'Missing required query parameter: q' });
    }

    const mode = (req.query.mode as string) || 'keyword';
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const pool = getPool(req);

    if (mode === 'semantic') {
      return await semanticSearch(req, res, pool, q, limit, offset);
    }

    // Default: keyword search (also used by hybrid for now)
    return await keywordSearch(res, pool, q, limit, offset);
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

async function keywordSearch(res: Response, pool: Pool, q: string, limit: number, offset: number) {
  // Convert query to tsquery format
  const tsquery = q.split(/\s+/).filter(Boolean).join(' & ');

  const countResult = await pool.query(
    `SELECT COUNT(*) FROM documents WHERE search_vector @@ to_tsquery('english', $1)`,
    [tsquery],
  );
  const total = parseInt(countResult.rows[0].count, 10);

  const { rows } = await pool.query(
    `SELECT id, source_filename, status, document_type_id, classification_confidence,
            word_count, created_at,
            ts_rank(search_vector, to_tsquery('english', $1)) AS rank
     FROM documents
     WHERE search_vector @@ to_tsquery('english', $1)
     ORDER BY rank DESC
     LIMIT $2 OFFSET $3`,
    [tsquery, limit, offset],
  );

  return res.json({ results: rows, total, limit, offset, mode: 'keyword' });
}

async function semanticSearch(req: Request, res: Response, pool: Pool, q: string, limit: number, offset: number) {
  const embedder = getEmbedder(req);
  const vector = await embedder.embed(q);
  const vectorStr = `[${vector.join(',')}]`;

  const countResult = await pool.query(
    `SELECT COUNT(*) FROM extractions WHERE embedding IS NOT NULL`,
  );
  const total = parseInt(countResult.rows[0].count, 10);

  const { rows } = await pool.query(
    `SELECT e.id, e.document_id, e.document_type_id, e.extracted_data, e.confidence,
            1 - (e.embedding <=> $1::vector) AS similarity
     FROM extractions e
     WHERE e.embedding IS NOT NULL
     ORDER BY e.embedding <=> $1::vector ASC
     LIMIT $2 OFFSET $3`,
    [vectorStr, limit, offset],
  );

  return res.json({ results: rows, total, limit, offset, mode: 'semantic' });
}

export default router;
