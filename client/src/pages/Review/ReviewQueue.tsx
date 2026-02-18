import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfidenceBar } from '@/components/shared/ConfidenceBar';
import { EmptyState } from '@/components/shared/EmptyState';
import { useFetch } from '@/hooks/useFetch';
import type { DocumentSummary, DocumentDetail } from '@/types/api';

function ReviewCard({
  doc,
  onReprocessed,
}: {
  doc: DocumentSummary;
  onReprocessed: () => void;
}) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [instructions, setInstructions] = useState('');
  const [reprocessing, setReprocessing] = useState(false);

  const loadDetail = async () => {
    if (detail) {
      setExpanded(!expanded);
      return;
    }
    try {
      const res = await fetch(`/api/documents/${doc.id}`);
      const data = await res.json();
      setDetail(data);
      setExpanded(true);
    } catch {
      // ignore
    }
  };

  const handleReprocess = async () => {
    setReprocessing(true);
    try {
      await fetch(`/api/documents/${doc.id}/reprocess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instructions: instructions.trim() || undefined }),
      });
      setInstructions('');
      onReprocessed();
    } finally {
      setReprocessing(false);
    }
  };

  return (
    <Card className={doc.status === 'failed' ? 'border-destructive/30' : ''}>
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div className="flex-1 cursor-pointer" onClick={loadDetail}>
            <div className="flex items-center gap-2">
              <StatusBadge status={doc.status} />
              <span className="text-sm font-medium">
                {doc.source_filename || doc.id.slice(0, 12) + '...'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
              <ConfidenceBar value={doc.classification_confidence} />
              <span>{doc.word_count} words</span>
              <span>{new Date(doc.created_at).toLocaleDateString()}</span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/documents/${doc.id}`)}
          >
            View
          </Button>
        </div>

        {expanded && detail && (
          <div className="mt-4 space-y-3">
            {detail.classification_reasoning && (
              <div className="rounded-md bg-muted/50 p-3">
                <p className="text-xs font-medium text-muted-foreground">Classification Reasoning</p>
                <p className="mt-1 text-sm text-muted-foreground whitespace-pre-wrap">
                  {detail.classification_reasoning}
                </p>
              </div>
            )}
            {detail.error_message && (
              <div className="rounded-md bg-destructive/10 p-3">
                <p className="text-xs font-medium text-destructive">Error</p>
                <p className="mt-1 text-sm text-destructive/80">{detail.error_message}</p>
              </div>
            )}
            <div>
              <Textarea
                rows={2}
                placeholder="Optional: Add review instructions for reprocessing..."
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
              <Button
                className="mt-2"
                size="sm"
                onClick={handleReprocess}
                disabled={reprocessing}
              >
                {reprocessing ? 'Reprocessing...' : 'Reprocess'}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ReviewQueue() {
  const { data: statsData, refetch: refetchStats } = useFetch<{ counts: Record<string, number>; total: number }>('/api/documents/stats');
  const [classifiedDocs, setClassifiedDocs] = useState<DocumentSummary[]>([]);
  const [failedDocs, setFailedDocs] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    try {
      const [classRes, failRes] = await Promise.all([
        fetch('/api/documents?status=classified&limit=50'),
        fetch('/api/documents?status=failed&limit=50'),
      ]);
      const classData = await classRes.json();
      const failData = await failRes.json();
      setClassifiedDocs(classData.documents ?? []);
      setFailedDocs(failData.documents ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocs();
    const interval = setInterval(fetchDocs, 10000);
    return () => clearInterval(interval);
  }, [fetchDocs]);

  const handleRetryAll = async () => {
    setRetrying(true);
    try {
      await fetch('/api/queue/retry-failed', { method: 'POST' });
      fetchDocs();
      refetchStats();
    } finally {
      setRetrying(false);
    }
  };

  const counts = statsData?.counts;

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Review Queue</h1>
      <p className="mt-1 text-muted-foreground">
        Review uncertain classifications and failed extractions.
      </p>

      {/* Document stats */}
      {counts && (
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          {(['pending', 'processing', 'classified', 'extracted', 'failed'] as const).map((s) => (
            <Card key={s}>
              <CardContent className="flex items-center justify-between pt-4 pb-4">
                <StatusBadge status={s} />
                <span className="text-2xl font-bold tabular-nums">{counts[s] ?? 0}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading...</p>
      ) : classifiedDocs.length === 0 && failedDocs.length === 0 ? (
        <EmptyState
          title="Queue is clear"
          description="No documents need review right now."
        />
      ) : (
        <>
          {/* Classified (uncertain) */}
          {classifiedDocs.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold">
                Needs Review
                <Badge variant="secondary" className="ml-2">{classifiedDocs.length}</Badge>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Documents classified but not yet extracted. May need human guidance.
              </p>
              <div className="mt-4 space-y-3">
                {classifiedDocs.map((doc) => (
                  <ReviewCard
                    key={doc.id}
                    doc={doc}
                    onReprocessed={() => {
                      fetchDocs();
                      refetchStats();
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Failed */}
          {failedDocs.length > 0 && (
            <div className="mt-8">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold">
                    Failed
                    <Badge variant="destructive" className="ml-2">{failedDocs.length}</Badge>
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Documents that encountered errors during processing.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={handleRetryAll} disabled={retrying}>
                  {retrying ? 'Retrying...' : 'Retry All Failed'}
                </Button>
              </div>
              <div className="mt-4 space-y-3">
                {failedDocs.map((doc) => (
                  <ReviewCard
                    key={doc.id}
                    doc={doc}
                    onReprocessed={() => {
                      fetchDocs();
                      refetchStats();
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
