import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  description: string;
}

interface RouteGroup {
  title: string;
  routes: Route[];
}

const groups: RouteGroup[] = [
  {
    title: 'Schema Management',
    routes: [
      { method: 'POST', path: '/api/schemas', description: 'Create a new document type with extraction schema and classification config' },
      { method: 'GET', path: '/api/schemas', description: 'List all active document types' },
      { method: 'GET', path: '/api/schemas/:id', description: 'Get schema details' },
      { method: 'PUT', path: '/api/schemas/:id', description: 'Update schema (bumps version if extraction schema changes)' },
      { method: 'DELETE', path: '/api/schemas/:id', description: 'Soft-delete (deactivate) a document type' },
      { method: 'POST', path: '/api/schemas/:id/examples', description: 'Add a few-shot classification example' },
      { method: 'GET', path: '/api/schemas/:id/examples', description: 'List examples for a schema' },
    ],
  },
  {
    title: 'Document Pipeline',
    routes: [
      { method: 'POST', path: '/api/documents', description: 'Ingest text document (returns 202, queued for async processing)' },
      { method: 'POST', path: '/api/documents/upload', description: 'Upload file (.txt, .pdf, .docx, .png, .jpg) with text extraction' },
      { method: 'GET', path: '/api/documents', description: 'List with pagination, filter by status/type/source' },
      { method: 'GET', path: '/api/documents/:id', description: 'Document detail with extractions and provenance' },
      { method: 'GET', path: '/api/documents/:id/file', description: 'Serve the original uploaded file' },
      { method: 'POST', path: '/api/documents/:id/reprocess', description: 'Re-queue for extraction with optional review instructions' },
    ],
  },
  {
    title: 'Search & Query',
    routes: [
      { method: 'GET', path: '/api/search?mode=keyword', description: 'BM25 full-text search via tsvector' },
      { method: 'GET', path: '/api/search?mode=semantic', description: 'Cosine similarity search via pgvector embeddings' },
      { method: 'GET', path: '/api/extractions?type=...&field=...', description: 'Structured field queries with dotted notation for array sub-fields' },
    ],
  },
  {
    title: 'System',
    routes: [
      { method: 'GET', path: '/api/health', description: 'Health check (server + database)' },
      { method: 'GET', path: '/api/queue', description: 'Extraction queue status and recent jobs' },
      { method: 'POST', path: '/api/queue/retry-failed', description: 'Reset all failed queue jobs to pending' },
    ],
  },
];

const methodColors: Record<string, string> = {
  GET: 'bg-blue-50 text-blue-700 border-blue-200',
  POST: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200',
  DELETE: 'bg-red-50 text-red-700 border-red-200',
};

export default function ApiSection() {
  const totalRoutes = groups.reduce((sum, g) => sum + g.routes.length, 0);

  return (
    <section className="py-16">
      <h2 className="text-2xl font-bold tracking-tight">API Overview</h2>
      <p className="mt-2 text-muted-foreground">
        {totalRoutes} endpoints across {groups.length} concerns.
        RESTful design with JSON request/response bodies, server-side pagination via limit/offset, and proper HTTP status codes.
      </p>

      <div className="mt-8 space-y-4">
        {groups.map((group) => (
          <Card key={group.title}>
            <CardContent className="pt-6">
              <h3 className="font-semibold">
                {group.title}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {group.routes.length} endpoints
                </span>
              </h3>
              <div className="mt-3 space-y-1.5">
                {group.routes.map((route, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <Badge
                      variant="outline"
                      className={`shrink-0 text-[10px] font-mono w-[52px] justify-center ${methodColors[route.method]}`}
                    >
                      {route.method}
                    </Badge>
                    <code className="shrink-0 text-xs font-mono text-foreground/80">{route.path}</code>
                    <span className="text-xs text-muted-foreground">{route.description}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
