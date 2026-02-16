# Schema-Driven Document Extraction Service — TDD Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (phases 3-5) or superpowers:subagent-driven-development (phases 1, 2, 6) to implement this plan task-by-task.

**Goal:** Build a service that ingests documents, classifies them against user-defined schemas, extracts structured data, and makes it queryable — with TDD throughout.

**Architecture:** Express REST API backed by Postgres (pgvector + tsvector). Documents flow through an async pipeline: ingest → profile → classify (LLM) → chunk → extract (LLM) → embed → index. A polling worker claims jobs via FOR UPDATE SKIP LOCKED. Three query paths: keyword (BM25), semantic (vector), structured (field-level).

**Tech Stack:** Node.js, TypeScript, Express, Postgres 16 + pgvector, OpenAI (gpt-4o-mini, text-embedding-3-small), Jest, React + Vite

---

## Phase 1: Infrastructure

**Execution:** `superpowers:subagent-driven-development` (mechanical, independent tasks)

### Task 1.1: Initialize Node.js Project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`

**Step 1: Create package.json**

```json
{
  "name": "gently-extract",
  "version": "1.0.0",
  "description": "Schema-driven document extraction service",
  "main": "dist/index.js",
  "scripts": {
    "build": "tsc",
    "dev": "ts-node-dev --respawn src/index.ts",
    "start": "node dist/index.js",
    "test": "jest --forceExit --detectOpenHandles",
    "migrate": "ts-node src/db/migrate.ts",
    "seed": "ts-node src/db/seed.ts"
  },
  "dependencies": {
    "express": "^4.18.2",
    "pg": "^8.11.3",
    "pgvector": "^0.2.0",
    "openai": "^4.28.0",
    "dotenv": "^16.4.1"
  },
  "devDependencies": {
    "@types/express": "^4.17.21",
    "@types/jest": "^29.5.11",
    "@types/node": "^20.11.5",
    "@types/pg": "^8.10.9",
    "jest": "^29.7.0",
    "ts-jest": "^29.1.1",
    "ts-node": "^10.9.2",
    "ts-node-dev": "^2.0.0",
    "typescript": "^5.3.3"
  }
}
```

**Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

**Step 3: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, `package-lock.json` generated

**Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors (no source files yet, clean exit)

**Step 5: Commit**

```bash
git add package.json package-lock.json tsconfig.json
git commit -m "chore: initialize Node.js project with TypeScript"
```

---

### Task 1.2: Jest Configuration

**Files:**
- Create: `jest.config.ts`

**Step 1: Create jest.config.ts**

```typescript
import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  setupFilesAfterEnv: [],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/index.ts',
    '!src/db/migrate.ts',
    '!src/db/seed.ts',
  ],
};

export default config;
```

**Step 2: Create a smoke test**

Create: `tests/unit/smoke.test.ts`

```typescript
describe('smoke test', () => {
  it('jest is configured correctly', () => {
    expect(1 + 1).toBe(2);
  });
});
```

**Step 3: Run test to verify Jest works**

Run: `npm test`
Expected: 1 test passing

**Step 4: Commit**

```bash
git add jest.config.ts tests/unit/smoke.test.ts
git commit -m "chore: configure Jest with TypeScript"
```

---

### Task 1.3: Docker Compose + Postgres with pgvector

**Files:**
- Create: `docker-compose.yml`
- Create: `.env.example`

**Step 1: Create docker-compose.yml**

```yaml
services:
  postgres:
    image: pgvector/pgvector:pg16
    ports:
      - '5432:5432'
    environment:
      POSTGRES_DB: gently_extract
      POSTGRES_USER: gently
      POSTGRES_PASSWORD: gently_dev
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

**Step 2: Create .env.example**

```
DATABASE_URL=postgresql://gently:gently_dev@localhost:5432/gently_extract
OPENAI_API_KEY=sk-your-key-here
PORT=3000
WORKER_POLL_INTERVAL_MS=2000
CLASSIFICATION_CONFIDENCE_THRESHOLD=0.6
```

**Step 3: Create .env (local, gitignored)**

Copy `.env.example` to `.env` with real values.

**Step 4: Start Postgres**

Run: `docker compose up -d`
Expected: Postgres container running on port 5432

**Step 5: Verify connection**

Run: `docker compose exec postgres psql -U gently -d gently_extract -c "SELECT 1"`
Expected: Returns `1`

**Step 6: Commit**

```bash
git add docker-compose.yml .env.example
git commit -m "chore: add Docker Compose with Postgres 16 + pgvector"
```

---

### Task 1.4: Config Module

**Files:**
- Create: `src/config.ts`
- Test: `tests/unit/config.test.ts`

**Step 1: Write the failing test**

```typescript
// tests/unit/config.test.ts
describe('config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('loads config from environment variables', () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.OPENAI_API_KEY = 'sk-test';
    process.env.PORT = '4000';

    const { config } = require('../../src/config');

    expect(config.databaseUrl).toBe('postgresql://test:test@localhost:5432/test');
    expect(config.openaiApiKey).toBe('sk-test');
    expect(config.port).toBe(4000);
  });

  it('uses default values when optional env vars are missing', () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.OPENAI_API_KEY = 'sk-test';
    delete process.env.PORT;

    const { config } = require('../../src/config');

    expect(config.port).toBe(3000);
    expect(config.workerPollIntervalMs).toBe(2000);
    expect(config.classificationConfidenceThreshold).toBe(0.6);
  });

  it('throws if required env vars are missing', () => {
    delete process.env.DATABASE_URL;
    delete process.env.OPENAI_API_KEY;

    expect(() => require('../../src/config')).toThrow();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/unit/config.test.ts`
Expected: FAIL — module not found

**Step 3: Write minimal implementation**

```typescript
// src/config.ts
import dotenv from 'dotenv';
dotenv.config();

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const config = {
  databaseUrl: required('DATABASE_URL'),
  openaiApiKey: required('OPENAI_API_KEY'),
  port: parseInt(process.env.PORT || '3000', 10),
  workerPollIntervalMs: parseInt(process.env.WORKER_POLL_INTERVAL_MS || '2000', 10),
  classificationConfidenceThreshold: parseFloat(
    process.env.CLASSIFICATION_CONFIDENCE_THRESHOLD || '0.6'
  ),
};
```

**Step 4: Run test to verify it passes**

Run: `npm test -- tests/unit/config.test.ts`
Expected: 3 tests passing

**Step 5: Commit**

```bash
git add src/config.ts tests/unit/config.test.ts
git commit -m "feat: add typed config module with env validation"
```

---

### Task 1.5: Database Pool + Migration Runner

**Files:**
- Create: `src/db/pool.ts`
- Create: `src/db/migrate.ts`
- Create: `src/db/migrations/001_extensions.sql`
- Create: `src/db/migrations/002_schema.sql`

**Step 1: Create pool.ts**

```typescript
// src/db/pool.ts
import { Pool } from 'pg';
import { config } from '../config';

export const pool = new Pool({
  connectionString: config.databaseUrl,
});

pool.on('error', (err) => {
  console.error('Unexpected pool error', err);
  process.exit(1);
});
```

**Step 2: Create migrate.ts**

```typescript
// src/db/migrate.ts
import fs from 'fs';
import path from 'path';
import { pool } from './pool';

async function migrate() {
  const migrationsDir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(migrationsDir).sort();

  // Create migrations tracking table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  for (const file of files) {
    if (!file.endsWith('.sql')) continue;

    const { rows } = await pool.query(
      'SELECT 1 FROM _migrations WHERE name = $1',
      [file]
    );
    if (rows.length > 0) {
      console.log(`Skipping ${file} (already applied)`);
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    console.log(`Applying ${file}...`);
    await pool.query(sql);
    await pool.query('INSERT INTO _migrations (name) VALUES ($1)', [file]);
  }

  console.log('Migrations complete');
  await pool.end();
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
```

**Step 3: Create 001_extensions.sql**

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";
```

**Step 4: Create 002_schema.sql**

Full schema from plan.md: `document_types`, `document_type_examples`, `documents`, `extraction_queue`, `extractions`, `extracted_fields` — all tables with indexes.

(See plan.md "Database Schema" section for exact SQL. Copy all CREATE TABLE + CREATE INDEX statements.)

**Step 5: Run migrations against Docker Postgres**

Run: `npm run migrate`
Expected: "Applying 001_extensions.sql... Applying 002_schema.sql... Migrations complete"

**Step 6: Verify tables exist**

Run: `docker compose exec postgres psql -U gently -d gently_extract -c "\dt"`
Expected: Lists all 7 tables (including _migrations)

**Step 7: Commit**

```bash
git add src/db/pool.ts src/db/migrate.ts src/db/migrations/
git commit -m "feat: add database pool, migration runner, and schema"
```

---

### Task 1.6: Express Skeleton + Health Route

**Files:**
- Create: `src/app.ts` (Express setup — exported for tests)
- Create: `src/index.ts` (server startup + worker — not imported by tests)
- Create: `src/routes/health.ts`
- Create: `src/middleware/error-handler.ts`
- Create: `src/middleware/request-id.ts`
- Test: `tests/unit/health.test.ts`

> **IMPORTANT:** `app.ts` and `index.ts` are separate to avoid eager config/pool loading in tests.
> Tests import from `app.ts`. Only `index.ts` imports `config.ts` and `db/pool.ts`.

**Step 1: Write the failing test**

```typescript
// tests/unit/health.test.ts
import request from 'supertest';
// Will need: npm install supertest @types/supertest --save-dev
import { app } from '../../src/app';

describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('includes a request ID header', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-request-id']).toBeDefined();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/unit/health.test.ts`
Expected: FAIL — module not found

**Step 3: Install supertest**

Run: `npm install supertest @types/supertest --save-dev`

**Step 4: Create request-id middleware**

```typescript
// src/middleware/request-id.ts
import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

export function requestId(req: Request, res: Response, next: NextFunction) {
  const id = (req.headers['x-request-id'] as string) || crypto.randomUUID();
  res.setHeader('x-request-id', id);
  (req as any).requestId = id;
  next();
}
```

**Step 5: Create error handler middleware**

```typescript
// src/middleware/error-handler.ts
import { Request, Response, NextFunction } from 'express';

export function errorHandler(err: Error, req: Request, res: Response, next: NextFunction) {
  console.error(`[${(req as any).requestId}] Error:`, err.message);
  res.status(500).json({
    error: 'Internal server error',
    requestId: (req as any).requestId,
  });
}
```

**Step 6: Create health route**

The health route should NOT eagerly import the db pool. Accept it as a dependency or
check availability at request time so the app module can be imported without a live database.

```typescript
// src/routes/health.ts
import { Router } from 'express';

const router = Router();

router.get('/', async (req, res) => {
  // Pool is attached to app at startup in index.ts; tests don't need it
  const pool = (req.app as any).locals?.pool;
  if (pool) {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    } catch (err) {
      res.status(503).json({ status: 'unhealthy', error: 'Database unreachable' });
    }
  } else {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  }
});

export default router;
```

**Step 7: Create Express app (src/app.ts)**

```typescript
// src/app.ts — Express setup. Exported for tests. Does NOT import config or pool.
import express from 'express';
import { requestId } from './middleware/request-id';
import { errorHandler } from './middleware/error-handler';
import healthRouter from './routes/health';

export const app = express();

app.use(express.json({ limit: '5mb' }));
app.use(requestId);

// Routes
app.use('/api/health', healthRouter);

// Error handling
app.use(errorHandler);
```

**Step 8: Create server entry point (src/index.ts)**

```typescript
// src/index.ts — Server startup. Imports config and pool. NOT imported by tests.
import { config } from './config';
import { pool } from './db/pool';
import { app } from './app';

// Make pool available to routes via app.locals
app.locals.pool = pool;

const port = config.port;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
```

**Step 9: Run tests**

Run: `npm test -- tests/unit/health.test.ts`
Expected: 2 tests passing (no config/pool errors because tests import from app.ts)

**Step 10: Verify build**

Run: `npm run build`
Expected: Compiles to `dist/` with no errors

**Step 11: Commit**

```bash
git add src/app.ts src/index.ts src/routes/health.ts src/middleware/ tests/unit/health.test.ts package.json package-lock.json
git commit -m "feat: add Express skeleton with health route and middleware"
```

---

### Task 1.7: Types Module

**Files:**
- Create: `src/types/index.ts`

**Step 1: Create shared types**

```typescript
// src/types/index.ts

// Document Types (Schema Registry)
export interface FieldDefinition {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'array';
  required: boolean;
  description: string;
  items?: { fields: FieldDefinition[] }; // For array types
}

export interface ExtractionSchema {
  fields: FieldDefinition[];
}

export interface ClassificationConfig {
  keywords: string[];
  structural_patterns: string[];
  negative_indicators: string[];
  expected_sections: string[];
}

export interface DocumentType {
  id: string;
  name: string;
  description: string;
  version: number;
  is_active: boolean;
  classification_config: ClassificationConfig;
  extraction_schema: ExtractionSchema;
  created_at: Date;
  updated_at: Date;
}

export interface DocumentTypeExample {
  id: string;
  document_type_id: string;
  content: string;
  label: 'positive' | 'negative';
  notes: string | null;
  created_at: Date;
}

// Documents
export type DocumentStatus = 'pending' | 'processing' | 'classified' | 'extracted' | 'failed';

export interface Document {
  id: string;
  original_text: string;
  content_hash: string;
  source_filename: string | null;
  document_type_id: string | null;
  classification_confidence: number | null;
  classification_reasoning: string | null;
  status: DocumentStatus;
  error_message: string | null;
  word_count: number;
  section_count: number | null;
  has_tables: boolean | null;
  language: string | null;
  created_at: Date;
  updated_at: Date;
}

// Extraction Queue
export type QueueStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface ExtractionQueueJob {
  id: string;
  document_id: string;
  status: QueueStatus;
  priority: number;
  attempts: number;
  max_attempts: number;
  error_message: string | null;
  created_at: Date;
  started_at: Date | null;
  completed_at: Date | null;
}

// Extractions
export interface FieldProvenance {
  section: string;
  text_snippet: string;
}

export interface Extraction {
  id: string;
  document_id: string;
  document_type_id: string;
  schema_version: number;
  extracted_data: Record<string, unknown>;
  confidence: number | null;
  field_confidences: Record<string, number> | null;
  extraction_notes: string | null;
  field_provenance: Record<string, FieldProvenance> | null;
  created_at: Date;
}

export interface ExtractedField {
  id: string;
  extraction_id: string;
  document_id: string;
  field_name: string;
  field_value: string | null;
  field_type: string;
  confidence: number | null;
  source_snippet: string | null;
  created_at: Date;
}

// API Request/Response types
export interface IngestionRequest {
  text: string;
  source_filename?: string;
}

export interface IngestionResponse {
  id: string;
  status: DocumentStatus;
  is_duplicate: boolean;
}

export interface SearchQuery {
  q: string;
  mode?: 'keyword' | 'semantic' | 'hybrid';
  type?: string;
  limit?: number;
  offset?: number;
}

export interface StructuredQuery {
  type: string;
  field: string;
  value?: string;
  gt?: number;
  lt?: number;
  limit?: number;
  offset?: number;
}
```

**Step 2: Verify build**

Run: `npm run build`
Expected: Compiles cleanly

**Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "feat: add shared TypeScript type definitions"
```

---

### Task 1.8: Test Infrastructure

**Files:**
- Create: `tests/helpers/test-db.ts`
- Create: `tests/helpers/setup.ts`

> **Why here:** Phase 2 tests need a test database. This must exist before Task 2.1.

**Step 1: Create Jest setup file for env vars**

```typescript
// tests/helpers/setup.ts
// Set test environment variables BEFORE any module imports config
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://gently:gently_dev@localhost:5432/gently_extract_test';
process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || 'sk-test-key-not-real';
```

**Step 2: Create test-db.ts helper**

```typescript
// tests/helpers/test-db.ts
import { Pool } from 'pg';

const TEST_DB_URL = process.env.DATABASE_URL || 'postgresql://gently:gently_dev@localhost:5432/gently_extract_test';

let pool: Pool;

export function getTestPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: TEST_DB_URL });
  }
  return pool;
}

export async function resetTestDb(): Promise<void> {
  const p = getTestPool();
  await p.query('BEGIN');
  // Truncate all tables in reverse dependency order
  await p.query(`
    TRUNCATE extracted_fields, extractions, extraction_queue, documents,
             document_type_examples, document_types CASCADE
  `);
  await p.query('COMMIT');
}

export async function closeTestDb(): Promise<void> {
  if (pool) {
    await pool.end();
  }
}
```

**Step 3: Update jest.config.ts to use setup file**

Add to `setupFilesAfterEnv`:

```typescript
setupFilesAfterEnv: ['<rootDir>/tests/helpers/setup.ts'],
```

**Step 4: Create test database**

Run: `docker compose exec postgres psql -U gently -c "CREATE DATABASE gently_extract_test"`
Run: `DATABASE_URL=postgresql://gently:gently_dev@localhost:5432/gently_extract_test npm run migrate`

**Step 5: Verify tests still pass**

Run: `npm test`
Expected: Smoke test + health test still passing

**Step 6: Commit**

```bash
git add tests/helpers/setup.ts tests/helpers/test-db.ts jest.config.ts
git commit -m "chore: add test database helper and Jest environment setup"
```

---

## Phase 2: Schema Registry

**Execution:** `superpowers:subagent-driven-development` (CRUD is formulaic)

### Task 2.1: Schema CRUD Routes

**Files:**
- Create: `src/routes/schemas.ts`
- Test: `tests/unit/schemas.test.ts`

**Step 1: Write failing tests for schema CRUD**

Test cases:
1. `POST /api/schemas` — creates document type, returns 201
2. `GET /api/schemas` — lists active schemas
3. `GET /api/schemas/:id` — returns schema with examples
4. `PUT /api/schemas/:id` — updates schema, bumps version if extraction_schema changed
5. `DELETE /api/schemas/:id` — soft deletes (sets is_active=false)

Use a test database (create/drop per test suite). See `tests/helpers/test-db.ts` for setup/teardown.

**Step 2: Run tests to verify they fail**

Run: `npm test -- tests/unit/schemas.test.ts`
Expected: FAIL — routes not implemented

**Step 3: Implement schema routes**

Key behaviors:
- `POST` validates required fields (name, description, extraction_schema)
- `PUT` compares extraction_schema — bumps version only if changed
- `DELETE` sets `is_active = false` (soft delete)
- All return proper status codes and JSON

**Step 4: Run tests**

Run: `npm test -- tests/unit/schemas.test.ts`
Expected: All tests passing

**Step 5: Commit**

```bash
git add src/routes/schemas.ts tests/unit/schemas.test.ts tests/helpers/
git commit -m "feat: add schema CRUD routes with version management"
```

---

### Task 2.2: Examples Endpoint

**Files:**
- Modify: `src/routes/schemas.ts`
- Test: `tests/unit/schemas-examples.test.ts`

**Step 1: Write failing tests**

Test cases:
1. `POST /api/schemas/:id/examples` — adds example document (positive/negative label)
2. `GET /api/schemas/:id/examples` — lists examples for a schema
3. Returns 404 for non-existent schema

**Step 2: Run to verify fail, implement, run to verify pass**

**Step 3: Commit**

```bash
git add src/routes/schemas.ts tests/unit/schemas-examples.test.ts
git commit -m "feat: add document type examples endpoint for few-shot classification"
```

---

### Task 2.3: Seed Data

**Files:**
- Create: `src/db/seed.ts`
- Test: manual verification via `npm run seed`

**Step 1: Create seed.ts**

Seed 3 document types (Invoice, Purchase Order, Receipt) with:
- Full `classification_config` (keywords, structural_patterns, negative_indicators, expected_sections)
- Full `extraction_schema` (all fields from plan.md)
- 2 positive examples each in `document_type_examples`

**Step 2: Run seed**

Run: `npm run seed`
Expected: "Seeded 3 document types with 6 examples"

**Step 3: Verify**

Run: `curl http://localhost:3000/api/schemas | jq`
Expected: Returns 3 active schemas

**Step 4: Commit**

```bash
git add src/db/seed.ts
git commit -m "feat: add seed data with 3 ERP document types and examples"
```

---

### Task 2.4: Wire Schema Routes to App

**Files:**
- Modify: `src/index.ts`

**Step 1: Register schema routes**

Add `app.use('/api/schemas', schemaRouter)` to `src/index.ts`.

**Step 2: Run all tests**

Run: `npm test`
Expected: All tests passing

**Step 3: Commit**

```bash
git add src/index.ts
git commit -m "feat: wire schema routes to Express app"
```

---

## Phase 3: Ingestion Pipeline

**Execution:** `superpowers:executing-plans` (core pipeline, needs human review)

### Task 3.1: Ingestion Service (Hash + Dedup + Queue)

**Files:**
- Create: `src/services/ingestion.ts`
- Test: `tests/unit/ingestion.test.ts`

**Step 1: Write failing tests**

Test cases:
1. Computes SHA-256 content hash correctly
2. Creates document + queue job for new content (returns `is_duplicate: false`)
3. Returns existing document for duplicate content hash (returns `is_duplicate: true`)
4. Calculates word count
5. Returns 202-style response for new, 200-style for duplicate

**Step 2: Run to verify fail**

Run: `npm test -- tests/unit/ingestion.test.ts`
Expected: FAIL

**Step 3: Implement ingestion service**

Key: Use `INSERT ... ON CONFLICT (content_hash) DO NOTHING RETURNING *` for atomic dedup. If no row returned, SELECT existing.

```typescript
// Core logic:
// 1. SHA-256 hash the text
// 2. INSERT document (ON CONFLICT DO NOTHING)
// 3. If inserted: INSERT queue job, return {doc, is_duplicate: false}
// 4. If not inserted: SELECT existing, return {doc, is_duplicate: true}
```

**Step 4: Run tests**

Run: `npm test -- tests/unit/ingestion.test.ts`
Expected: All passing

**Step 5: Commit**

```bash
git add src/services/ingestion.ts tests/unit/ingestion.test.ts
git commit -m "feat: add ingestion service with content-hash deduplication"
```

---

### Task 3.2: Document Routes

**Files:**
- Create: `src/routes/documents.ts`
- Test: `tests/unit/documents.test.ts`

**Step 1: Write failing tests**

Test cases:
1. `POST /api/documents` with `{text, source_filename}` — returns 202 for new doc
2. `POST /api/documents` with duplicate text — returns 200 with `is_duplicate: true`
3. `POST /api/documents` with empty text — returns 400
4. `GET /api/documents` — lists documents with pagination
5. `GET /api/documents/:id` — returns document with extraction results
6. `GET /api/documents` with `?status=pending` — filters by status
7. `POST /api/documents/:id/reprocess` — re-queues document

**Step 2-4: RED → GREEN cycle**

**Step 5: Wire routes to app**

Add `app.use('/api/documents', documentRouter)` to `src/index.ts`.

**Step 6: Commit**

```bash
git add src/routes/documents.ts tests/unit/documents.test.ts src/index.ts
git commit -m "feat: add document ingestion and query routes"
```

---

### Task 3.3: Document Profiling

**Files:**
- Create: `src/services/profiler.ts`
- Test: `tests/unit/profiler.test.ts`

**Step 1: Write failing tests**

Test cases:
1. Counts sections (splits on double newlines / horizontal rules)
2. Detects table presence (aligned columns, tab-separated data)
3. Counts words accurately
4. Returns complete profile object `{section_count, has_tables, word_count, language}`

**Step 2-4: RED → GREEN cycle**

**Step 5: Commit**

```bash
git add src/services/profiler.ts tests/unit/profiler.test.ts
git commit -m "feat: add document profiler for section and table detection"
```

---

### Task 3.4: Worker Skeleton (Job Claiming)

**Files:**
- Create: `src/services/worker.ts`
- Modify: `src/index.ts` (start worker alongside server)
- Test: `tests/unit/worker.test.ts`

**Step 1: Write failing tests**

Test cases:
1. Claims a pending job using FOR UPDATE SKIP LOCKED
2. Returns null when no jobs available
3. Marks job as processing with started_at timestamp
4. Increments attempts counter
5. Handles job failure (resets to pending if attempts < max, marks failed if exhausted)
6. `stop()` prevents claiming new jobs (graceful shutdown)

**Step 2-4: RED → GREEN cycle**

Worker should expose:
- `claimJob(): Promise<ExtractionQueueJob | null>`
- `completeJob(jobId: string): Promise<void>`
- `failJob(jobId: string, error: string): Promise<void>`
- `start(): void` (polling loop)
- `stop(): Promise<void>` (graceful shutdown — waits for current job to finish)

**Step 5: Wire worker into index.ts**

Start the worker polling loop from `src/index.ts` alongside the server:

```typescript
// src/index.ts — add after app.listen()
import { createWorker } from './services/worker';

const worker = createWorker(pool);
worker.start();

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down...');
  await worker.stop();
  await pool.end();
  process.exit(0);
});
```

This keeps `npm run dev` simple (one process for both server + worker). The worker
takes a pool instance as a dependency (not a module-level import) for testability.

**Step 6: Commit**

```bash
git add src/services/worker.ts src/index.ts tests/unit/worker.test.ts
git commit -m "feat: add worker with FOR UPDATE SKIP LOCKED job claiming"
```

---

## Phase 4: AI Pipeline

**Execution:** `superpowers:executing-plans` (core deliverable, careful review)

### Task 4.1: OpenAI Client Wrapper

**Files:**
- Create: `src/ai/client.ts`
- Test: `tests/unit/ai-client.test.ts`
- Create: `tests/helpers/mock-openai.ts`

**Step 1: Create mock-openai.ts helper**

```typescript
// tests/helpers/mock-openai.ts
// Provides deterministic mock responses for OpenAI calls.
// Export functions that return mock classification/extraction JSON.
```

**Step 2: Write failing test**

Test: client calls OpenAI with correct parameters, parses JSON response.
Mock the OpenAI SDK.

**Step 3-4: RED → GREEN cycle**

Client wraps OpenAI with:
- `response_format: { type: 'json_object' }`
- Error handling for rate limits, malformed JSON
- Token counting utility

**Step 5: Commit**

```bash
git add src/ai/client.ts tests/unit/ai-client.test.ts tests/helpers/mock-openai.ts
git commit -m "feat: add OpenAI client wrapper with JSON mode"
```

---

### Task 4.2: Classification Prompt Builder + Service

**Files:**
- Create: `src/ai/prompts/classify.ts`
- Create: `src/services/classifier.ts`
- Test: `tests/unit/classifier.test.ts`

**Step 1: Write failing tests**

Test cases:
1. Builds correct classification prompt from document types + examples + profile
2. Includes few-shot examples in prompt
3. Includes negative indicators
4. Parses classification response correctly
5. Returns "unknown" type when confidence < threshold
6. Handles missing document type examples gracefully

**Step 2-4: RED → GREEN cycle**

Prompt builder takes:
- All active document types with their classification_config
- Examples from document_type_examples
- Document profile (section_count, has_tables, word_count)

Returns structured prompt string (see plan.md "Classification prompt" section).

**Step 5: Commit**

```bash
git add src/ai/prompts/classify.ts src/services/classifier.ts tests/unit/classifier.test.ts
git commit -m "feat: add multi-signal classifier with few-shot prompt builder"
```

---

### Task 4.3: Extraction Prompt Builder + Service

**Files:**
- Create: `src/ai/prompts/extract.ts`
- Create: `src/services/extractor.ts`
- Test: `tests/unit/extractor.test.ts`

**Step 1: Write failing tests**

Test cases:
1. Builds extraction prompt from document type's extraction_schema
2. Includes all field definitions with types and descriptions
3. Handles nested array fields (line_items with sub-fields)
4. Parses extraction response with field values + confidences + provenance
5. Validates required fields are present in response
6. Marks fields as null when missing, notes in extraction_notes

**Step 2-4: RED → GREEN cycle**

**Step 5: Commit**

```bash
git add src/ai/prompts/extract.ts src/services/extractor.ts tests/unit/extractor.test.ts
git commit -m "feat: add schema-driven extractor with provenance tracking"
```

---

### Task 4.4: Structure-Aware Chunker

**Files:**
- Create: `src/services/chunker.ts`
- Test: `tests/unit/chunker.test.ts`
- Create: `tests/fixtures/sample-invoice.txt`
- Create: `tests/fixtures/sample-purchase-order.txt`
- Create: `tests/fixtures/sample-receipt.txt`
- Create: `tests/fixtures/messy-invoice.txt`

**Step 1: Write failing tests**

Test cases:
1. Short document (<3000 tokens) returns single chunk
2. Long document splits on section boundaries
3. Chunks have overlap (200 tokens) but don't overlap across sections
4. Preserves complete sections when possible
5. Merges extraction results: highest confidence wins for scalars, dedup for arrays
6. Estimates token count correctly (~text.length/4)

**Step 2-4: RED → GREEN cycle**

**Step 3 also: Create test fixtures**

Sample documents for invoice, PO, receipt, and a messy/incomplete invoice.

**Step 5: Commit**

```bash
git add src/services/chunker.ts tests/unit/chunker.test.ts tests/fixtures/
git commit -m "feat: add structure-aware document chunker with merge logic"
```

---

### Task 4.5: Wire Pipeline into Worker

**Files:**
- Modify: `src/services/worker.ts`
- Test: `tests/unit/worker-pipeline.test.ts`

**Step 1: Write failing integration-style test**

Test the full worker processing flow with mocked OpenAI:
1. Insert document + queue job
2. Worker claims job
3. Profiler runs → profile stored on document
4. Classifier runs (mocked) → document_type_id + confidence stored
5. Chunker evaluates size
6. Extractor runs (mocked) → extraction + extracted_fields stored
7. Document status updated to 'extracted'
8. Queue job marked 'completed'

**Step 2-4: RED → GREEN cycle**

**Step 5: Commit**

```bash
git add src/services/worker.ts tests/unit/worker-pipeline.test.ts
git commit -m "feat: integrate profiler, classifier, extractor into worker pipeline"
```

---

## Phase 5: Search & Query

**Execution:** `superpowers:executing-plans` (search is nuanced)

### Task 5.1: Embedding Service

**Files:**
- Create: `src/services/embedder.ts`
- Test: `tests/unit/embedder.test.ts`

**Step 1: Write failing tests**

Test cases:
1. Generates embedding vector for text (mock OpenAI embeddings)
2. Returns 1536-dimension vector
3. Stores embedding on extraction record

**Step 2-4: RED → GREEN cycle**

**Step 5: Commit**

```bash
git add src/services/embedder.ts tests/unit/embedder.test.ts
git commit -m "feat: add embedding service for semantic search"
```

---

### Task 5.2: Hybrid Search Route

**Files:**
- Create: `src/routes/extractions.ts` (search endpoints)
- Test: `tests/unit/search.test.ts`

**Step 1: Write failing tests**

Test cases:
1. `GET /api/search?q=INV-001` — keyword search via tsvector, returns matching documents
2. `GET /api/search?q=large invoices from tech vendors&mode=semantic` — vector search
3. `GET /api/search?q=acme invoice` — hybrid mode (default), merges BM25 + vector results
4. Results include document + extraction data
5. Pagination with limit/offset

**Step 2-4: RED → GREEN cycle**

Hybrid search:
1. Run BM25 query: `ts_rank(search_vector, to_tsquery($1))` on documents
2. Run vector query: embed query string, cosine similarity on extractions.embedding
3. Merge: configurable weighting (default 0.5 keyword + 0.5 semantic)
4. Deduplicate by document_id

**Step 5: Commit**

```bash
git add src/routes/extractions.ts tests/unit/search.test.ts
git commit -m "feat: add hybrid search route (BM25 + vector + structured)"
```

---

### Task 5.3: Structured Query Route

**Files:**
- Modify: `src/routes/extractions.ts`
- Test: `tests/unit/structured-query.test.ts`

**Step 1: Write failing tests**

Test cases:
1. `GET /api/extractions?type=invoice&field=vendor_name&value=Acme` — exact field match
2. `GET /api/extractions?type=invoice&field=total_amount&gt=10000` — numeric comparison
3. `GET /api/extractions/:id` — single extraction with provenance
4. Returns empty results for no matches (not 404)

**Step 2-4: RED → GREEN cycle**

Queries `extracted_fields` table with joins to `extractions` and `documents`.

**Step 5: Commit**

```bash
git add src/routes/extractions.ts tests/unit/structured-query.test.ts
git commit -m "feat: add structured extraction query route"
```

---

### Task 5.4: Queue Visibility Routes

**Files:**
- Create: `src/routes/queue.ts`
- Test: `tests/unit/queue.test.ts`

**Step 1: Write failing tests**

Test cases:
1. `GET /api/queue` — returns status counts (pending, processing, completed, failed) + recent jobs
2. `POST /api/queue/retry-failed` — resets failed jobs to pending

**Step 2-4: RED → GREEN cycle**

**Step 5: Wire to app and commit**

```bash
git add src/routes/queue.ts tests/unit/queue.test.ts src/index.ts
git commit -m "feat: add queue visibility and retry routes"
```

---

### Task 5.5: Wire Embedding into Worker + Search Routes to App

**Files:**
- Modify: `src/services/worker.ts` (add embedding step after extraction)
- Modify: `src/index.ts` (register extraction/search routes)

**Step 1: Update worker to generate embeddings after extraction**

After extraction completes, call embedder to generate vector and store on extraction.

**Step 2: Register routes**

```typescript
app.use('/api/search', searchRouter);
app.use('/api/extractions', extractionRouter);
app.use('/api/queue', queueRouter);
```

**Step 3: Run all tests**

Run: `npm test`
Expected: All tests passing

**Step 4: Commit**

```bash
git add src/services/worker.ts src/index.ts
git commit -m "feat: wire embeddings into pipeline and register all routes"
```

---

## Phase 6: Polish

**Execution:** `superpowers:subagent-driven-development` (independent deliverables)

### Task 6.1: Integration Test (Full Pipeline)

**Files:**
- Create: `tests/integration/pipeline.test.ts`
- Create: `tests/helpers/test-db.ts`

**Step 1: Write integration test**

Full pipeline test:
1. Seed a document type with examples
2. Submit a document via `POST /api/documents` → 202
3. Run worker processing (with mocked OpenAI)
4. Verify document status is 'extracted'
5. Verify extraction has fields, confidences, provenance
6. Search by keyword → finds document
7. Search by structured query → finds extraction
8. Resubmit same document → 200 with is_duplicate=true

**Step 2: Run test**

Run: `npm test -- tests/integration/pipeline.test.ts`
Expected: All assertions passing

**Step 3: Commit**

```bash
git add tests/integration/ tests/helpers/test-db.ts
git commit -m "test: add full pipeline integration test"
```

---

### Task 6.2: Frontend (Bare-Bones React)

**Files:**
- Create: `client/index.html`
- Create: `client/src/App.tsx`
- Create: `client/src/components/SchemaBuilder.tsx`
- Create: `client/src/components/DocumentUploader.tsx`
- Create: `client/src/components/ExtractionViewer.tsx`
- Create: `client/package.json`
- Create: `client/vite.config.ts`
- Create: `client/tsconfig.json`

**Step 1: Initialize Vite React project**

Minimal React app with 3 panels:
1. **SchemaBuilder** — Create/view document types, add examples
2. **DocumentUploader** — Submit text, see processing status
3. **ExtractionViewer** — View extractions with provenance, search

No tests required (noted in README as deliberate skip).

**Step 2: Verify it runs**

Run: `cd client && npm install && npm run dev`
Expected: Opens on port 5173, connects to API on port 3000

**Step 3: Commit**

```bash
git add client/
git commit -m "feat: add bare-bones React frontend"
```

---

### Task 6.3: README

**Files:**
- Create: `README.md`

**Step 1: Write README**

Sections:
- Overview (what this is, what it does)
- Quick Start (docker compose up, npm install, migrate, seed, dev)
- Architecture (diagram or description of pipeline)
- API Reference (key endpoints with example curl commands)
- Design Decisions (link to decision-log.md, highlight top 3)
- Testing (how to run, what's tested, what's deliberately skipped)
- Production Considerations (what would change at scale)

**Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add README with architecture overview and quick start"
```

---

### Task 6.4: Final Verification

**Step 1: Run all tests**

Run: `npm test`
Expected: All tests passing

**Step 2: Build check**

Run: `npm run build`
Expected: Clean compilation

**Step 3: Full demo flow**

```bash
docker compose up -d
npm run migrate
npm run seed
npm run dev
# In another terminal:
curl -X POST http://localhost:3000/api/documents \
  -H 'Content-Type: application/json' \
  -d '{"text": "INVOICE #INV-2024-001\nFrom: Acme Corp..."}'
# Wait 3 seconds for worker
curl http://localhost:3000/api/documents | jq
curl "http://localhost:3000/api/search?q=acme" | jq
curl "http://localhost:3000/api/extractions?type=invoice&field=vendor_name&value=Acme" | jq
```

**Step 4: Decision log cleanup**

Review `decision-log.md` — ensure all decisions made during implementation are captured.

**Step 5: Final commit**

```bash
git add -A
git commit -m "chore: final verification and cleanup"
```

---

## Summary

| Phase | Tasks | Est. Commits | Execution |
|-------|-------|-------------|-----------|
| 1: Infrastructure | 8 | 8 | subagent-driven-development |
| 2: Schema Registry | 4 | 4 | subagent-driven-development |
| 3: Ingestion Pipeline | 4 | 4 | executing-plans |
| 4: AI Pipeline | 5 | 5 | executing-plans |
| 5: Search & Query | 5 | 5 | executing-plans |
| 6: Polish | 4 | 4 | subagent-driven-development |
| **Total** | **30** | **30** | |

Each task follows strict RED → GREEN → REFACTOR → COMMIT.

---

## Amendments from Review (2026-02-16)

Changes applied to this plan after review analysis:

1. **B1 Fixed:** `setupFilesAfterSetup` → `setupFilesAfterEnv` (Task 1.2)
2. **B2 Fixed:** IVFFlat → HNSW index in plan.md schema
3. **B3 Fixed:** Task 1.6 now creates `app.ts` (testable) + `index.ts` (server startup). Tests import from `app.ts` to avoid eager config/pool loading. Health route accepts pool via `app.locals` instead of module import.
4. **S1 Fixed:** Added Task 1.8 (Test Infrastructure) with `test-db.ts` helper and Jest setup file, before Phase 2 needs them.
5. **S2 Fixed:** Task 3.4 now wires worker into `index.ts` with graceful SIGINT shutdown.
6. **A3 Applied:** Removed `@/` path alias from Jest config (relative imports for this project size).
7. **M1 Applied:** Removed deprecated `version: '3.8'` from docker-compose.yml.
8. **M4 Applied:** Dropped `uuid`/`@types/uuid` dependency; using `crypto.randomUUID()` (built into Node.js 18+).

### Unclassified Document Behavior (to decide during implementation)

When classification confidence < threshold, the worker should:
- Set `document_type_id = NULL`, `classification_confidence` to the actual value, `classification_reasoning` to LLM reasoning
- Set `status = 'classified'` (classification completed, just didn't match)
- **Skip extraction** (no type = no schema to extract against)
- Log in `extraction_notes` on the queue job: "Classification below threshold, extraction skipped"
- Mark queue job as `completed` (not `failed` — it processed successfully, just found no match)

This lets users query `GET /api/documents?status=classified&type=null` to find unclassified docs for human review. Decision log entry D014 to be added during implementation.

### Embedding Content (to specify in Task 5.1)

The embedding should combine original document text with extracted field values for best semantic search quality. Specifically:
- Take first ~500 tokens of original text (for document-level similarity)
- Append key extracted field values as "field: value" pairs
- Embed the concatenation with text-embedding-3-small
