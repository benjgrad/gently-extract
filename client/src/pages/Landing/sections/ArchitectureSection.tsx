import { Card, CardContent } from '@/components/ui/card';

const stages = [
  {
    title: 'Ingest',
    description: 'Documents submitted via text or file upload. Content hashed for deduplication. Queued for async processing.',
    details: ['SHA-256 dedup', 'PDF/DOCX/image OCR', '202 Accepted'],
  },
  {
    title: 'Classify',
    description: 'Multi-signal classification against user-defined schemas using few-shot prompting.',
    details: ['Keywords + patterns', 'Few-shot examples', 'Confidence scoring'],
  },
  {
    title: 'Extract',
    description: 'Schema-driven structured extraction with per-field confidence and provenance tracking.',
    details: ['Field provenance', 'Chunked extraction', 'Schema versioning'],
  },
  {
    title: 'Search',
    description: 'Hybrid query system combining keyword search (BM25) and semantic search (pgvector).',
    details: ['BM25 via tsvector', 'Cosine similarity', 'Structured queries'],
  },
];

export default function ArchitectureSection() {
  return (
    <section id="architecture" className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Architecture</h2>
      <p className="mt-2 text-muted-foreground">
        Documents flow through a four-stage async pipeline, each stage independently testable.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-4">
        {stages.map((stage, i) => (
          <div key={stage.title} className="flex items-stretch gap-0">
            <Card className="flex-1">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  <h3 className="font-semibold">{stage.title}</h3>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  {stage.description}
                </p>
                <ul className="mt-3 space-y-1">
                  {stage.details.map((d) => (
                    <li key={d} className="text-xs text-muted-foreground">
                      <span className="mr-1.5 text-muted-foreground/50">&#8226;</span>
                      {d}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            {i < stages.length - 1 && (
              <div className="hidden items-center px-1 text-muted-foreground/40 md:flex">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}
          </div>
        ))}
      </div>

      <Card className="mt-8">
        <CardContent className="pt-6">
          <h3 className="font-semibold">Processing Details</h3>
          <div className="mt-4 grid grid-cols-1 gap-6 text-sm md:grid-cols-3">
            <div>
              <p className="font-medium">Async Queue</p>
              <p className="mt-1 text-muted-foreground">
                Worker claims jobs via <code className="rounded bg-muted px-1 py-0.5 text-xs font-mono">FOR UPDATE SKIP LOCKED</code> —
                production-proven pattern that scales to N workers with no code changes.
              </p>
            </div>
            <div>
              <p className="font-medium">Chunked Extraction</p>
              <p className="mt-1 text-muted-foreground">
                Documents over 10,000 tokens are split into structure-aware chunks with overlap.
                Each chunk is extracted independently, results merged.
              </p>
            </div>
            <div>
              <p className="font-medium">Embeddings</p>
              <p className="mt-1 text-muted-foreground">
                Extractions are embedded with <code className="rounded bg-muted px-1 py-0.5 text-xs font-mono">text-embedding-3-small</code> and
                stored in pgvector for semantic search via cosine similarity.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
