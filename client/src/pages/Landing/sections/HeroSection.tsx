import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { BENCHMARK_REPORT } from '@/data/benchmark-report';

export default function HeroSection() {
  return (
    <section className="py-16 text-center">
      <p className="text-sm font-medium tracking-widest text-muted-foreground uppercase">
        Take-Home Assessment
      </p>
      <h1 className="mt-4 text-5xl font-bold tracking-tight">
        Gently Extract
      </h1>
      <p className="mx-auto mt-4 max-w-2xl text-xl text-muted-foreground">
        A schema-driven document extraction service that ingests documents,
        classifies them against user-defined schemas, extracts structured data,
        and makes it queryable via hybrid search.
      </p>

      <div className="mt-8 flex items-center justify-center gap-8">
        <div className="text-center">
          <div className="text-3xl font-bold tabular-nums">
            {BENCHMARK_REPORT.datasets.reduce((sum, d) => sum + d.documentCount, 0).toLocaleString()}
          </div>
          <div className="text-sm text-muted-foreground">Documents Benchmarked</div>
        </div>
        <div className="h-8 w-px bg-border" />
        <div className="text-center">
          <div className="text-3xl font-bold tabular-nums">
            {BENCHMARK_REPORT.datasets.length}
          </div>
          <div className="text-sm text-muted-foreground">Public Datasets</div>
        </div>
        <div className="h-8 w-px bg-border" />
        <div className="text-center">
          <div className="text-3xl font-bold tabular-nums">
            {Math.round(BENCHMARK_REPORT.overallF1 * 100)}%
          </div>
          <div className="text-sm text-muted-foreground">Overall F1 Score</div>
          <div className="text-[10px] text-muted-foreground/70">Zero-shot, unseen datasets</div>
        </div>
      </div>

      <div className="mt-8 flex justify-center gap-3">
        <Button asChild size="lg">
          <Link to="/documents">Try It Out</Link>
        </Button>
        <Button variant="outline" size="lg" asChild>
          <a href="#architecture">Read the Report</a>
        </Button>
        <Button variant="outline" size="lg" asChild>
          <a href="https://github.com/benjgrad/gently-extract" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </Button>
      </div>
    </section>
  );
}
