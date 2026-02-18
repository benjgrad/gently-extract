import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useFetch } from '@/hooks/useFetch';
import { EmptyState } from '@/components/shared/EmptyState';
import type { DocumentTypeExample } from '@/types/api';

export default function ExampleManager({ schemaId }: { schemaId: string }) {
  const { data: examples, loading, refetch } = useFetch<DocumentTypeExample[]>(
    `/api/schemas/${schemaId}/examples`
  );
  const [showAdd, setShowAdd] = useState(false);
  const [content, setContent] = useState('');
  const [exampleLabel, setExampleLabel] = useState<'positive' | 'negative'>('positive');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/schemas/${schemaId}/examples`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: content.trim(),
          label: exampleLabel,
          notes: notes.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error('Failed to add example');
      setContent('');
      setNotes('');
      setShowAdd(false);
      refetch();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Few-Shot Examples</h3>
        <Button variant="outline" size="sm" onClick={() => setShowAdd(!showAdd)}>
          {showAdd ? 'Cancel' : '+ Add Example'}
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Example documents improve classification accuracy via few-shot prompting.
      </p>

      {showAdd && (
        <Card className="mt-4">
          <CardContent className="pt-6">
            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <Label>Example Content</Label>
                <Textarea
                  className="mt-1"
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste an example document snippet..."
                  required
                />
              </div>
              <div className="flex items-center gap-4">
                <div>
                  <Label>Label</Label>
                  <div className="mt-1 flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={exampleLabel === 'positive' ? 'default' : 'outline'}
                      onClick={() => setExampleLabel('positive')}
                    >
                      Positive
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={exampleLabel === 'negative' ? 'default' : 'outline'}
                      onClick={() => setExampleLabel('negative')}
                    >
                      Negative
                    </Button>
                  </div>
                </div>
                <div className="flex-1">
                  <Label>Notes (optional)</Label>
                  <input
                    className="mt-1 w-full rounded-md border border-input px-3 py-1.5 text-sm"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Why this is a good/bad example..."
                  />
                </div>
              </div>
              <Button type="submit" disabled={submitting} size="sm">
                {submitting ? 'Adding...' : 'Add Example'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading examples...</p>
      ) : !examples?.length ? (
        <EmptyState title="No examples yet" description="Add positive or negative examples to improve classification." />
      ) : (
        <div className="mt-4 space-y-3">
          {examples.map((ex) => (
            <Card key={ex.id}>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={ex.label === 'positive' ? 'default' : 'destructive'}
                    className="text-[10px]"
                  >
                    {ex.label}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(ex.created_at).toLocaleDateString()}
                  </span>
                </div>
                <pre className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/50 p-2 text-xs">
                  {ex.content}
                </pre>
                {ex.notes && (
                  <p className="mt-2 text-xs text-muted-foreground italic">{ex.notes}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
