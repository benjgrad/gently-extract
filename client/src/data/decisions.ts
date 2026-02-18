export interface Decision {
  id: string;
  title: string;
  decision: string;
  alternatives: string[];
  reasoning: string;
  tradeoff: string;
  category: 'infrastructure' | 'pipeline' | 'search' | 'benchmarking';
}

export const DECISIONS: Decision[] = [
  {
    id: 'D002',
    title: 'Express + Postgres over Next.js + Supabase',
    decision: 'Standalone Express + TypeScript + Postgres backend.',
    alternatives: [
      'Next.js + Supabase: Faster to build, but doesn\'t signal stack alignment with Gently.',
      'Fastify: Slightly more modern, but Express is universally familiar to reviewers.',
    ],
    reasoning: 'Gently\'s stated stack is TypeScript, Node.js, Express, Postgres, and Pinecone. Using their stack shows we can work in their environment and removes a variable from evaluation.',
    tradeoff: 'More manual setup than framework-based approaches. No built-in auth, validation, or ORM.',
    category: 'infrastructure',
  },
  {
    id: 'D003',
    title: 'pgvector instead of Pinecone',
    decision: 'Use Postgres with pgvector extension for vector search.',
    alternatives: [
      'Pinecone: Gently uses it, but requires an external service and API key management.',
      'No vector search: Simpler, but misses the queryable knowledge requirement.',
    ],
    reasoning: 'One service instead of two. Simpler docker-compose setup, easier to review and run. For take-home scale, pgvector is more than sufficient.',
    tradeoff: 'At production scale with millions of documents, a dedicated vector DB would perform better.',
    category: 'infrastructure',
  },
  {
    id: 'D004',
    title: 'Hybrid search: BM25 + vector',
    decision: 'Use both Postgres tsvector (BM25 keyword search) and pgvector (semantic search).',
    alternatives: [
      'Vector search only: Fails on exact-match queries like invoice numbers and vendor names.',
      'Elasticsearch for BM25: Better highlighting but adds another service.',
      'tsvector only: Misses semantic queries like "large invoices from tech vendors".',
    ],
    reasoning: 'Covers both query patterns: accountant searches by invoice number (keyword), executive asks about tech vendor invoices (semantic). Both live in one database with zero additional infrastructure.',
    tradeoff: 'Postgres tsvector is less sophisticated than Elasticsearch. No built-in highlighting, simpler ranking.',
    category: 'search',
  },
  {
    id: 'D005',
    title: 'Rich classification config + few-shot examples',
    decision: 'Structured classification_config (keywords, patterns, negative indicators) plus a separate document_type_examples table for few-shot learning.',
    alternatives: [
      'Plain text classification_hints: Too thin for reliable classification.',
      'Embedding-based classification: More automated but doesn\'t leverage LLM reasoning.',
    ],
    reasoning: 'Multiple signals give the LLM much more to work with. Few-shot examples are the strongest practical approach for LLM classification. Negative indicators help distinguish similar types (invoice vs. credit memo).',
    tradeoff: 'More schema complexity and seed data to write. Worth it because classification is the gateway to extraction.',
    category: 'pipeline',
  },
  {
    id: 'D007',
    title: 'Denormalized extracted_fields table',
    decision: 'Store extracted data twice: as JSONB on extractions (source of truth) and as rows in extracted_fields (query-optimized).',
    alternatives: [
      'JSONB only: Structured queries require JSONB operators, hard to index for arbitrary fields.',
      'Relational only: Loses the complete extraction as a single document.',
    ],
    reasoning: 'Different query patterns get different storage shapes. JSONB for complete extraction retrieval, EAV rows for "find all invoices where vendor_name = Acme" queries.',
    tradeoff: 'Data stored twice. Writes slightly slower. But reads (which dominate) are much faster.',
    category: 'search',
  },
  {
    id: 'D008',
    title: 'Async polling worker, not event-driven',
    decision: 'Documents processed asynchronously via polling worker using FOR UPDATE SKIP LOCKED.',
    alternatives: [
      'Synchronous processing: Blocks requests for 10-30s during LLM calls.',
      'Event-driven (pg_notify, Redis pub/sub): More responsive but adds infrastructure complexity.',
      'BullMQ/Redis queue: Production-grade but requires Redis.',
    ],
    reasoning: 'Simplest thing that works. FOR UPDATE SKIP LOCKED is production-proven and scales to N workers. 2s polling interval is responsive enough for a take-home.',
    tradeoff: 'Polling interval means ~2s latency vs event-driven instant wake-up.',
    category: 'pipeline',
  },
  {
    id: 'D006',
    title: 'Lightweight provenance tracking',
    decision: 'LLM returns field_provenance (section name + text snippet) stored alongside extractions.',
    alternatives: [
      'No provenance: Simpler but loses auditability.',
      'Full bounding-box provenance: Only meaningful for PDF/image inputs.',
      'Character-offset provenance: Precise but brittle with LLM output.',
    ],
    reasoning: 'Lightweight provenance that works for text documents. Enables "click to see source" in the UI. Stores as JSONB for schema flexibility.',
    tradeoff: 'LLM provenance is approximate, not byte-exact. Production PDF system would need layout parsing.',
    category: 'pipeline',
  },
  {
    id: 'D014',
    title: 'HNSW over IVFFlat for vector index',
    decision: 'Use HNSW index for pgvector embeddings.',
    alternatives: [
      'IVFFlat: Requires data to compute centroids — useless on empty tables during migration.',
    ],
    reasoning: 'Works on empty tables (no training step). Better query performance for take-home dataset sizes. Current pgvector recommendation for most workloads.',
    tradeoff: 'More memory than IVFFlat, slower inserts. Negligible at this scale.',
    category: 'infrastructure',
  },
  {
    id: 'D026',
    title: 'Scale benchmark to 1,000 documents',
    decision: 'Expanded from 30 documents across 3 datasets to 1,000 documents across 6 datasets.',
    alternatives: [
      'Stay at 30 documents: Statistically unreliable — F1 swings wildly.',
      '2,000+ documents: Diminishing returns, API cost scales linearly.',
    ],
    reasoning: 'Large enough for statistically meaningful per-field F1 scores (150-200 docs per type). Total API cost ~$2-5 with gpt-4o-mini.',
    tradeoff: 'Download time increases (FATURA ZIP is ~690MB). Benchmark run takes ~25 minutes.',
    category: 'benchmarking',
  },
  {
    id: 'D027',
    title: 'No synthetic data for coverage gaps',
    decision: 'Accept the gap — no benchmarking for Letters or Purchase Orders. VRDU excluded due to ground truth mapper issues.',
    alternatives: [
      'Generate synthetic documents with GPT-4: Circular benchmarking — measures model consistency, not accuracy.',
      'Manually create labeled samples: Labor-intensive, wouldn\'t represent real-world diversity.',
    ],
    reasoning: 'Benchmarks are only meaningful when ground truth is independent of the extraction system. Documenting gaps honestly is better than presenting misleading metrics.',
    tradeoff: 'Coverage is 4 of 6 requested types. Letters and Purchase Orders remain untested.',
    category: 'benchmarking',
  },
  {
    id: 'D024',
    title: 'Real API for benchmarks, mocks for tests',
    decision: 'Benchmark harness calls real OpenAI API. Integration tests use mocks.',
    alternatives: [
      'All mocked: A mocked benchmark is a tautology — measures nothing about extraction quality.',
      'All real API: Expensive, slow, flaky. Tests would break without API keys.',
    ],
    reasoning: 'Benchmarks exist to measure real extraction accuracy. Integration tests exist to verify pipeline mechanics. npm test stays fast and free; benchmarks are meaningful.',
    tradeoff: 'Benchmarks cost ~$2-5 per run. Non-deterministic results between runs.',
    category: 'benchmarking',
  },
  {
    id: 'D009',
    title: 'Text-only ingestion (scoping decision)',
    decision: 'Accept raw text and simple file uploads. No PDF layout parsing, no OCR pipeline.',
    alternatives: [
      'Full PDF parsing with layout preservation: Adds significant complexity (pdfjs, Tesseract) for a feature orthogonal to the core challenge.',
      'OCR pipeline: Requires Tesseract or cloud OCR service. Scope creep.',
    ],
    reasoning: 'The core challenge is schema-driven classification and extraction — not document format parsing. Text-in lets us focus entirely on the pipeline. File upload with basic text extraction was added later for demo convenience.',
    tradeoff: 'Can\'t handle scanned PDFs or complex layouts. Acceptable because the assignment doesn\'t require it, and the architecture has a clear pre-processing hook.',
    category: 'pipeline',
  },
  {
    id: 'D010',
    title: 'Schema versioning + reprocess endpoint',
    decision: 'Integer version on document_types, bumped on extraction_schema changes. Explicit /reprocess endpoint to re-queue documents.',
    alternatives: [
      'No versioning: Existing extractions become stale when schemas change, with no way to tell.',
      'Automatic re-extraction on schema change: Could trigger expensive bulk reprocessing unexpectedly.',
    ],
    reasoning: 'Version tracking lets the system know which extractions are current. Explicit reprocessing gives operators control over when to re-extract. Production systems need both signals.',
    tradeoff: 'Re-extraction is manual. Production would likely add automatic re-extraction with rate limiting.',
    category: 'pipeline',
  },
  {
    id: 'D022',
    title: 'Dotted notation for array field queries',
    decision: 'Flatten array items into extracted_fields rows using field.index.subfield notation (e.g., line_items.0.description).',
    alternatives: [
      'JSONB path queries on extractions table: Complex query syntax, hard to index.',
      'Separate array_items table: More normalized but adds join complexity.',
    ],
    reasoning: 'Reuses existing extracted_fields table and indexes. Wildcard queries (line_items.*.description) supported via LIKE pattern. Standard JSON-path convention familiar to developers.',
    tradeoff: 'Correlating fields within the same array item requires self-join or post-query filtering.',
    category: 'search',
  },
];

export const CATEGORY_LABELS: Record<Decision['category'], string> = {
  infrastructure: 'Infrastructure',
  pipeline: 'Pipeline',
  search: 'Search & Query',
  benchmarking: 'Benchmarking',
};
