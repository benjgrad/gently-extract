# Gently Document Extraction Service

Schema-driven document extraction service that ingests unstructured documents, classifies them against user-defined schemas, extracts structured data, and makes it queryable through keyword, semantic, and structured search.

**Live demo:** [gently.gradyserver.com](https://gently.gradyserver.com) | **Source:** [github.com/benjgrad/gently-extract](https://github.com/benjgrad/gently-extract)

## Quick Start

```bash
# Prerequisites: Docker
cp .env.example .env  # Add your OPENAI_API_KEY
docker compose up --build
```

Backend on http://localhost:3002, frontend on http://localhost:5180.

### Development (without Docker)

```bash
# Prerequisites: Docker (for Postgres), Node.js 18+

# 1. Start Postgres (with pgvector)
docker compose up postgres -d

# 2. Install dependencies
npm install
cd client && npm install && cd ..

# 3. Set environment variables
cp .env.example .env  # Add your OPENAI_API_KEY

# 4. Run migrations and seed data
npm run migrate
npm run seed

# 5. Start backend + worker
npm run dev

# 6. Start frontend (separate terminal)
cd client && npm run dev
```

Backend runs on http://localhost:3002, frontend on http://localhost:5180.

## Architecture

```mermaid
flowchart TD
    A["Document (text)"] -->|"POST /api/documents"| B[Ingestion]
    B -->|"SHA-256 hash, dedup, queue"| C[Extraction Queue]
    C -->|"Worker polls — FOR UPDATE SKIP LOCKED"| D[Worker Pipeline]

    D --> D1["1. Profile (sections, tables, words)"]
    D1 --> D2["2. Classify (few-shot LLM, multi-signal)"]
    D2 -->|"confidence >= 0.7"| D3["3. Chunk (section-aware splitting)"]
    D2 -->|"confidence < 0.7"| X["Mark classified — type unknown"]
    D3 --> D4["4. Extract (schema-driven LLM + provenance)"]
    D4 --> D5["5. Embed (text-embedding-3-small)"]
    D5 --> E[Queryable Data]

    E --> E1["Keyword Search (BM25 via tsvector)"]
    E --> E2["Semantic Search (pgvector cosine)"]
    E --> E3["Structured Query (field-level)"]
```

### Processing Pipeline

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant DB
    participant Queue
    participant Worker
    participant OpenAI

    Client->>API: POST /api/documents {text}
    API->>DB: INSERT document (SHA-256 hash)
    DB-->>API: New row or conflict (dedup)
    API->>Queue: INSERT extraction_queue job
    API-->>Client: 202 Accepted (or 200 Duplicate)

    loop Worker polling (every 2s)
        Worker->>DB: SELECT ... FOR UPDATE SKIP LOCKED
    end

    Worker->>DB: Fetch document text
    Note over Worker: Profile: count sections, detect tables
    Worker->>DB: UPDATE section_count, has_tables

    Worker->>DB: Fetch active document types + examples
    Worker->>OpenAI: Classify (gpt-4o-mini, JSON mode)
    OpenAI-->>Worker: {type, confidence, reasoning}
    Worker->>DB: UPDATE classification result

    alt confidence < 0.7
        Worker->>DB: SET status = 'classified' (unknown)
    else confidence >= 0.7
        Worker->>Worker: Chunk document (section-aware)
        Worker->>OpenAI: Extract per chunk (schema-driven)
        OpenAI-->>Worker: {fields, confidences, provenance}
        Worker->>DB: INSERT extractions + extracted_fields
        Worker->>OpenAI: Generate embedding
        OpenAI-->>Worker: 1536-dim vector
        Worker->>DB: UPDATE extraction with embedding
        Worker->>DB: SET status = 'extracted'
    end

    Worker->>Queue: Mark job completed
```

### Database Schema

```mermaid
erDiagram
    document_types {
        uuid id PK
        text name UK
        text description
        int version
        bool is_active
        jsonb classification_config
        jsonb extraction_schema
    }

    document_type_examples {
        uuid id PK
        uuid document_type_id FK
        text content
        text label "positive | negative"
        text notes
    }

    documents {
        uuid id PK
        text original_text
        text content_hash UK
        text source_filename
        uuid document_type_id FK
        real classification_confidence
        text review_instructions
        text status "pending | processing | classified | extracted | failed"
        int word_count
        tsvector search_vector "GIN index"
    }

    extraction_queue {
        uuid id PK
        uuid document_id FK "unique"
        text status "pending | processing | completed | failed"
        int priority
        int attempts
        int max_attempts
    }

    extractions {
        uuid id PK
        uuid document_id FK
        uuid document_type_id FK
        int schema_version
        jsonb extracted_data
        real confidence
        jsonb field_confidences
        jsonb field_provenance
        vector embedding "HNSW index (1536 dims)"
    }

    extracted_fields {
        uuid id PK
        uuid extraction_id FK
        uuid document_id FK
        text field_name
        text field_value
        text field_type
        real confidence
        text source_snippet
    }

    document_types ||--o{ document_type_examples : "has examples"
    document_types ||--o{ documents : "classifies"
    document_types ||--o{ extractions : "defines schema"
    documents ||--o| extraction_queue : "queued for"
    documents ||--o{ extractions : "produces"
    extractions ||--o{ extracted_fields : "contains"
    documents ||--o{ extracted_fields : "indexed by"
```

**Key components:**

- **Express REST API** serves document, schema, search, and queue endpoints
- **Polling worker** claims jobs atomically with `FOR UPDATE SKIP LOCKED`
- **Postgres 16** with pgvector (HNSW indexing) and tsvector (BM25 search)
- **OpenAI** gpt-4o-mini for classification/extraction, text-embedding-3-small for vectors
- **React + Vite** frontend (bare-bones, not evaluated on design)

## Manual Testing Walkthrough

All commands assume the server is running (`npm run dev`) with seeded data (`npm run seed`). The seed creates three document types — **Invoice**, **Purchase Order**, **Receipt** — each with two few-shot classification examples.

### A. Setup Verification

```bash
# Health check
curl http://localhost:3002/api/health

# List seeded document types
curl http://localhost:3002/api/schemas | jq

# Pick an ID from the list, then view it with examples:
curl http://localhost:3002/api/schemas/<SCHEMA_ID> | jq
curl http://localhost:3002/api/schemas/<SCHEMA_ID>/examples | jq
```

### B. Document Ingestion

```bash
# Submit an invoice — expect 202 with {id, status: "pending", is_duplicate: false}
curl -s -X POST http://localhost:3002/api/documents \
  -H 'Content-Type: application/json' \
  -d '{
    "text": "INVOICE #INV-2024-099\nDate: March 1, 2024\n\nFrom: CloudNet Services\n\nBill To: Acme Corp\n\nItem          Qty  Price    Amount\n----------------------------------\nWeb hosting     1  $299.00  $299.00\nSSL cert        2   $49.00   $98.00\n\nTotal Due: $397.00\nPayment Terms: Net 30",
    "source_filename": "cloudnet-invoice.txt"
  }' | jq
# Save the returned id: export DOC_ID=<id from response>

# Submit the same document again — expect 200 with is_duplicate: true
curl -s -X POST http://localhost:3002/api/documents \
  -H 'Content-Type: application/json' \
  -d '{
    "text": "INVOICE #INV-2024-099\nDate: March 1, 2024\n\nFrom: CloudNet Services\n\nBill To: Acme Corp\n\nItem          Qty  Price    Amount\n----------------------------------\nWeb hosting     1  $299.00  $299.00\nSSL cert        2   $49.00   $98.00\n\nTotal Due: $397.00\nPayment Terms: Net 30",
    "source_filename": "cloudnet-invoice.txt"
  }' | jq

# Submit with missing text — expect 400
curl -s -X POST http://localhost:3002/api/documents \
  -H 'Content-Type: application/json' \
  -d '{}' | jq

# Submit with empty text — expect 400
curl -s -X POST http://localhost:3002/api/documents \
  -H 'Content-Type: application/json' \
  -d '{"text": "   "}' | jq

# List all documents
curl -s 'http://localhost:3002/api/documents' | jq

# List with pagination
curl -s 'http://localhost:3002/api/documents?limit=2&offset=0' | jq

# Filter by status
curl -s 'http://localhost:3002/api/documents?status=pending' | jq
curl -s 'http://localhost:3002/api/documents?status=extracted' | jq
```

### C. Pipeline Processing

The worker polls every 2 seconds. After submitting a document, wait a few seconds for processing.

```bash
# Check document status (should transition: pending → extracted)
curl -s http://localhost:3002/api/documents/$DOC_ID | jq '.status, .classification_confidence, .document_type_id'

# View full extraction results with provenance
curl -s http://localhost:3002/api/documents/$DOC_ID | jq '.extractions'

# View a specific extraction
curl -s http://localhost:3002/api/documents/$DOC_ID | jq '.extractions[0].id'
# Then:
curl -s http://localhost:3002/api/extractions/<EXTRACTION_ID> | jq
```

### D. Search

```bash
# Keyword search (BM25) — searches document text via tsvector
curl -s 'http://localhost:3002/api/search?q=invoice' | jq

# Keyword search — multiple terms (AND'd together)
curl -s 'http://localhost:3002/api/search?q=CloudNet+hosting' | jq

# Semantic search — requires OPENAI_API_KEY (generates query embedding)
curl -s 'http://localhost:3002/api/search?q=cloud+service+bills&mode=semantic' | jq

# Missing query parameter — expect 400
curl -s 'http://localhost:3002/api/search' | jq

# Structured query — find extracted fields by type and field name
curl -s 'http://localhost:3002/api/extractions?type=invoice&field=total_amount' | jq

# Structured query with numeric comparison
curl -s 'http://localhost:3002/api/extractions?type=invoice&field=total_amount&gt=100' | jq
curl -s 'http://localhost:3002/api/extractions?type=invoice&field=total_amount&lt=500' | jq

# Structured query — search by value substring
curl -s 'http://localhost:3002/api/extractions?type=invoice&field=vendor_name&value=CloudNet' | jq

# Missing required params — expect 400
curl -s 'http://localhost:3002/api/extractions?type=invoice' | jq
```

### E. Queue Management & Review

```bash
# View queue status (counts by status + recent jobs)
curl -s http://localhost:3002/api/queue | jq

# Reprocess a document (re-queues it)
curl -s -X POST http://localhost:3002/api/documents/$DOC_ID/reprocess | jq

# Reprocess with review instructions (guidance for the LLM)
curl -s -X POST http://localhost:3002/api/documents/$DOC_ID/reprocess \
  -H 'Content-Type: application/json' \
  -d '{"instructions": "This is an invoice. Focus on the line items table."}' | jq

# Check queue — should show new pending job
curl -s http://localhost:3002/api/queue | jq '.counts'

# List uncertain documents (classified but not extracted)
curl -s 'http://localhost:3002/api/documents?status=classified' | jq

# Retry all failed jobs (resets failed → pending)
curl -s -X POST http://localhost:3002/api/queue/retry-failed | jq
```

### F. Schema Management

```bash
# Create a new document type
curl -s -X POST http://localhost:3002/api/schemas \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Contract",
    "description": "A legal agreement between two or more parties",
    "classification_config": {
      "keywords": ["agreement", "contract", "parties", "terms and conditions", "effective date"],
      "structural_patterns": ["has signature blocks", "contains numbered clauses"],
      "negative_indicators": ["invoice", "receipt", "purchase order"],
      "expected_sections": ["parties", "terms", "signatures"]
    },
    "extraction_schema": {
      "fields": [
        {"name": "contract_title", "type": "string", "required": true, "description": "Title of the contract"},
        {"name": "parties", "type": "array", "required": true, "description": "Parties to the contract"},
        {"name": "effective_date", "type": "date", "required": true, "description": "When the contract takes effect"},
        {"name": "termination_date", "type": "date", "required": false, "description": "When the contract ends"}
      ]
    }
  }' | jq
# Save the returned id: export CONTRACT_ID=<id>

# Add a classification example
curl -s -X POST http://localhost:3002/api/schemas/$CONTRACT_ID/examples \
  -H 'Content-Type: application/json' \
  -d '{
    "content": "SERVICE AGREEMENT\n\nThis Agreement is entered into as of January 1, 2024, by and between...",
    "label": "positive",
    "notes": "Standard service agreement"
  }' | jq

# Add a negative example
curl -s -X POST http://localhost:3002/api/schemas/$CONTRACT_ID/examples \
  -H 'Content-Type: application/json' \
  -d '{
    "content": "INVOICE #001\nBill To: Some Company\nTotal: $500",
    "label": "negative",
    "notes": "This is an invoice, not a contract"
  }' | jq

# List examples for this type
curl -s http://localhost:3002/api/schemas/$CONTRACT_ID/examples | jq

# Update schema — changing extraction_schema triggers version bump (1 → 2)
curl -s -X PUT http://localhost:3002/api/schemas/$CONTRACT_ID \
  -H 'Content-Type: application/json' \
  -d '{
    "extraction_schema": {
      "fields": [
        {"name": "contract_title", "type": "string", "required": true, "description": "Title of the contract"},
        {"name": "parties", "type": "array", "required": true, "description": "Parties to the contract"},
        {"name": "effective_date", "type": "date", "required": true, "description": "When the contract takes effect"},
        {"name": "termination_date", "type": "date", "required": false, "description": "When the contract ends"},
        {"name": "governing_law", "type": "string", "required": false, "description": "Jurisdiction governing this contract"}
      ]
    }
  }' | jq '.version'
# Should return 2

# Soft-delete (sets is_active=false, won't appear in GET /api/schemas)
curl -s -X DELETE http://localhost:3002/api/schemas/$CONTRACT_ID -w "\nHTTP %{http_code}\n"
# Should return 204

# Verify it's gone from the active list
curl -s http://localhost:3002/api/schemas | jq '.[].name'

# Missing required fields — expect 400
curl -s -X POST http://localhost:3002/api/schemas \
  -H 'Content-Type: application/json' \
  -d '{"name": "Incomplete"}' | jq
```

### G. Edge Cases

```bash
# Nonexistent document — expect 404
curl -s http://localhost:3002/api/documents/00000000-0000-0000-0000-000000000000 | jq

# Nonexistent extraction — expect 404
curl -s http://localhost:3002/api/extractions/00000000-0000-0000-0000-000000000000 | jq

# Nonexistent schema — expect 404
curl -s http://localhost:3002/api/schemas/00000000-0000-0000-0000-000000000000 | jq

# Reprocess nonexistent document — expect 404
curl -s -X POST http://localhost:3002/api/documents/00000000-0000-0000-0000-000000000000/reprocess | jq

# Delete already-deleted schema — expect 404
curl -s -X DELETE http://localhost:3002/api/schemas/00000000-0000-0000-0000-000000000000 -w "\nHTTP %{http_code}\n"

# Submit a document that won't match any type (low confidence → "unknown")
curl -s -X POST http://localhost:3002/api/documents \
  -H 'Content-Type: application/json' \
  -d '{
    "text": "Meeting notes from the Q4 planning session. We discussed roadmap priorities and agreed to revisit the budget in January. Action items: Sarah to draft proposal, Mike to review vendor list.",
    "source_filename": "meeting-notes.txt"
  }' | jq
# After worker processes: status will be "classified" with document_type_id: null

# Submit a very short document (still valid — gets profiled and classified)
curl -s -X POST http://localhost:3002/api/documents \
  -H 'Content-Type: application/json' \
  -d '{"text": "Hello world"}' | jq

# Add example with missing content — expect 400
curl -s -X POST http://localhost:3002/api/schemas/<SCHEMA_ID>/examples \
  -H 'Content-Type: application/json' \
  -d '{"label": "positive"}' | jq
```

## API Reference

### Document Types (Schemas)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/schemas` | Create a document type |
| `GET` | `/api/schemas` | List active document types |
| `GET` | `/api/schemas/:id` | Get a single document type |
| `PUT` | `/api/schemas/:id` | Update (version bumps on schema change) |
| `DELETE` | `/api/schemas/:id` | Soft delete (sets `is_active=false`) |
| `POST` | `/api/schemas/:id/examples` | Add a classification example |
| `GET` | `/api/schemas/:id/examples` | List examples for a type |

### Documents

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/documents` | Submit document for extraction (202 new, 200 duplicate) |
| `GET` | `/api/documents` | List with `?status=`, `?limit=`, `?offset=` |
| `GET` | `/api/documents/:id` | Get document with extraction results |
| `POST` | `/api/documents/:id/reprocess` | Re-queue with optional `{instructions}` for LLM guidance |

### Search

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/search?q=...` | Keyword search (BM25, default) |
| `GET` | `/api/search?q=...&mode=semantic` | Semantic search (cosine similarity) |

### Structured Query

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/extractions?type=...&field=...` | Field-level query (required: `type`, `field`) |
| `GET` | `/api/extractions?type=...&field=...&gt=N` | Numeric greater-than filter |
| `GET` | `/api/extractions?type=...&field=...&lt=N` | Numeric less-than filter |
| `GET` | `/api/extractions?type=...&field=...&value=X` | Substring match on field value |
| `GET` | `/api/extractions/:id` | Get single extraction with provenance |

### Queue

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/queue` | Status counts + recent jobs |
| `POST` | `/api/queue/retry-failed` | Reset all failed jobs to pending |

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

**135 tests** across 19 test suites covering:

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
