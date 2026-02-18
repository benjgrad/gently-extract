import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { ingest, toIngestionResponse } from '../services/ingestion';
import { extractText, isSupportedFile, UnsupportedFileTypeError } from '../services/text-extractor';
import { AIClient } from '../ai/client';
import { Document } from '../types';

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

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

// POST /api/documents/upload — Upload a file for extraction
router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const aiClient: AIClient | undefined = req.app.locals.aiClient;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    if (!isSupportedFile(file.originalname)) {
      return res.status(400).json({
        error: 'Unsupported file type. Supported: .txt, .pdf, .docx, .png, .jpg, .jpeg',
      });
    }

    const text = await extractText(file.buffer, file.originalname, aiClient);

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'File contains no extractable text' });
    }

    const result = await ingest(pool, {
      text: text.trim(),
      source_filename: file.originalname,
    });

    // Save original file to disk for later viewing
    if (!result.is_duplicate) {
      try {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        const ext = path.extname(file.originalname).toLowerCase();
        const filePath = path.join(UPLOADS_DIR, `${result.doc.id}${ext}`);
        fs.writeFileSync(filePath, file.buffer);
        const relativePath = `uploads/${result.doc.id}${ext}`;
        await pool.query(
          `UPDATE documents SET original_file_path = $1 WHERE id = $2`,
          [relativePath, result.doc.id]
        );
      } catch (saveErr) {
        console.error('Failed to save original file:', saveErr);
        // Non-fatal — extraction still works without the file
      }
    }

    const response = toIngestionResponse(result);

    return res.status(result.is_duplicate ? 200 : 202).json(response);
  } catch (err) {
    if (err instanceof UnsupportedFileTypeError) {
      return res.status(400).json({ error: err.message });
    }
    console.error('Error uploading document:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/documents — List documents with pagination and filters
router.get('/', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 1000);
    const offset = parseInt(req.query.offset as string) || 0;
    const status = req.query.status as string | undefined;
    const source = req.query.source as string | undefined;
    const typeId = req.query.type as string | undefined;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (source) {
      params.push(source + '/%');
      conditions.push(`source_filename LIKE $${params.length}`);
    }
    if (typeId) {
      params.push(typeId);
      conditions.push(`document_type_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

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

// GET /api/documents/stats — Document status counts
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { rows } = await pool.query(
      `SELECT status, COUNT(*)::int AS count FROM documents GROUP BY status`
    );
    const counts: Record<string, number> = {};
    for (const row of rows) {
      counts[row.status] = row.count;
    }
    res.json({ counts, total: Object.values(counts).reduce((a, b) => a + b, 0) });
  } catch (err) {
    console.error('Error fetching document stats:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/documents/sources — Distinct data source prefixes
router.get('/sources', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { rows } = await pool.query(
      `SELECT DISTINCT split_part(source_filename, '/', 1) AS source, COUNT(*)::int AS count
       FROM documents
       WHERE source_filename IS NOT NULL
       GROUP BY source
       ORDER BY source`
    );
    res.json({ sources: rows });
  } catch (err) {
    console.error('Error listing sources:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/documents/:id/file — Serve the original uploaded file
router.get('/:id/file', async (req: Request, res: Response) => {
  try {
    const pool = getPool(req);
    const { rows } = await pool.query<Document>(
      `SELECT original_file_path FROM documents WHERE id = $1`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const filePath = rows[0].original_file_path;
    if (!filePath) {
      return res.status(404).json({ error: 'No original file stored for this document' });
    }

    const absolutePath = path.resolve(__dirname, '../../', filePath);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ error: 'Original file not found on disk' });
    }

    const ext = path.extname(absolutePath).toLowerCase();
    const contentTypes: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.pdf': 'application/pdf',
      '.txt': 'text/plain',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };

    res.setHeader('Content-Type', contentTypes[ext] || 'application/octet-stream');
    fs.createReadStream(absolutePath).pipe(res);
  } catch (err) {
    console.error('Error serving file:', err);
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
