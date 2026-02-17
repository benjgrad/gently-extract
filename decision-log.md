# Decision Log

Decisions made during planning and execution of the Gently take-home (Schema-Driven Document Extraction Service). Each entry captures what we decided, what we considered, and why.

---

## D001: Choose Option 1 (Document Extraction) over Option 2 (Workflow) or Option 3 (Open-ended LLM)

**Decision**: Option 1 -- Schema-Driven Document Extraction Service.

**Alternatives considered**:
- Option 2 (Workflow Automation): More greenfield, less overlap with existing experience. The LLM component is thinner (parsing NL to workflow definition). Would require more design elaboration from scratch. Still ERP-relevant but doesn't showcase as much backend depth.
- Option 3 (Build Something Cool): Too risky -- requires pre-approval from Gently, and "impress us" without guardrails is hard to scope for a take-home.
- Hybrid (Option 1 + light workflow triggers): Considered combining extracted documents as workflow triggers. Rejected as scope creep.

**Why Option 1**: Direct overlap with existing extraction pipeline experience (async queue, content hashing, LLM extraction, quality scoring). Directly relevant to Gently's ERP domain -- digitizing invoices, POs, receipts is foundational. The "schema-driven" requirement maps cleanly to a schema registry pattern. Rich LLM integration surface (classification + extraction + embeddings).

---

## D002: Express + Postgres (not Next.js + Supabase)

**Decision**: Standalone Express + TypeScript + Postgres backend.

**Alternatives considered**:
- Next.js + Supabase: Our comfort zone from writing-ui. Faster to build. But doesn't signal stack alignment with Gently.
- Fastify instead of Express: Slightly more modern, but Express is what they listed and is more universally familiar to reviewers.

**Why Express + Postgres**: Gently's stated stack is "TypeScript, Node.js, Express, Postgres, and Pinecone." Using their stack shows we can work in their environment. The take-home says "let us know what technologies you choose" -- matching theirs removes a variable from evaluation.

**Mitigation**: We know Next.js patterns well. Express is simpler (no framework magic), so the learning curve is minimal. The backend patterns (routes, middleware, services) are the same.

---

## D003: pgvector in Postgres instead of Pinecone

**Decision**: Use Postgres with the pgvector extension for vector search.

**Alternatives considered**:
- Pinecone: Gently uses it. Would signal stack alignment. But requires an external service, API key management, and adds deployment complexity for a take-home.
- No vector search at all: Simpler, but misses the "queryable knowledge" requirement.

**Why pgvector**: One service instead of two. Simpler to set up (`docker-compose` with `pgvector/pgvector:pg16` image), review, and run. For the scale of a take-home, pgvector is more than sufficient. Shows engineering judgment ("I don't need a separate service for this").

**Mitigation**: Note in README: "At production scale with millions of documents and high-throughput search, you'd evaluate Pinecone or a dedicated vector DB. pgvector keeps the take-home self-contained."

---

## D004: Hybrid search (BM25 + vector) not vector-only

**Decision**: Use Postgres `tsvector` (BM25-style keyword search) alongside pgvector (semantic search).

**Alternatives considered**:
- Vector search only: Simpler. But fails on exact-match queries (invoice numbers, vendor names, PO IDs) which are the most common ERP queries.
- OpenSearch/Elasticsearch for BM25: Better highlighting and more sophisticated text search. But adds another service.
- Postgres tsvector only, no vector: Misses semantic queries ("find invoices from tech companies").

**Why hybrid in Postgres**: Both BM25 and vector live in one database. Zero additional infrastructure. Covers both query patterns: accountant searches by invoice number (keyword), executive asks "large invoices from tech vendors" (semantic). ChatGPT's plan correctly identified this as important.

**Tradeoff**: Postgres tsvector is less sophisticated than Elasticsearch (no built-in highlighting, simpler ranking). Acceptable for a take-home. Note in README as a production upgrade path.

---

## D005: Rich classification_config + few-shot examples (not just classification_hints)

**Decision**: Replace the original `classification_hints` (plain text array) with a structured `classification_config` JSONB column plus a separate `document_type_examples` table for few-shot classification.

**Alternatives considered**:
- `classification_hints` as a text array: Original plan. Too thin for reliable classification. Just natural language hints give the LLM very little to work with.
- Embedding-based classification (embed examples, cosine similarity): More automated, but adds complexity and doesn't leverage the LLM's reasoning ability.
- Hard-coded classification rules: Defeats the "schema-driven" requirement.

**Why this approach**: Multiple classification signals (keywords, structural patterns, negative indicators, few-shot examples) give the LLM much more to work with. The `document_type_examples` table enables few-shot learning -- the strongest practical approach for LLM classification. Negative indicators help distinguish similar types (invoice vs. credit memo, PO vs. quote).

**Tradeoff**: More schema complexity, more seed data to write. Worth it because classification is the gateway to extraction -- if classification fails, nothing downstream works.

---

## D006: Provenance tracking on extracted fields

**Decision**: Ask the LLM to return `field_provenance` (which section/paragraph each field was found in) and store it alongside extractions.

**Alternatives considered**:
- No provenance: Simpler extraction prompt, simpler storage. But loses auditability.
- Full bounding-box provenance (page, bbox coordinates): ChatGPT's approach. Only meaningful for PDFs/images with layout parsing. Overkill for text-only documents in a take-home.
- Character-offset provenance: Precise but brittle (LLM would need to count characters exactly).

**Why section + text_snippet**: Lightweight provenance that works for text documents. The LLM reports which section and includes a short text snippet showing where it found the data. Enables "click to see source" in the UI. Stores as JSONB so the schema is flexible.

**Tradeoff**: LLM provenance reporting is approximate, not byte-exact. Acceptable for demonstrating the pattern. Production system with PDF support would use bounding boxes from the PDF parser.

---

## D007: Denormalized `extracted_fields` table alongside `extractions.extracted_data` JSONB

**Decision**: Store extracted data twice -- once as JSONB on `extractions`, once as rows in `extracted_fields`.

**Alternatives considered**:
- JSONB only: Simpler schema. But structured queries require JSONB operators (`->>'field_name'`, `@>`) which are less ergonomic and harder to index efficiently for arbitrary field names.
- Relational only (one row per field): Loses the "complete extraction" as a single document. Harder to return the full extraction in one query.
- EAV (entity-attribute-value) pattern: Essentially what `extracted_fields` is. We chose to have BOTH because they serve different query patterns.

**Why both**: `extractions.extracted_data` is the source of truth -- the complete structured output. `extracted_fields` is a read-optimized index for queries like "find all invoices where vendor_name = 'Acme'". This is a deliberate denormalization. Different query patterns get different storage shapes.

**Tradeoff**: Data stored twice. Writes are slightly slower (insert into both tables). But reads -- which dominate in a query-heavy system -- are much faster and simpler. In the walkthrough, explain this as "read-optimized storage."

---

## D008: Async-first processing with polling worker (not event-driven)

**Decision**: Documents are processed asynchronously. Worker polls the queue on an interval. Return 202 Accepted on submission.

**Alternatives considered**:
- Synchronous processing: Simpler client experience (submit, get result). But blocks the request for 10-30s during LLM calls. Doesn't hold up in production.
- Event-driven (pg_notify, Redis pub/sub, SQS): More responsive (instant wake-up on new job). But adds infrastructure complexity.
- BullMQ/Redis queue: Production-grade job queue. But requires Redis, which is another service.

**Why polling**: Simplest thing that works. The `FOR UPDATE SKIP LOCKED` pattern is production-proven and scales to N workers. Polling interval of 2s means jobs start within 2s of submission. For a take-home, this is more than responsive enough.

**Mitigation**: Note in README: "Production would use pg_notify for instant wake-up, or BullMQ if Redis is already in the stack. The FOR UPDATE SKIP LOCKED pattern transfers directly to any of these."

---

## D009: Text-only ingestion (no PDF/OCR)

**Decision**: Accept raw text via POST body only. No file upload, no PDF parsing, no OCR.

**Alternatives considered**:
- PDF support via pdf-parse: Moderate effort. Would make the demo more realistic.
- OCR via Tesseract: Significant effort, another dependency, and the focus should be on the extraction pipeline, not document format handling.
- Multipart file upload: Adds complexity to the API and testing.

**Why text-only**: The take-home's core challenge is the schema-driven extraction pipeline, not document format parsing. Text input lets us focus on what matters: classification, extraction, querying. The pipeline architecture has a clear pre-processing hook where format handling would plug in.

**Mitigation**: Explain in README where format handling fits in the architecture. The `documents` table has `source_filename` and could easily add `mime_type`. The worker's `processJob` function has a natural extension point before classification.

---

## D010: Schema versioning via integer + re-processing endpoint

**Decision**: `document_types.version` increments when `extraction_schema` changes. Extractions record which `schema_version` they used. Explicit `/reprocess` endpoint to re-extract with new schema.

**Alternatives considered**:
- No versioning: Simpler. But can't tell which extractions are stale after a schema update.
- Automatic re-processing on schema change: More magical, but expensive (could trigger mass re-extraction) and harder to control.
- Full version history table: More robust (could diff versions). Overkill for take-home.

**Why this approach**: Simple integer version is easy to implement and understand. The `/reprocess` endpoint gives explicit control. You can query "extractions using schema v1 vs v2" to track migration progress.

---

## D011: Seed data with 3 ERP document types (not starting empty)

**Decision**: Pre-seed Invoice, Purchase Order, and Receipt types with full classification_config, extraction_schema, and 2 example documents each.

**Why**: The system needs types to classify against -- an empty schema registry is useless for a demo. Pre-seeded types make `docker-compose up && npm run seed && npm run dev` immediately functional. The reviewer can submit a sample invoice and see it classified and extracted without any setup.

**Tradeoff**: Seed data is specific to ERP. If the reviewer wants to test with non-ERP documents, they'd need to create a new type first. But that's also a valid demo ("look, I can add a new type at runtime").

---

## D012: Lightweight document profiling (not full Document Model)

**Decision**: Before classification, analyze raw text for section count, table presence, and language. Store on the `documents` row. Do NOT build a full canonical Document Model (pages, blocks, bounding boxes, reading order).

**Alternatives considered**:
- Full Document Model (ChatGPT's approach): Pages -> Blocks -> Tables with bounding boxes. Powerful intermediate representation. But only meaningful with PDF/image inputs and layout parsing. Would take days to build properly.
- No profiling at all: Simpler. But the classifier gets less context.

**Why lightweight**: Section count and table detection can be done with simple text analysis (split on double newlines, detect aligned columns). Enriches the classification prompt ("this document has 4 sections and contains tables") without requiring layout parsing. Shows the pattern without over-engineering.

**Mitigation**: Note in README that a production system would build a full document model for PDF/image inputs, and that the profiling step is the natural extension point.

---

## D013: Copy skills into project instead of referencing ~/clawd/

**Decision**: Copy essential skill files into `.claude/skills/` within the project.

**Alternatives considered**:
- Reference `~/clawd/skills/` path: Simpler, no duplication. But requires the clawd directory to exist on any machine that uses this project.

**Why copy**: Makes the project self-contained. Skills travel with the repo. Any Claude session in this project has access to the full development workflow without external dependencies.

**Tradeoff**: Duplicated skill files. Skills won't auto-update if the source evolves. Acceptable for a take-home with a fixed timeline.

---

## D014: HNSW over IVFFlat for pgvector index

**Decision**: Use HNSW index for the `extractions.embedding` vector column.

**Alternatives considered**:
- IVFFlat with `lists = 100`: Original plan. Requires data to compute centroids — creating on an empty table (during migration) produces a useless index. Would need post-data index creation.

**Why HNSW**: Works on empty tables (no training step). Better query performance for the dataset sizes in a take-home. Current pgvector recommendation for most workloads. Simpler to maintain.

**Tradeoff**: HNSW uses more memory than IVFFlat and has slower inserts. Negligible at take-home scale.

---

## D015: Separate app.ts from index.ts for testability

**Decision**: Express app setup lives in `src/app.ts` (exported for tests). Server startup + config/pool loading lives in `src/index.ts` (never imported by tests).

**Alternatives considered**:
- Single `index.ts` with `require.main` guard: Original plan. Tests still trigger config loading at import time, failing without env vars.
- Mock env vars in Jest setup: Quick fix but masks a real coupling problem.
- Dependency injection via factory function: More flexible but over-engineered for this project.

**Why separate files**: Clean separation of concerns. Tests never touch config or database pool. Route handlers receive dependencies via `app.locals` rather than module-level imports. Standard Express pattern.

**Tradeoff**: Two files instead of one. Route handlers access pool via `req.app.locals.pool` which is slightly less ergonomic than direct import.

---

## D016: Drop @/ path aliases, use relative imports

**Decision**: Use relative imports (`../../services/ingestion`) throughout the project. No `@/` path aliases.

**Alternatives considered**:
- `@/` alias with `tsconfig-paths` + Jest `moduleNameMapper`: Nicer import paths. But requires aligning TypeScript paths config, Jest module mapper, AND a runtime resolver (`tsconfig-paths`). Three configurations to keep in sync.

**Why relative**: Zero configuration. Works identically in TypeScript, Jest, and ts-node. For a project with ~20 source files, the relative paths are manageable. Eliminates a class of "module not found" bugs.

**Tradeoff**: Deeper relative paths like `../../../db/pool` are less readable. Acceptable at this project's scale.

---

## D017: crypto.randomUUID() over uuid package

**Decision**: Use Node.js built-in `crypto.randomUUID()` for request IDs instead of the `uuid` npm package.

**Alternatives considered**:
- `uuid` package: Well-known, widely used. But adds a dependency for a single call site.

**Why built-in**: Node.js 18+ includes `crypto.randomUUID()`. One fewer dependency. Postgres handles all database UUIDs via `gen_random_uuid()`, so the only application-level UUID need is request IDs.

**Tradeoff**: None meaningful. `crypto.randomUUID()` produces the same UUIDv4 output.

---

## D018: Merge route-wiring commits into feature commits

**Decision**: Wire routes to `app.ts` in the same commit that creates them, rather than separate "wire routes" commits.

**Alternatives considered**:
- Separate wiring commits (Task 2.4, Task 5.5 in original plan): More atomic. But a 1-line `app.use()` change doesn't justify its own commit — it's not independently meaningful.

**Why merge**: A route that exists but isn't registered is useless. The "add schema routes" commit should produce a working feature, not a dead module. Keeps the commit history meaningful for the reviewer who reads it linearly.

**Tradeoff**: Slightly larger commits. Acceptable — the reviewer sees "feat: add schema CRUD" and expects it to be fully wired.

---

## D019: Test database via separate Postgres database (not transactions)

**Decision**: Tests run against a separate `gently_extract_test` database, with TRUNCATE between tests.

**Alternatives considered**:
- Wrap each test in a transaction and ROLLBACK: Faster, no real writes. But can't test transaction-dependent features (like ON CONFLICT dedup) and doesn't match production behavior.
- Shared dev database with test prefix tables: Fragile, pollutes dev data.

**Why separate database**: Clean isolation. Tests can exercise real INSERT/UPDATE/DELETE including constraint behavior. TRUNCATE CASCADE is fast enough for a test suite this size.

**Tradeoff**: Requires creating the test database and running migrations against it. One-time setup cost.

---

## D020: Review instructions stored on document row (not separate table)

**Decision**: Add a nullable `review_instructions TEXT` column to the `documents` table. When a user reprocesses a document with guidance, the instructions are stored here and passed into classification/extraction prompts.

**Alternatives considered**:
- Separate `review_events` table with history: Full audit trail of every review action. But adds schema complexity for a feature that's primarily about improving the next extraction attempt, not tracking history.
- Store instructions on `extraction_queue`: Closer to the job, but instructions are really about the document, not the queue entry. Also, queue entries get deleted on reprocess.
- Instructions as a parameter only (not persisted): Simpler, but if the worker crashes mid-processing, the instructions are lost.

**Why document column**: Instructions travel with the document through the pipeline. The worker reads them alongside `original_text`. After successful extraction, they're cleared (consumed). Simple, discoverable, no joins needed.

**Tradeoff**: No review history. If the same document is reviewed multiple times, only the latest instructions survive. Acceptable — the extraction result itself records what happened.

---

## D021: File upload with image OCR via OpenAI Vision

**Decision**: Add `POST /api/documents/upload` endpoint accepting multipart file uploads. Supports .txt, .pdf, .docx (text extraction) and .png, .jpg, .jpeg (OCR via GPT-4o-mini vision). Extract text server-side, then feed into existing ingestion pipeline.

**Alternatives considered**:
- Modify existing POST /api/documents to handle both JSON and multipart: More complex handler, harder to test. Separate endpoint is cleaner.
- Client-side text extraction (PDF.js in browser): Shifts complexity to frontend, inconsistent results across browsers, can't handle .docx or images.
- Tesseract.js for OCR: Free but slower, less accurate, 15MB trained data download. OpenAI Vision already in the stack and more accurate.

**Why separate endpoint**: Clean separation — JSON endpoint unchanged (backward compatible), upload endpoint handles multipart + text extraction. Same `ingest()` pipeline downstream.

**Tradeoff**: Two ingestion endpoints to maintain. Image OCR adds ~$0.01/image API cost. Acceptable given they share the same `ingest()` service — only the input parsing differs.

---

## D022: Dotted notation for array field queryability in extracted_fields

**Decision**: Flatten array items into individual `extracted_fields` rows using `{field}.{index}.{subfield}` dotted notation (e.g., `line_items.0.description`). The flattener is recursive to handle arbitrary nesting depth. Queries without numeric indices (e.g., `line_items.description`) auto-expand to `LIKE 'line_items.%.description'` for cross-item search.

**Alternatives considered**:
- Separate `extracted_array_items` table with JSONB `item_data` column: Cleaner relational model with natural item-level correlation. But deep nesting requires JSONB operators (which D007 avoided) or a self-referencing tree with recursive CTEs.
- JSONB operators on `extractions.extracted_data` (`@>`, `->>` paths): Would work but defeats the purpose of the EAV `extracted_fields` table, which exists to avoid JSONB querying for structured lookups.
- Keep parent array blob row alongside sub-field rows: Data duplication with no query benefit — the blob is unusable for structured queries.

**Why dotted notation**: Reuses existing table, index, and query route with minimal changes. Handles arbitrary nesting depth naturally (path accumulates recursively). No migration needed. Standard JSON-path-style convention. The `(field_name, field_value)` index supports prefix-based LIKE queries efficiently.

**Tradeoff**: Correlating fields within the same array item (e.g., "items where description=Chair AND quantity>5") requires a self-join or post-query filtering. Acceptable — the current structured query API supports single-field filters only. Item correlation could be added later via a dedicated endpoint if needed.