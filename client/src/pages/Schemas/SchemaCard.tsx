import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { DocumentType } from '@/types/api';

const typeColors: Record<string, string> = {
  string: 'bg-blue-50 text-blue-700 border-blue-200',
  number: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  date: 'bg-purple-50 text-purple-700 border-purple-200',
  boolean: 'bg-orange-50 text-orange-700 border-orange-200',
  array: 'bg-pink-50 text-pink-700 border-pink-200',
};

export default function SchemaCard({ schema }: { schema: DocumentType }) {
  const fieldCount = schema.extraction_schema?.fields?.length ?? 0;

  return (
    <Link to={`/schemas/${schema.id}`} className="block">
      <Card className="transition-colors hover:bg-muted/50">
        <CardContent className="pt-6">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-semibold">{schema.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                {schema.description}
              </p>
            </div>
            <Badge variant="outline" className="shrink-0 text-[10px]">
              v{schema.version}
            </Badge>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {schema.extraction_schema?.fields?.map((f) => (
              <Badge
                key={f.name}
                variant="outline"
                className={`text-[10px] ${typeColors[f.type] ?? ''}`}
              >
                {f.name}
                {f.type === 'array' && f.items?.fields?.length
                  ? ` [${f.items.fields.length}]`
                  : ''}
              </Badge>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
            <span>{fieldCount} field{fieldCount !== 1 ? 's' : ''}</span>
            <span>&#8226;</span>
            <span>{new Date(schema.created_at).toLocaleDateString()}</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
