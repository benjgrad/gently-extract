import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useFetch } from '@/hooks/useFetch';
import SchemaForm from './SchemaForm';
import ExampleManager from './ExampleManager';
import type { DocumentType } from '@/types/api';

const typeColors: Record<string, string> = {
  string: 'bg-blue-50 text-blue-700 border-blue-200',
  number: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  date: 'bg-purple-50 text-purple-700 border-purple-200',
  boolean: 'bg-orange-50 text-orange-700 border-orange-200',
  array: 'bg-pink-50 text-pink-700 border-pink-200',
};

export default function SchemaDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: schema, loading, error, refetch } = useFetch<DocumentType>(
    id ? `/api/schemas/${id}` : null
  );
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleUpdate = async (data: Parameters<React.ComponentProps<typeof SchemaForm>['onSubmit']>[0]) => {
    const res = await fetch(`/api/schemas/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const body = await res.json();
      throw new Error(body.error || 'Failed to update');
    }
    setEditing(false);
    refetch();
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await fetch(`/api/schemas/${id}`, { method: 'DELETE' });
      navigate('/schemas');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!schema) return <p className="text-sm text-muted-foreground">Schema not found.</p>;

  if (editing) {
    return (
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/schemas')} className="mb-4">
          &larr; Back to schemas
        </Button>
        <SchemaForm initial={schema} onSubmit={handleUpdate} onCancel={() => setEditing(false)} />
      </div>
    );
  }

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => navigate('/schemas')} className="mb-4">
        &larr; Back to schemas
      </Button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{schema.name}</h1>
          <p className="mt-1 text-muted-foreground">{schema.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">v{schema.version}</Badge>
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                Delete
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete {schema.name}?</DialogTitle>
                <DialogDescription>
                  This will deactivate this document type. Existing documents and extractions will be preserved.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                  {deleting ? 'Deleting...' : 'Delete'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Extraction Schema */}
      <Card className="mt-6">
        <CardContent className="pt-6">
          <h3 className="font-semibold">Extraction Schema</h3>
          <Table className="mt-3">
            <TableHeader>
              <TableRow>
                <TableHead>Field</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Required</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schema.extraction_schema?.fields?.map((f) => (
                <>
                  <TableRow key={f.name}>
                    <TableCell className="font-mono text-sm">{f.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-[10px] ${typeColors[f.type] ?? ''}`}>
                        {f.type}
                      </Badge>
                    </TableCell>
                    <TableCell>{f.required ? 'Yes' : '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{f.description}</TableCell>
                  </TableRow>
                  {f.type === 'array' && f.items?.fields?.map((sf) => (
                    <TableRow key={`${f.name}.${sf.name}`} className="bg-muted/20">
                      <TableCell className="font-mono text-xs pl-8">
                        &lfloor; {sf.name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-[10px] ${typeColors[sf.type] ?? ''}`}>
                          {sf.type}
                        </Badge>
                      </TableCell>
                      <TableCell>{sf.required ? 'Yes' : '—'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{sf.description}</TableCell>
                    </TableRow>
                  ))}
                </>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Classification Config */}
      <Card className="mt-4">
        <CardContent className="pt-6">
          <h3 className="font-semibold">Classification Config</h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            {(['keywords', 'structural_patterns', 'negative_indicators', 'expected_sections'] as const).map((key) => {
              const items = schema.classification_config?.[key] ?? [];
              const labels: Record<string, string> = {
                keywords: 'Keywords',
                structural_patterns: 'Structural Patterns',
                negative_indicators: 'Negative Indicators',
                expected_sections: 'Expected Sections',
              };
              return (
                <div key={key}>
                  <p className="text-sm font-medium">{labels[key]}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {items.length === 0 ? (
                      <span className="text-xs text-muted-foreground">None</span>
                    ) : (
                      items.map((item, i) => (
                        <Badge key={i} variant="secondary" className="text-xs">
                          {item}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Examples */}
      <Separator className="my-6" />
      <ExampleManager schemaId={id!} />

      {/* Metadata */}
      <div className="mt-8 text-xs text-muted-foreground">
        ID: {schema.id} &middot; Created: {new Date(schema.created_at).toLocaleString()} &middot; Updated: {new Date(schema.updated_at).toLocaleString()}
      </div>
    </div>
  );
}
