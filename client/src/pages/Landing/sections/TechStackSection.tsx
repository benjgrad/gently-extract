import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const stack = [
  {
    name: 'Node.js + TypeScript',
    category: 'Runtime',
    reason: 'Stack alignment with Gently. Type safety for schema definitions and API contracts.',
  },
  {
    name: 'Express',
    category: 'Framework',
    reason: 'Matches Gently\'s stack. No framework magic — transparent routing and middleware.',
  },
  {
    name: 'PostgreSQL 16',
    category: 'Database',
    reason: 'pgvector for embeddings + tsvector for full-text search. One database for everything.',
  },
  {
    name: 'OpenAI (gpt-4o-mini)',
    category: 'AI',
    reason: 'Classification and extraction. Cost-effective at ~$0.15/1M input tokens. Fast enough for async processing.',
  },
  {
    name: 'text-embedding-3-small',
    category: 'Embeddings',
    reason: '1536-dim embeddings for semantic search. Good accuracy-to-cost ratio for document similarity.',
  },
  {
    name: 'React + Vite',
    category: 'Frontend',
    reason: 'Fast dev feedback loop. shadcn/ui for polished components. Recharts for benchmark visualization.',
  },
  {
    name: 'Jest',
    category: 'Testing',
    reason: 'Unit tests with mocked OpenAI responses. Integration tests against real Postgres. TDD workflow throughout.',
  },
  {
    name: 'Docker Compose',
    category: 'Infrastructure',
    reason: 'Single command to start Postgres with pgvector. Self-contained development environment.',
  },
];

export default function TechStackSection() {
  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Tech Stack</h2>
      <p className="mt-2 text-muted-foreground">
        Chosen to match Gently's stated preferences while keeping the take-home self-contained.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
        {stack.map((s) => (
          <Card key={s.name}>
            <CardContent className="flex items-start gap-3 pt-6">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-medium">{s.name}</h3>
                  <Badge variant="outline" className="text-[10px]">{s.category}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{s.reason}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
