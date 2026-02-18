import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from 'recharts';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { BENCHMARK_REPORT, DATASET_INFO } from '@/data/benchmark-report';
import { cn } from '@/lib/utils';

function f1Color(f1: number): string {
  if (f1 >= 0.8) return 'text-emerald-600';
  if (f1 >= 0.5) return 'text-amber-600';
  return 'text-red-600';
}

function f1Bg(f1: number): string {
  if (f1 >= 0.8) return 'bg-emerald-50';
  if (f1 >= 0.5) return 'bg-amber-50';
  return 'bg-red-50';
}

export default function BenchmarkSection() {
  const barData = BENCHMARK_REPORT.datasets.map((ds) => ({
    name: DATASET_INFO[ds.dataset]?.name ?? ds.dataset,
    f1: Math.round(ds.macroF1 * 100),
  }));

  // Build radar data: average F1 per field type across all datasets
  const typeScores: Record<string, { total: number; count: number }> = {};
  for (const ds of BENCHMARK_REPORT.datasets) {
    for (const fs of ds.fieldScores) {
      if (!typeScores[fs.fieldType]) typeScores[fs.fieldType] = { total: 0, count: 0 };
      typeScores[fs.fieldType].total += fs.f1;
      typeScores[fs.fieldType].count += 1;
    }
  }
  const radarData = Object.entries(typeScores).map(([type, { total, count }]) => ({
    type: type.charAt(0).toUpperCase() + type.slice(1),
    score: Math.round((total / count) * 100),
  }));

  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">Benchmark Results</h2>
      <p className="mt-2 text-muted-foreground">
        Extraction accuracy measured against {BENCHMARK_REPORT.datasets.reduce((s, d) => s + d.documentCount, 0)} documents
        across {BENCHMARK_REPORT.datasets.length} public datasets using real OpenAI API calls.
      </p>

      {/* Overall score */}
      <Card className="mt-8">
        <CardContent className="flex items-center justify-between pt-6">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Overall F1 Score</p>
            <p className="text-4xl font-bold tabular-nums">
              {Math.round(BENCHMARK_REPORT.overallF1 * 100)}%
            </p>
          </div>
          <div className="text-right text-sm text-muted-foreground">
            <p>Macro-averaged across datasets</p>
            <p>Field-level accuracy per document</p>
          </div>
        </CardContent>
      </Card>

      {/* Charts side by side */}
      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <h3 className="mb-4 text-sm font-medium">F1 Score by Dataset</h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={barData} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  formatter={(value) => [`${value}%`, 'F1 Score']}
                  contentStyle={{ fontSize: 12, borderRadius: 6, border: '1px solid hsl(var(--border))' }}
                />
                <Bar dataKey="f1" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <h3 className="mb-4 text-sm font-medium">Accuracy by Field Type</h3>
            <ResponsiveContainer width="100%" height={240}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarAngleAxis dataKey="type" tick={{ fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                <Radar dataKey="score" stroke="hsl(var(--chart-1))" fill="hsl(var(--chart-1))" fillOpacity={0.2} />
              </RadarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Per-dataset breakdowns */}
      <div className="mt-8 space-y-6">
        {BENCHMARK_REPORT.datasets.map((ds) => {
          const info = DATASET_INFO[ds.dataset];
          return (
            <Card key={ds.dataset}>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">{info?.name ?? ds.dataset}</h3>
                      <Badge variant="secondary">{info?.domain}</Badge>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">{info?.description}</p>
                  </div>
                  <div className="text-right">
                    <span className={cn('text-2xl font-bold tabular-nums', f1Color(ds.macroF1))}>
                      {Math.round(ds.macroF1 * 100)}%
                    </span>
                    <p className="text-xs text-muted-foreground">{ds.documentCount} docs</p>
                  </div>
                </div>

                <Table className="mt-4">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Field</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Precision</TableHead>
                      <TableHead className="text-right">Recall</TableHead>
                      <TableHead className="text-right">F1</TableHead>
                      <TableHead className="text-right">Expected</TableHead>
                      <TableHead className="text-right">Matched</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ds.fieldScores.map((fs) => (
                      <TableRow key={fs.fieldName}>
                        <TableCell className="font-mono text-xs">{fs.fieldName}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">{fs.fieldType}</Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{(fs.precision * 100).toFixed(1)}%</TableCell>
                        <TableCell className="text-right tabular-nums">{(fs.recall * 100).toFixed(1)}%</TableCell>
                        <TableCell className={cn('text-right tabular-nums font-medium', f1Color(fs.f1), f1Bg(fs.f1))}>
                          {(fs.f1 * 100).toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">{fs.totalExpected}</TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">{fs.totalMatched}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
