# Gently Document Extraction Service

Schema-driven document extraction service that ingests unstructured documents, classifies them against user-defined schemas, extracts structured data, and makes it queryable through keyword, semantic, and structured search.

## Quick Start

```bash
# Prerequisites: Docker, Node.js 18+

# 1. Start Postgres (with pgvector)
docker compose up -d

# 2. Install dependencies
npm install
cd client && npm install && cd ..

# 3. Run migrations and seed data
npm run migrate
npm run seed

# 4. Set environment variables
cp .env.example .env  # Then add your OPENAI_API_KEY

# 5. Start backend + worker
npm run dev

# 6. Start frontend (separate terminal)
cd client && npm run dev
```

Backend runs on http://localhost:3000, frontend on http://localhost:5173.

## Architecture

```
Document -> POST /api/documents -> Ingestion (hash, dedup, queue)
                                      |
                                      v
                            Extraction Queue (polling)
                                      |
                                      v
                               Worker Pipeline:
                            1. Profile (sections, tables, words)
                            2. Classify (few-shot LLM, multi-signal)
                            3. Chunk (section-aware splitting)
                            4. Extract (schema-driven LLM + provenance)
                            5. Embed (text-embedding-3-small)
                                      |
                                      v
                            Three Query Paths:
                            - Keyword (BM25 via tsvector)
                            - Semantic (pgvector cosine)
                            - Structured (field-level)
```

**Key components:**

- **Express REST API** serves document, schema, search, and queue endpoints
- **Polling worker** claims jobs atomically with `FOR UPDATE SKIP LOCKED`
- **Postgres 16** with pgvector (HNSW indexing) and tsvector (BM25 search)
- **OpenAI** gpt-4o-mini for classification/extraction, text-embedding-3-small for vectors
- **React + Vite** frontend (bare-bones, not evaluated on design)

## API Reference

### Document Types (Schemas)

```bash
# Create a document type with classification + extraction config
curl -X POST http://localhost:3000/api/schemas \
  -H 'Content-Type: application/json' \
  -d '{"name": "Invoice", "description": "A bill from vendor", ...}'

# List all types
curl http://localhost:3000/api/schemas

# Add classification examples
curl -X POST http://localhost:3000/api/schemas/:id/examples \
  -H 'Content-Type: application/json' \
  -d '{"content": "INVOICE #001...", "label": "positive"}'
```

### Documents

```bash
# Submit a document for extraction
curl -X POST http://localhost:3000/api/documents \
  -H 'Content-Type: application/json' \
  -d '{"text": "INVOICE #INV-2024-001\n...", "source_filename": "invoice.txt"}'
# Returns 202 (new) or 200 (duplicate)

# List documents with optional status filter
curl 'http://localhost:3000/api/documents?status=extracted&limit=10'

# Get document with extraction results
curl http://localhost:3000/api/documents/:id

# Reprocess a document
curl -X POST http://localhost:3000/api/documents/:id/reprocess
```

### Search

```bash
# Keyword search (BM25)
curl 'http://localhost:3000/api/search?q=INV-2024-001'

# Semantic search
curl 'http://localhost:3000/api/search?q=large+invoices+from+tech+vendors&mode=semantic'

# Structured query
curl 'http://localhost:3000/api/extractions?type=invoice&field=total_amount&gt=10000'

# Get single extraction with provenance
curl http://localhost:3000/api/extractions/:id
```

### Queue

```bash
# Queue status
curl http://localhost:3000/api/queue

# Retry all failed jobs
curl -X POST http://localhost:3000/api/queue/retry-failed
```

## Design Decisions

All decisions are documented in `decision-log.md` with alternatives considered and tradeoffs noted. Key highlights:

1. **Dual storage strategy (D007)** — Structured data in JSONB + individual rows in `extracted_fields`. JSONB for fast reads, rows for field-level queries. Production insight: supports both "show me this extraction" and "find all invoices where total > $10k" without complex JSON querying.

2. **Few-shot classification (D005)** — LLM classification uses multi-signal prompts with keywords, structural patterns, negative indicators, and user-provided examples. Conservative threshold: confidence < 0.7 marks as "unknown" for human review rather than misclassifying.

3. **Content-hash dedup (D003)** — SHA-256 hash with `ON CONFLICT DO NOTHING` for atomic deduplication. No race conditions, no locking, works across concurrent requests.

4. **HNSW over IVFFlat (D014)** — HNSW vector index works on empty tables (no training step), which is critical since indexes are created during migration before any data exists.

5. **FOR UPDATE SKIP LOCKED (D006)** — Worker claims jobs atomically without contention. Supports retry with configurable max_attempts and graceful shutdown on SIGINT.

## Testing

```bash
# Run all tests (unit + integration)
npm test

# Run only unit tests
npx jest tests/unit/

# Run integration tests (requires running Postgres)
npx jest tests/integration/
```

**130 tests** across 19 test suites covering:

- Ingestion (hashing, dedup, queue creation)
- Document profiling (sections, tables, word count)
- Classification (prompt building, confidence thresholds, unknown handling)
- Extraction (schema-driven, field validation, provenance)
- Chunking (section splitting, overlap, merge logic)
- Worker (job claiming, retry, graceful shutdown, full pipeline)
- All API routes (schemas, documents, search, extractions, queue, health)
- Integration (full pipeline with real Postgres, mocked OpenAI)

**Deliberately skipped** (noted here per assignment guidelines):
- Frontend tests (not evaluated on design)
- OpenAI response parsing edge cases (mock-based testing sufficient for assessment scope)
- Worker polling timing tests (non-deterministic)

## Production Considerations

What would change at scale:

- **Worker scaling** — Move from in-process polling to a proper job queue (BullMQ, pg-boss) with separate worker processes and horizontal scaling
- **Rate limiting** — Add express-rate-limit for API endpoints, OpenAI token budget management
- **Caching** — Redis cache for document type lookups, classification results for similar documents
- **Monitoring** — Structured logging (pino), metrics (Prometheus), health check depth (DB connection pool stats)
- **Authentication** — JWT/API key auth (deliberately excluded per assignment)
- **Chunking** — Replace character-based token estimation with tiktoken for accurate counts
- **Streaming** — WebSocket or SSE for real-time processing status updates
- **Embedding optimization** — Batch embedding requests, cache vectors for common query terms
