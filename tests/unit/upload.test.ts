import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { app } from '../../src/app';
import { getTestPool, resetTestDb, closeTestDb } from '../helpers/test-db';
import { Pool } from 'pg';

const fixturesDir = path.join(__dirname, '..', 'fixtures');

let pool: Pool;

beforeAll(() => {
  pool = getTestPool();
  app.locals.pool = pool;
  // Mock AI client for image OCR tests
  app.locals.aiClient = {
    chatJSON: jest.fn(),
    vision: jest.fn().mockResolvedValue('OCR extracted text from image'),
  };
});

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

describe('POST /api/documents/upload', () => {
  it('returns 202 for a .txt file upload', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .attach('file', path.join(fixturesDir, 'sample.txt'));

    expect(res.status).toBe(202);
    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('pending');
    expect(res.body.is_duplicate).toBe(false);
  });

  it('returns 202 for a .pdf file upload', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .attach('file', path.join(fixturesDir, 'sample.pdf'));

    expect(res.status).toBe(202);
    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('pending');
  });

  it('returns 202 for a .docx file upload', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .attach('file', path.join(fixturesDir, 'sample.docx'));

    expect(res.status).toBe(202);
    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('pending');
  });

  it('returns 202 for a .png image upload (uses AI vision)', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .attach('file', Buffer.from('fake-png-data'), 'scan.png');

    expect(res.status).toBe(202);
    expect(res.body.id).toBeDefined();
    expect(app.locals.aiClient.vision).toHaveBeenCalled();
  });

  it('returns 400 for unsupported file type', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .attach('file', Buffer.from('col1,col2\na,b'), 'data.csv');

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Unsupported file type');
  });

  it('returns 400 when no file is provided', async () => {
    const res = await request(app)
      .post('/api/documents/upload');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('No file provided');
  });

  it('returns 400 for empty text file', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .attach('file', Buffer.from(''), 'empty.txt');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('File contains no extractable text');
  });

  it('returns 200 with is_duplicate for duplicate file upload', async () => {
    const filePath = path.join(fixturesDir, 'sample.txt');

    const first = await request(app)
      .post('/api/documents/upload')
      .attach('file', filePath);
    expect(first.status).toBe(202);

    const second = await request(app)
      .post('/api/documents/upload')
      .attach('file', filePath);
    expect(second.status).toBe(200);
    expect(second.body.is_duplicate).toBe(true);
    expect(second.body.id).toBe(first.body.id);
  });
});
