import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfidenceBar } from '@/components/shared/ConfidenceBar';
import { useFetch } from '@/hooks/useFetch';
import type { DocumentDetail as DocumentDetailType, DocumentType } from '@/types/api';

export default function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: doc, loading, error, refetch } = useFetch<DocumentDetailType>(
    id ? `/api/documents/${id}` : null
  );
  const { data: schemas } = useFetch<DocumentType[]>('/api/schemas');
  const [instructions, setInstructions] = useState('');
  const [reprocessing, setReprocessing] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  const handleReprocess = async () => {
    setReprocessing(true);
    try {
      await fetch(`/api/documents/${id}/reprocess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instructions: instructions.trim() || undefined }),
      });
      setInstructions('');
      refetch();
    } finally {
      setReprocessing(false);
    }
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!doc) return <p className="text-sm text-muted-foreground">Document not found.</p>;

  const extraction = doc.extractions?.[0];
  const typeName = schemas?.find((s) => s.id === doc.document_type_id)?.name;
  const isImage = doc.original_file_path?.match(/\.(png|jpg|jpeg)$/i);

  const formatValue = (val: unknown): string => {
    if (val === null || val === undefined) return '—';
    if (typeof val === 'object') return JSON.stringify(val, null, 2);
    return String(val);
  };

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => navigate('/documents')} className="mb-4">
        &larr; Back to documents
      </Button>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {doc.source_filename || doc.id.slice(0, 12) + '...'}
          </h1>
          <div className="mt-2 flex items-center gap-3">
            <StatusBadge status={doc.status} />
            {typeName && <Badge variant="outline">{typeName}</Badge>}
            <span className="text-sm text-muted-foreground">
              {doc.word_count.toLocaleString()} words
            </span>
          </div>
        </div>
        <ConfidenceBar value={doc.classification_confidence} className="mt-1" />
      </div>

      {/* Classification */}
      {doc.classification_reasoning && (
        <Card className="mt-6">
          <CardContent className="pt-6">
            <h3 className="text-sm font-semibold">Classification Reasoning</h3>
            <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap">
              {doc.classification_reasoning}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Error */}
      {doc.error_message && (
        <Card className="mt-4 border-destructive/50">
          <CardContent className="pt-6">
            <h3 className="text-sm font-semibold text-destructive">Error</h3>
            <p className="mt-1 text-sm text-destructive/80">{doc.error_message}</p>
          </CardContent>
        </Card>
      )}

      {/* Extraction */}
      {extraction && (
        <Card className="mt-4">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Extracted Data</h3>
              {extraction.confidence !== null && (
                <ConfidenceBar value={extraction.confidence} />
              )}
            </div>

            <Table className="mt-3">
              <TableHeader>
                <TableRow>
                  <TableHead>Field</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Object.entries(extraction.extracted_data).map(([key, val]) => {
                  const fieldConf = extraction.field_confidences?.[key] ?? null;
                  const prov = extraction.field_provenance?.[key];
                  const isArray = Array.isArray(val);

                  return (
                    <>
                      <TableRow key={key}>
                        <TableCell className="font-mono text-xs align-top">{key}</TableCell>
                        <TableCell className="max-w-[300px]">
                          {isArray ? (
                            <Badge variant="secondary" className="text-[10px]">
                              {(val as unknown[]).length} item{(val as unknown[]).length !== 1 ? 's' : ''}
                            </Badge>
                          ) : (
                            <span className="text-sm whitespace-pre-wrap break-words">
                              {formatValue(val)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <ConfidenceBar value={fieldConf} />
                        </TableCell>
                        <TableCell className="max-w-[200px]">
                          {prov ? (
                            <span className="text-xs text-muted-foreground" title={prov.text_snippet}>
                              <span className="font-medium">{prov.section}</span>
                              {prov.text_snippet && (
                                <span className="block truncate italic mt-0.5">
                                  &ldquo;{prov.text_snippet}&rdquo;
                                </span>
                              )}
                            </span>
                          ) : '—'}
                        </TableCell>
                      </TableRow>
                      {isArray && (val as Record<string, unknown>[]).map((item, idx) => (
                        <TableRow key={`${key}.${idx}`} className="bg-muted/20">
                          <TableCell className="font-mono text-[10px] pl-8 align-top text-muted-foreground">
                            [{idx}]
                          </TableCell>
                          <TableCell colSpan={3} className="text-xs">
                            {typeof item === 'object' && item !== null
                              ? Object.entries(item).map(([k, v]) => (
                                  <span key={k} className="mr-3">
                                    <span className="font-medium">{k}:</span>{' '}
                                    <span className="text-muted-foreground">{formatValue(v)}</span>
                                  </span>
                                ))
                              : formatValue(item)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </>
                  );
                })}
              </TableBody>
            </Table>

            {extraction.extraction_notes && (
              <div className="mt-4 rounded-md bg-muted/50 p-3">
                <p className="text-xs font-medium text-muted-foreground">Extraction Notes</p>
                <p className="mt-1 text-sm text-muted-foreground">{extraction.extraction_notes}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Original text/image */}
      <Collapsible open={showOriginal} onOpenChange={setShowOriginal} className="mt-4">
        <CollapsibleTrigger asChild>
          <Button variant="outline" size="sm">
            {showOriginal ? 'Hide' : 'Show'} Original Document
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="mt-2">
            <CardContent className="pt-6">
              {isImage ? (
                <img
                  src={`/api/documents/${id}/file`}
                  alt="Original document"
                  className="max-w-full rounded-md border"
                />
              ) : (
                <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/50 p-4 text-xs">
                  {doc.original_text}
                </pre>
              )}
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>

      {/* Reprocess */}
      <Separator className="my-6" />
      <div>
        <h3 className="font-semibold">Reprocess</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Re-queue this document for classification and extraction. Optionally provide instructions to guide the AI.
        </p>
        <Textarea
          className="mt-3"
          rows={2}
          placeholder="Optional: Add review instructions..."
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
        <Button
          className="mt-2"
          variant="outline"
          size="sm"
          onClick={handleReprocess}
          disabled={reprocessing}
        >
          {reprocessing ? 'Reprocessing...' : 'Reprocess'}
        </Button>
      </div>

      {/* Metadata */}
      <div className="mt-8 text-xs text-muted-foreground">
        ID: {doc.id} &middot; Hash: {doc.content_hash?.slice(0, 12)}... &middot;
        Created: {new Date(doc.created_at).toLocaleString()}
      </div>
    </div>
  );
}
