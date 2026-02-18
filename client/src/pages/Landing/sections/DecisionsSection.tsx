import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DECISIONS, CATEGORY_LABELS, type Decision } from '@/data/decisions';
import { cn } from '@/lib/utils';

function DecisionCard({ decision }: { decision: Decision }) {
  const [open, setOpen] = useState(false);

  return (
    <Card
      className={cn('cursor-pointer transition-colors hover:bg-muted/50', open && 'bg-muted/30')}
      onClick={() => setOpen(!open)}
    >
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-muted-foreground">{decision.id}</span>
              <Badge variant="secondary" className="text-[10px]">
                {CATEGORY_LABELS[decision.category]}
              </Badge>
            </div>
            <h3 className="mt-1 font-medium">{decision.title}</h3>
          </div>
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className={cn('mt-1 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
          >
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        {open && (
          <div className="mt-4 space-y-3 text-sm">
            <div>
              <p className="font-medium text-foreground">Decision</p>
              <p className="mt-0.5 text-muted-foreground">{decision.decision}</p>
            </div>
            <div>
              <p className="font-medium text-foreground">Alternatives Considered</p>
              <ul className="mt-0.5 space-y-1 text-muted-foreground">
                {decision.alternatives.map((alt, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="shrink-0 text-muted-foreground/50">&#8226;</span>
                    {alt}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-medium text-foreground">Reasoning</p>
              <p className="mt-0.5 text-muted-foreground">{decision.reasoning}</p>
            </div>
            <div>
              <p className="font-medium text-foreground">Tradeoff</p>
              <p className="mt-0.5 text-muted-foreground">{decision.tradeoff}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function DecisionsSection() {
  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Design Decisions</h2>
      <p className="mt-2 text-muted-foreground">
        33 total decisions documented. Here are the most architecturally significant.
        Click to expand.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
        {DECISIONS.map((d) => (
          <DecisionCard key={d.id} decision={d} />
        ))}
      </div>
    </section>
  );
}
