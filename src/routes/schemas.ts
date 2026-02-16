import { Router, Request, Response } from 'express';
import { Pool } from 'pg';

const router = Router();

function getPool(req: Request): Pool {
  return req.app.locals.pool;
}

// POST /api/schemas — Create a new document type
router.post('/', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { name, description, classification_config, extraction_schema } = req.body;

    if (!name || !description || !extraction_schema) {
      return res.status(400).json({
        error: 'Missing required fields: name, description, extraction_schema',
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO document_types (name, description, classification_config, extraction_schema)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, description, classification_config || {}, extraction_schema]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error creating schema:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/schemas — List active schemas
router.get('/', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { rows } = await pool.query(
      `SELECT * FROM document_types WHERE is_active = true ORDER BY created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Error listing schemas:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/schemas/:id — Get single schema by ID
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { rows } = await pool.query(
      `SELECT * FROM document_types WHERE id = $1`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Schema not found' });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching schema:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/schemas/:id — Update schema fields
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { id } = req.params;

    // Fetch current schema
    const { rows: existing } = await pool.query(
      `SELECT * FROM document_types WHERE id = $1`,
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Schema not found' });
    }

    const current = existing[0];
    const { name, description, classification_config, extraction_schema } = req.body;

    // Determine if extraction_schema changed (triggers version bump)
    let newVersion = current.version;
    if (
      extraction_schema !== undefined &&
      JSON.stringify(extraction_schema) !== JSON.stringify(current.extraction_schema)
    ) {
      newVersion = current.version + 1;
    }

    const { rows } = await pool.query(
      `UPDATE document_types
       SET name = $1,
           description = $2,
           classification_config = $3,
           extraction_schema = $4,
           version = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        name ?? current.name,
        description ?? current.description,
        classification_config ?? current.classification_config,
        extraction_schema ?? current.extraction_schema,
        newVersion,
        id,
      ]
    );

    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating schema:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/schemas/:id — Soft delete (set is_active=false)
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { rows } = await pool.query(
      `UPDATE document_types SET is_active = false, updated_at = NOW()
       WHERE id = $1 AND is_active = true
       RETURNING id`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Schema not found' });
    }

    res.status(204).send();
  } catch (err) {
    console.error('Error deleting schema:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/schemas/:id/examples — Add a few-shot example to a document type
router.post('/:id/examples', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { id } = req.params;

    // Verify schema exists
    const { rows: existing } = await pool.query(
      `SELECT id FROM document_types WHERE id = $1`,
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Schema not found' });
    }

    // Validate required fields
    const { content, label, notes } = req.body;

    if (!content) {
      return res.status(400).json({ error: 'Missing required field: content' });
    }

    const { rows } = await pool.query(
      `INSERT INTO document_type_examples (document_type_id, content, label, notes)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, content, label || 'positive', notes || null]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error creating example:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/schemas/:id/examples — List all examples for a document type
router.get('/:id/examples', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { id } = req.params;

    // Verify schema exists
    const { rows: existing } = await pool.query(
      `SELECT id FROM document_types WHERE id = $1`,
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Schema not found' });
    }

    const { rows } = await pool.query(
      `SELECT * FROM document_type_examples WHERE document_type_id = $1 ORDER BY created_at ASC`,
      [id]
    );

    res.json(rows);
  } catch (err) {
    console.error('Error listing examples:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
