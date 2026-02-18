import { Card, CardContent } from '@/components/ui/card';

const limitations = [
  {
    title: 'Single-process worker',
    description: 'One polling worker handles all jobs. Production would use multiple workers or event-driven processing (pg_notify, BullMQ).',
  },
  {
    title: 'No authentication',
    description: 'Skipped per assignment instructions. All endpoints are public.',
  },
  {
    title: 'Polling latency',
    description: 'Worker polls every 2 seconds. Jobs may wait up to 2s before processing starts. Event-driven would be instant.',
  },
  {
    title: 'VRDU ground truth gap',
    description: 'The VRDU dataset mapper produced empty expected values, yielding a misleading perfect score. Excluded from reported results.',
  },
  {
    title: 'Benchmark scoring anomalies',
    description: 'Some per-field scores exceed 1.0 due to a counting bug where totalMatched exceeds totalPredicted. Macro averages remain valid.',
  },
  {
    title: 'Date format ambiguity',
    description: 'Ambiguous dates like 01/02/2024 default to US convention (MM/DD). This causes mismatches with international date formats.',
  },
  {
    title: 'No PDF layout parsing',
    description: 'Text is extracted from files but layout (tables, columns, reading order) is not preserved. Production would use a document model.',
  },
];

export default function LimitationsSection() {
  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Known Limitations</h2>
      <p className="mt-2 text-muted-foreground">
        What was deliberately scoped out, and what would change in production.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
        {limitations.map((l) => (
          <Card key={l.title}>
            <CardContent className="pt-6">
              <h3 className="text-sm font-medium">{l.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{l.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
