import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useFetch } from '@/hooks/useFetch';
import { EmptyState } from '@/components/shared/EmptyState';
import SchemaCard from './SchemaCard';
import SchemaForm from './SchemaForm';
import type { DocumentType } from '@/types/api';

export default function SchemaList() {
  const { data: schemas, loading, error, refetch } = useFetch<DocumentType[]>('/api/schemas');
  const [showForm, setShowForm] = useState(false);
  const navigate = useNavigate();

  const handleCreate = async (data: Parameters<React.ComponentProps<typeof SchemaForm>['onSubmit']>[0]) => {
    const res = await fetch('/api/schemas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const body = await res.json();
      throw new Error(body.error || 'Failed to create schema');
    }
    const created = await res.json();
    setShowForm(false);
    refetch();
    navigate(`/schemas/${created.id}`);
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Document Types</h1>
          <p className="mt-1 text-muted-foreground">
            Define schemas for document classification and extraction.
          </p>
        </div>
        <Button onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New Type'}
        </Button>
      </div>

      {error && (
        <div className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {showForm && (
        <div className="mt-6">
          <SchemaForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading schemas...</p>
      ) : !schemas?.length ? (
        <EmptyState
          title="No document types yet"
          description="Create your first document type to start classifying and extracting documents."
        >
          {!showForm && (
            <Button onClick={() => setShowForm(true)}>Create Document Type</Button>
          )}
        </EmptyState>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {schemas.map((s) => (
            <SchemaCard key={s.id} schema={s} />
          ))}
        </div>
      )}
    </div>
  );
}
