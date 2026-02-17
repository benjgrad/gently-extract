import { Router, Request, Response } from 'express';
import { Pool } from 'pg';

const router = Router();

function getPool(req: Request): Pool {
  return req.app.locals.pool;
}

// GET /api/extractions?type=...&field=...&value=...&gt=...&lt=...
router.get('/', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { type, field, value, gt, lt } = req.query as Record<string, string | undefined>;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    if (!type || !field) {
      return res.status(400).json({ error: 'Missing required params: type and field' });
    }

    const conditions: string[] = [];
    const params: unknown[] = [];

    // Join through extractions to filter by document type name
    conditions.push(`dt.name ILIKE $${params.length + 1}`);
    params.push(type);

    // Dotted field names without numeric indices use LIKE for wildcard array queries
    // e.g., "line_items.description" → LIKE 'line_items.%.description'
    // Fully-qualified paths with indices use exact match
    // e.g., "line_items.0.description" → = 'line_items.0.description'
    const parts = field.split('.');
    const hasNumericSegment = parts.some((p) => /^\d+$/.test(p));

    if (parts.length > 1 && !hasNumericSegment) {
      conditions.push(`ef.field_name LIKE $${params.length + 1}`);
      params.push(parts.join('.%.'));
    } else {
      conditions.push(`ef.field_name = $${params.length + 1}`);
      params.push(field);
    }

    if (value !== undefined) {
      conditions.push(`ef.field_value ILIKE $${params.length + 1}`);
      params.push(`%${value}%`);
    }

    if (gt !== undefined) {
      conditions.push(`CAST(ef.field_value AS NUMERIC) > $${params.length + 1}`);
      params.push(parseFloat(gt));
    }

    if (lt !== undefined) {
      conditions.push(`CAST(ef.field_value AS NUMERIC) < $${params.length + 1}`);
      params.push(parseFloat(lt));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM extracted_fields ef
       JOIN extractions e ON ef.extraction_id = e.id
       JOIN document_types dt ON e.document_type_id = dt.id
       ${whereClause}`,
      params,
    );
    const total = parseInt(countResult.rows[0].count, 10);

    params.push(limit, offset);
    const { rows } = await pool.query(
      `SELECT ef.* FROM extracted_fields ef
       JOIN extractions e ON ef.extraction_id = e.id
       JOIN document_types dt ON e.document_type_id = dt.id
       ${whereClause}
       ORDER BY ef.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    res.json({ results: rows, total, limit, offset });
  } catch (err) {
    console.error('Structured query error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/extractions/:id — single extraction with provenance
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { rows } = await pool.query(
      'SELECT * FROM extractions WHERE id = $1',
      [req.params.id],
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Extraction not found' });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error('Extraction fetch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
