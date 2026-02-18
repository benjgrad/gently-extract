import { Card, CardContent } from '@/components/ui/card';

const criteria = [
  {
    label: 'System Structure',
    quote: 'How you structure systems',
    response:
      'Four-stage async pipeline (Ingest, Classify, Extract, Search), each independently testable. Worker claims jobs via FOR UPDATE SKIP LOCKED — scales to N processes with no code changes. Clean separation between API layer, processing pipeline, and storage.',
  },
  {
    label: 'Tradeoff Justification',
    quote: 'How you make and justify tradeoffs',
    response:
      '33 documented decisions, each with alternatives considered, reasoning, and explicit tradeoffs. Examples: pgvector over Pinecone (one service vs. two), denormalized extracted_fields alongside JSONB (query speed vs. storage duplication), polling worker over event-driven (simplicity vs. latency).',
  },
  {
    label: 'Ambiguity Handling',
    quote: 'How you handle ambiguity',
    response:
      'The prompt is deliberately open-ended. Interpretation: focus on the extraction pipeline, not document format parsing. Text-only ingestion keeps scope on the core challenge. User-definable schemas rather than hardcoded types. Benchmarking against public datasets to prove correctness rather than just claiming it.',
  },
  {
    label: 'Correctness & Failure Modes',
    quote: 'How you think about correctness, failure modes, and scale',
    response:
      '870 documents benchmarked across 4 public datasets with field-level precision, recall, and F1. Idempotent ingestion via SHA-256 content hashing. Retry with backoff (3 attempts). Confidence scoring routes uncertain classifications to human review. Known limitations documented honestly.',
  },
  {
    label: 'Production Evolution',
    quote: 'How you design something that could realistically evolve into a production system',
    response:
      'Single-process worker becomes N workers (no code changes). Polling becomes event-driven (pg_notify). Local file storage becomes S3. pgvector scales to a dedicated vector DB. Schema versioning supports re-extraction when schemas evolve. Every production gap is noted in the Limitations section.',
  },
];

export default function BriefSection() {
  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Addressing the Brief</h2>
      <p className="mt-2 text-muted-foreground">
        The assignment outlines five things to evaluate. Here's how this submission addresses each one.
      </p>

      <div className="mt-8 space-y-3">
        {criteria.map((c) => (
          <Card key={c.label}>
            <CardContent className="pt-6">
              <div className="flex items-baseline gap-3">
                <h3 className="font-semibold">{c.label}</h3>
                <span className="text-xs italic text-muted-foreground">
                  &ldquo;{c.quote}&rdquo;
                </span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{c.response}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
