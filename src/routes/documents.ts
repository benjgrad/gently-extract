import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { ingest, toIngestionResponse } from '../services/ingestion';
import { Document } from '../types';

const router = Router();

function getPool(req: Request): Pool {
  return req.app.locals.pool;
}

// POST /api/documents — Submit a document for extraction
router.post('/', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { text, source_filename } = req.body;

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return res.status(400).json({ error: 'Missing or empty text field' });
    }

    const result = await ingest(pool, { text, source_filename });
    const response = toIngestionResponse(result);

    if (result.is_duplicate) {
      return res.status(200).json(response);
    }

    return res.status(202).json(response);
  } catch (err) {
    console.error('Error ingesting document:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/documents — List documents with pagination and filters
router.get('/', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const status = req.query.status as string | undefined;

    let whereClause = '';
    const params: unknown[] = [];

    if (status) {
      params.push(status);
      whereClause = `WHERE status = $${params.length}`;
    }

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM documents ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count, 10);

    params.push(limit, offset);
    const { rows } = await pool.query(
      `SELECT id, content_hash, source_filename, document_type_id,
              classification_confidence, status, word_count, created_at, updated_at
       FROM documents ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({ documents: rows, total, limit, offset });
  } catch (err) {
    console.error('Error listing documents:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/documents/:id — Get a single document with extraction results
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);

    const { rows: docs } = await pool.query<Document>(
      `SELECT * FROM documents WHERE id = $1`,
      [req.params.id]
    );

    if (docs.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const doc = docs[0];

    // Include extraction results if available
    const { rows: extractions } = await pool.query(
      `SELECT * FROM extractions WHERE document_id = $1 ORDER BY created_at DESC`,
      [doc.id]
    );

    res.json({ ...doc, extractions });
  } catch (err) {
    console.error('Error fetching document:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/documents/:id/reprocess — Re-queue a document for extraction
router.post('/:id/reprocess', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { instructions } = req.body || {};

    const { rows: docs } = await pool.query(
      `SELECT id FROM documents WHERE id = $1`,
      [req.params.id]
    );

    if (docs.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Clear stale extractions and extracted fields
    await pool.query(
      `DELETE FROM extracted_fields WHERE document_id = $1`,
      [req.params.id]
    );
    await pool.query(
      `DELETE FROM extractions WHERE document_id = $1`,
      [req.params.id]
    );

    // Delete existing queue entry and create a new pending one
    await pool.query(
      `DELETE FROM extraction_queue WHERE document_id = $1`,
      [req.params.id]
    );

    await pool.query(
      `INSERT INTO extraction_queue (document_id) VALUES ($1)`,
      [req.params.id]
    );

    // Reset document status and store review instructions
    await pool.query(
      `UPDATE documents SET status = 'pending', review_instructions = $1, updated_at = NOW() WHERE id = $2`,
      [instructions || null, req.params.id]
    );

    res.status(202).json({ id: req.params.id, status: 'pending' });
  } catch (err) {
    console.error('Error reprocessing document:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
