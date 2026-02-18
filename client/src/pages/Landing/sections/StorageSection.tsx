import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const tables = [
  { name: 'document_types', description: 'Schema registry', cols: 'name, version, classification_config (JSONB), extraction_schema (JSONB)' },
  { name: 'document_type_examples', description: 'Few-shot examples', cols: 'content, label (positive/negative), notes' },
  { name: 'documents', description: 'Ingested documents', cols: 'original_text, content_hash (UNIQUE), status, search_vector (tsvector, GIN-indexed)' },
  { name: 'extraction_queue', description: 'Job queue', cols: 'status, priority, attempts, max_attempts — claimed via FOR UPDATE SKIP LOCKED' },
  { name: 'extractions', description: 'Extraction results', cols: 'extracted_data (JSONB), confidence, field_provenance (JSONB), embedding (vector(1536), HNSW-indexed)' },
  { name: 'extracted_fields', description: 'Denormalized for queries', cols: 'field_name, field_value, field_type, confidence — composite index on (field_name, field_value)' },
];

const relationships = [
  'document_types → document_type_examples (1:many)',
  'document_types → documents (1:many via classification)',
  'documents → extraction_queue (1:1)',
  'documents → extractions (1:many, versioned)',
  'extractions → extracted_fields (1:many, denormalized)',
];

const decisions = [
  {
    title: 'Dual storage pattern',
    ref: 'D007',
    description:
      'Extracted data stored as JSONB on the extractions table (source of truth for complete retrieval) and as individual rows in extracted_fields (optimized for structured queries like "vendor_name = Acme"). Different query patterns get different storage shapes.',
  },
  {
    title: 'pgvector in Postgres',
    ref: 'D003, D014',
    description:
      'Vector embeddings stored alongside relational data in a single Postgres instance. HNSW index for approximate nearest neighbor search. One database, one connection pool, one backup strategy. At scale, this would move to a dedicated vector DB.',
  },
  {
    title: 'Hybrid search indexes',
    ref: 'D004',
    description:
      'Full-text search via tsvector with a GIN index (BM25-style keyword matching) plus HNSW vector index for semantic search. Both live in Postgres — no Elasticsearch, no external search service. Covers exact-match queries (invoice numbers) and semantic queries (large invoices from tech vendors).',
  },
];

export default function StorageSection() {
  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Storage Design</h2>
      <p className="mt-2 text-muted-foreground">
        Everything lives in one Postgres instance — documents, extractions, vectors, and full-text indexes.
        No external services beyond the database.
      </p>

      {/* Schema overview */}
      <Card className="mt-8">
        <CardContent className="pt-6">
          <h3 className="font-semibold">Schema Overview</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            6 tables across 4 migrations. Key indexes: GIN on tsvector, HNSW on embeddings, composite on (field_name, field_value).
          </p>

          <div className="mt-4 space-y-2">
            {tables.map((t) => (
              <div key={t.name} className="flex items-start gap-3 rounded-md border px-3 py-2">
                <code className="shrink-0 text-xs font-mono font-medium">{t.name}</code>
                <div className="flex-1 min-w-0">
                  <span className="text-xs font-medium text-muted-foreground">{t.description}</span>
                  <p className="text-xs text-muted-foreground/70 truncate" title={t.cols}>{t.cols}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium text-muted-foreground">Relationships</p>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {relationships.map((r) => (
                <span key={r} className="text-xs text-muted-foreground/70">{r}</span>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Key storage decisions */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {decisions.map((d) => (
          <Card key={d.title}>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">{d.title}</h3>
                <Badge variant="secondary" className="text-[10px]">{d.ref}</Badge>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{d.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
