import { Card, CardContent } from '@/components/ui/card';

const methods = [
  {
    type: 'String',
    description: 'Case-insensitive, whitespace-normalized comparison',
    rules: ['Exact match after normalization', 'Substring containment (either direction)', 'Levenshtein distance ≤ 3'],
    example: '"ACME Corp." ≈ "acme corp"',
  },
  {
    type: 'Number',
    description: 'Numeric comparison with tolerance',
    rules: ['Parse after stripping currency symbols and commas', 'Match if |expected - actual| ≤ 0.01'],
    example: '"$1,234.56" ≈ 1234.56',
  },
  {
    type: 'Date',
    description: 'Normalized to ISO 8601 before comparison',
    rules: ['Supports ISO (YYYY-MM-DD), named months, and slash formats', 'Ambiguous dates (DD/MM vs MM/DD) default to US convention'],
    example: '"January 15, 2024" ≈ "2024-01-15"',
  },
  {
    type: 'Array',
    description: 'Greedy best-match pairing of expected vs actual items',
    rules: ['Each expected item matched to best unmatched actual item', 'Item similarity ≥ 0.5 threshold for a match', 'Score = matched / max(expected, actual)'],
    example: '3 of 5 items matched → 60%',
  },
];

export default function ScoringSection() {
  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Scoring Methodology</h2>
      <p className="mt-2 text-muted-foreground">
        How extracted fields are compared against ground truth. Matching is intentionally
        fuzzy to handle formatting differences between LLM output and dataset labels.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
        {methods.map((m) => (
          <Card key={m.type}>
            <CardContent className="pt-6">
              <h3 className="font-semibold">{m.type} Fields</h3>
              <p className="mt-1 text-sm text-muted-foreground">{m.description}</p>
              <ul className="mt-3 space-y-1">
                {m.rules.map((r) => (
                  <li key={r} className="flex gap-2 text-sm text-muted-foreground">
                    <span className="shrink-0 text-muted-foreground/50">&#8226;</span>
                    {r}
                  </li>
                ))}
              </ul>
              <p className="mt-3 font-mono text-xs text-muted-foreground/70">{m.example}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardContent className="pt-6">
          <h3 className="font-semibold">Metrics</h3>
          <div className="mt-3 grid grid-cols-1 gap-4 text-sm md:grid-cols-3">
            <div>
              <p className="font-medium">Precision</p>
              <p className="mt-0.5 text-muted-foreground">
                Of fields the system predicted, how many were correct. Penalizes hallucination.
              </p>
            </div>
            <div>
              <p className="font-medium">Recall</p>
              <p className="mt-0.5 text-muted-foreground">
                Of fields that should have been extracted, how many were found. Penalizes omission.
              </p>
            </div>
            <div>
              <p className="font-medium">F1 Score</p>
              <p className="mt-0.5 text-muted-foreground">
                Harmonic mean of precision and recall. The primary metric. Macro-averaged per document, then per dataset.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
