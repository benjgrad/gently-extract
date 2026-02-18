import { useState, useEffect, useCallback } from 'react';

interface ReviewDocument {
  id: string;
  original_text: string;
  source_filename: string | null;
  status: string;
  classification_confidence: number | null;
  classification_reasoning: string | null;
  review_instructions: string | null;
  error_message: string | null;
  word_count: number;
  created_at: string;
}

const card: React.CSSProperties = {
  border: '1px solid #ddd',
  borderRadius: 8,
  padding: 16,
  marginBottom: 12,
  background: '#fafafa',
};

const btn: React.CSSProperties = {
  padding: '8px 16px',
  background: '#2563eb',
  color: '#fff',
  border: 'none',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: 14,
};

const statusBadge = (status: string): React.CSSProperties => {
  const colors: Record<string, { bg: string; fg: string }> = {
    classified: { bg: '#fef3c7', fg: '#92400e' },
    failed: { bg: '#fef2f2', fg: '#991b1b' },
    pending: { bg: '#dbeafe', fg: '#1e40af' },
    processing: { bg: '#dbeafe', fg: '#1e40af' },
  };
  const c = colors[status] || { bg: '#f3f4f6', fg: '#374151' };
  return {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 10,
    fontSize: 11,
    fontWeight: 600,
    background: c.bg,
    color: c.fg,
  };
};

export default function ReviewQueue() {
  const [documents, setDocuments] = useState<ReviewDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [instructions, setInstructions] = useState<Record<string, string>>({});
  const [reprocessing, setReprocessing] = useState<Record<string, boolean>>({});
  const [selectedDoc, setSelectedDoc] = useState<ReviewDocument | null>(null);

  const fetchReviewDocs = useCallback(async () => {
    try {
      setLoading(true);
      const [classifiedRes, failedRes] = await Promise.all([
        fetch('/api/documents?status=classified&limit=50'),
        fetch('/api/documents?status=failed&limit=50'),
      ]);

      const docs: ReviewDocument[] = [];

      if (classifiedRes.ok) {
        const data = await classifiedRes.json();
        // Fetch full details for each document to get reasoning
        for (const doc of data.documents || []) {
          const detailRes = await fetch(`/api/documents/${doc.id}`);
          if (detailRes.ok) {
            docs.push(await detailRes.json());
          }
        }
      }

      if (failedRes.ok) {
        const data = await failedRes.json();
        for (const doc of data.documents || []) {
          const detailRes = await fetch(`/api/documents/${doc.id}`);
          if (detailRes.ok) {
            docs.push(await detailRes.json());
          }
        }
      }

      setDocuments(docs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchReviewDocs(); }, [fetchReviewDocs]);

  // Auto-refresh every 10s
  useEffect(() => {
    const interval = setInterval(fetchReviewDocs, 10000);
    return () => clearInterval(interval);
  }, [fetchReviewDocs]);

  const handleReprocess = async (docId: string) => {
    setReprocessing(prev => ({ ...prev, [docId]: true }));
    setError('');

    try {
      const body: Record<string, string> = {};
      if (instructions[docId]?.trim()) {
        body.instructions = instructions[docId].trim();
      }

      const res = await fetch(`/api/documents/${docId}/reprocess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Reprocess failed');
      }

      // Clear instructions and refresh
      setInstructions(prev => {
        const next = { ...prev };
        delete next[docId];
        return next;
      });
      fetchReviewDocs();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reprocess failed');
    } finally {
      setReprocessing(prev => ({ ...prev, [docId]: false }));
    }
  };

  if (selectedDoc) {
    return (
      <div>
        <button style={{ ...btn, background: '#555', marginBottom: 16 }} onClick={() => setSelectedDoc(null)}>
          Back to review queue
        </button>

        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>
              {selectedDoc.source_filename || selectedDoc.id.slice(0, 12) + '...'}
            </h3>
            <span style={statusBadge(selectedDoc.status)}>{selectedDoc.status}</span>
          </div>

          <div style={{ fontSize: 12, color: '#888', marginBottom: 12 }}>ID: {selectedDoc.id}</div>

          {selectedDoc.source_filename && /\.(png|jpg|jpeg)$/i.test(selectedDoc.source_filename) && (
            <div style={{ marginBottom: 12 }}>
              <img
                src={`/api/documents/${selectedDoc.id}/file`}
                alt="Original document"
                style={{ maxWidth: '100%', maxHeight: 400, borderRadius: 4, border: '1px solid #ddd' }}
              />
            </div>
          )}

          {selectedDoc.classification_reasoning && (
            <div style={{ padding: 10, background: '#fef3c7', borderRadius: 4, marginBottom: 12, fontSize: 13 }}>
              <strong>Classification reasoning:</strong> {selectedDoc.classification_reasoning}
              {selectedDoc.classification_confidence != null && (
                <span> ({(selectedDoc.classification_confidence * 100).toFixed(0)}% confidence)</span>
              )}
            </div>
          )}

          {selectedDoc.error_message && (
            <div style={{ padding: 10, background: '#fef2f2', borderRadius: 4, marginBottom: 12, fontSize: 13, color: '#991b1b' }}>
              <strong>Error:</strong> {selectedDoc.error_message}
            </div>
          )}

          <details style={{ marginBottom: 12 }} open>
            <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
              Original Text ({selectedDoc.word_count} words)
            </summary>
            <pre style={{ fontSize: 12, background: '#f5f5f5', padding: 10, borderRadius: 4, whiteSpace: 'pre-wrap', maxHeight: 400, overflow: 'auto' }}>
              {selectedDoc.original_text}
            </pre>
          </details>

          <div style={{ marginTop: 12 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Review Instructions (optional)
            </label>
            <textarea
              style={{
                width: '100%', padding: '8px 10px', border: '1px solid #ccc', borderRadius: 4,
                fontSize: 13, height: 80, fontFamily: 'system-ui', boxSizing: 'border-box',
              }}
              value={instructions[selectedDoc.id] || ''}
              onChange={e => setInstructions(prev => ({ ...prev, [selectedDoc.id]: e.target.value }))}
              placeholder='e.g. "This is an invoice from Acme Corp" or "Focus on the line items table"'
            />
            <button
              style={{ ...btn, marginTop: 8 }}
              onClick={() => handleReprocess(selectedDoc.id)}
              disabled={reprocessing[selectedDoc.id]}
            >
              {reprocessing[selectedDoc.id] ? 'Reprocessing...' : 'Reprocess Document'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Review Queue</h2>
      <p style={{ margin: '0 0 16px', color: '#666', fontSize: 13 }}>
        Documents needing human review — uncertain classifications and failures.
      </p>

      {error && (
        <div style={{ padding: 10, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 4, marginBottom: 12, color: '#b91c1c', fontSize: 13 }}>
          {error}
        </div>
      )}

      {loading ? (
        <p style={{ color: '#888' }}>Loading...</p>
      ) : documents.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', color: '#888', background: '#f9fafb', borderRadius: 8, border: '1px dashed #ddd' }}>
          <p style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 500 }}>No documents to review</p>
          <p style={{ margin: 0, fontSize: 13 }}>
            Documents with uncertain classifications or processing failures will appear here.
          </p>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, color: '#666', marginBottom: 12 }}>
            {documents.length} document{documents.length !== 1 ? 's' : ''} awaiting review
          </div>
          {documents.map(doc => (
            <div
              key={doc.id}
              style={{ ...card, cursor: 'pointer' }}
              onClick={() => setSelectedDoc(doc)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>
                  {doc.source_filename || doc.id.slice(0, 12) + '...'}
                </span>
                <span style={statusBadge(doc.status)}>{doc.status}</span>
              </div>

              {doc.classification_reasoning && (
                <div style={{ fontSize: 12, color: '#92400e', marginTop: 4 }}>
                  {doc.classification_reasoning}
                </div>
              )}
              {doc.error_message && (
                <div style={{ fontSize: 12, color: '#991b1b', marginTop: 4 }}>
                  Error: {doc.error_message}
                </div>
              )}

              <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
                {doc.word_count} words
                {doc.classification_confidence != null && ` | ${(doc.classification_confidence * 100).toFixed(0)}% confidence`}
                {' | '}{new Date(doc.created_at).toLocaleString()}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
