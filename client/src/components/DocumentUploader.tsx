import { useState, useEffect, useCallback } from 'react';

interface DocumentSummary {
  id: string;
  source_filename: string | null;
  status: string;
  document_type_id: string | null;
  classification_confidence: number | null;
  word_count: number;
  created_at: string;
}

interface QueueCounts {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}

interface DocumentDetail {
  id: string;
  original_text: string;
  source_filename: string | null;
  status: string;
  classification_confidence: number | null;
  classification_reasoning: string | null;
  review_instructions: string | null;
  error_message: string | null;
  word_count: number;
  document_type_id: string | null;
  extractions: Array<{
    id: string;
    extracted_data: Record<string, unknown>;
    confidence: number | null;
    extraction_notes: string | null;
  }>;
}

const card: React.CSSProperties = {
  border: '1px solid #ddd',
  borderRadius: 8,
  padding: 16,
  marginBottom: 12,
  background: '#fafafa',
};

const input: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: '1px solid #ccc',
  borderRadius: 4,
  fontSize: 14,
  boxSizing: 'border-box',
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
    pending: { bg: '#fef3c7', fg: '#92400e' },
    processing: { bg: '#dbeafe', fg: '#1e40af' },
    classified: { bg: '#e0e7ff', fg: '#3730a3' },
    extracted: { bg: '#d1fae5', fg: '#065f46' },
    failed: { bg: '#fef2f2', fg: '#991b1b' },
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

export default function DocumentUploader() {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [queue, setQueue] = useState<QueueCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Submit form state
  const [text, setText] = useState('');
  const [filename, setFilename] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{ id: string; is_duplicate: boolean } | null>(null);

  // Detail view
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      setLoading(true);
      const [docRes, queueRes] = await Promise.all([
        fetch('/api/documents?limit=1000'),
        fetch('/api/queue'),
      ]);
      if (docRes.ok) {
        const data = await docRes.json();
        setDocuments(data.documents || []);
      }
      if (queueRes.ok) {
        const data = await queueRes.json();
        setQueue(data.counts || null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchDocuments(); }, [fetchDocuments]);

  // Auto-refresh every 5s when there are pending/processing jobs
  useEffect(() => {
    if (!queue || (queue.pending === 0 && queue.processing === 0)) return;
    const interval = setInterval(fetchDocuments, 5000);
    return () => clearInterval(interval);
  }, [queue, fetchDocuments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSubmitResult(null);

    try {
      let res: Response;

      if (file) {
        const formData = new FormData();
        formData.append('file', file);
        res = await fetch('/api/documents/upload', {
          method: 'POST',
          body: formData,
        });
      } else {
        const body: Record<string, string> = { text: text.trim() };
        if (filename.trim()) body.source_filename = filename.trim();
        res = await fetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submit failed');

      setSubmitResult({ id: data.id, is_duplicate: data.is_duplicate });
      setText('');
      setFilename('');
      setFile(null);
      fetchDocuments();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  const viewDocument = async (id: string) => {
    try {
      const res = await fetch(`/api/documents/${id}`);
      if (!res.ok) throw new Error('Failed to fetch document');
      setSelectedDoc(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load document');
    }
  };

  // Reprocess state
  const [reprocessInstructions, setReprocessInstructions] = useState('');
  const [reprocessing, setReprocessing] = useState(false);

  const handleReprocess = async (docId: string) => {
    setReprocessing(true);
    setError('');
    try {
      const body: Record<string, string> = {};
      if (reprocessInstructions.trim()) body.instructions = reprocessInstructions.trim();

      const res = await fetch(`/api/documents/${docId}/reprocess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('Reprocess failed');
      setReprocessInstructions('');
      setSelectedDoc(null);
      fetchDocuments();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reprocess failed');
    } finally {
      setReprocessing(false);
    }
  };

  if (selectedDoc) {
    return (
      <div>
        <button style={{ ...btn, background: '#555', marginBottom: 16 }} onClick={() => { setSelectedDoc(null); setReprocessInstructions(''); }}>
          Back to list
        </button>

        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>Document Detail</h3>
            <span style={statusBadge(selectedDoc.status)}>{selectedDoc.status}</span>
          </div>

          <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>ID: {selectedDoc.id}</div>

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
            <div style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Classification: </span>
              <span style={{ fontSize: 12 }}>
                {selectedDoc.classification_reasoning}
                {selectedDoc.classification_confidence != null &&
                  ` (${(selectedDoc.classification_confidence * 100).toFixed(0)}% confidence)`
                }
              </span>
            </div>
          )}

          {selectedDoc.error_message && (
            <div style={{ padding: 8, background: '#fef2f2', borderRadius: 4, fontSize: 13, color: '#991b1b', marginBottom: 8 }}>
              Error: {selectedDoc.error_message}
            </div>
          )}

          <details style={{ marginBottom: 12 }}>
            <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Original Text ({selectedDoc.word_count} words)</summary>
            <pre style={{ fontSize: 12, background: '#f5f5f5', padding: 10, borderRadius: 4, whiteSpace: 'pre-wrap', maxHeight: 300, overflow: 'auto' }}>
              {selectedDoc.original_text}
            </pre>
          </details>

          {selectedDoc.extractions.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Extractions</h4>
              {selectedDoc.extractions.map(ext => (
                <div key={ext.id} style={{ border: '1px solid #e5e7eb', borderRadius: 4, padding: 12, marginBottom: 8 }}>
                  {ext.confidence != null && (
                    <div style={{ fontSize: 12, color: '#888', marginBottom: 6 }}>
                      Confidence: {(ext.confidence * 100).toFixed(0)}%
                    </div>
                  )}
                  <pre style={{ fontSize: 12, background: '#f9fafb', padding: 8, borderRadius: 4, margin: 0, whiteSpace: 'pre-wrap' }}>
                    {JSON.stringify(ext.extracted_data, null, 2)}
                  </pre>
                  {ext.extraction_notes && (
                    <div style={{ fontSize: 12, color: '#92400e', marginTop: 6 }}>
                      Notes: {ext.extraction_notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Reprocess section */}
          <div style={{ marginTop: 16, padding: 12, background: '#f0f9ff', borderRadius: 4, border: '1px solid #bfdbfe' }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Reprocess Document</h4>
            <textarea
              style={{
                width: '100%', padding: '8px 10px', border: '1px solid #ccc', borderRadius: 4,
                fontSize: 13, height: 60, fontFamily: 'system-ui', boxSizing: 'border-box',
              }}
              value={reprocessInstructions}
              onChange={e => setReprocessInstructions(e.target.value)}
              placeholder='Optional: provide guidance, e.g. "This is an invoice from Acme Corp"'
            />
            <button
              style={{ ...btn, marginTop: 8 }}
              onClick={() => handleReprocess(selectedDoc.id)}
              disabled={reprocessing}
            >
              {reprocessing ? 'Reprocessing...' : 'Reprocess'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ margin: '0 0 16px', fontSize: 20 }}>Submit Document</h2>

      {error && (
        <div style={{ padding: 10, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 4, marginBottom: 12, color: '#b91c1c', fontSize: 13 }}>
          {error}
        </div>
      )}

      {submitResult && (
        <div style={{ padding: 10, background: '#d1fae5', border: '1px solid #a7f3d0', borderRadius: 4, marginBottom: 12, color: '#065f46', fontSize: 13 }}>
          {submitResult.is_duplicate
            ? `Duplicate detected. Existing document ID: ${submitResult.id}`
            : `Document submitted. ID: ${submitResult.id} -- processing will begin shortly.`
          }
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ ...card, background: '#fff', border: '1px solid #bfdbfe' }}>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Upload File</span>
        <input
          type="file"
          accept=".txt,.pdf,.docx,.png,.jpg,.jpeg"
          style={{ ...input, padding: '6px 10px' }}
          onChange={e => { setFile(e.target.files?.[0] || null); setText(''); setFilename(''); }}
          disabled={!!text}
        />
        {file && (
          <div style={{ fontSize: 12, color: '#065f46', marginTop: 4 }}>
            Selected: {file.name} ({(file.size / 1024).toFixed(1)} KB)
          </div>
        )}

        <div style={{ textAlign: 'center', fontSize: 12, color: '#888', margin: '12px 0' }}>-- or paste text --</div>

        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Document Text</span>
        <textarea
          style={{ ...input, height: 160, fontFamily: 'monospace', fontSize: 13 }}
          value={text}
          onChange={e => { setText(e.target.value); setFile(null); }}
          placeholder="Paste document text here..."
          disabled={!!file}
        />

        <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4, marginTop: 12 }}>
          Source Filename (optional)
        </span>
        <input style={input} value={filename} onChange={e => setFilename(e.target.value)}
          placeholder="e.g. invoice-001.txt" disabled={!!file} />

        <div style={{ marginTop: 12 }}>
          <button type="submit" style={btn} disabled={submitting || (!text.trim() && !file)}>
            {submitting ? 'Submitting...' : file ? 'Upload File' : 'Submit Document'}
          </button>
        </div>
      </form>

      {/* Queue Status */}
      {queue && (
        <div style={{ ...card, display: 'flex', gap: 24, justifyContent: 'center', padding: '12px 16px' }}>
          <span style={{ fontSize: 13 }}>Queue:</span>
          <span style={{ fontSize: 13 }}><strong>{queue.pending}</strong> pending</span>
          <span style={{ fontSize: 13 }}><strong>{queue.processing}</strong> processing</span>
          <span style={{ fontSize: 13 }}><strong>{queue.completed}</strong> completed</span>
          <span style={{ fontSize: 13 }}><strong>{queue.failed}</strong> failed</span>
        </div>
      )}

      {/* Document List */}
      <h3 style={{ margin: '20px 0 12px', fontSize: 16 }}>Documents</h3>

      {loading ? (
        <p style={{ color: '#888' }}>Loading...</p>
      ) : documents.length === 0 ? (
        <p style={{ color: '#888' }}>No documents submitted yet.</p>
      ) : (
        documents.map(doc => (
          <div key={doc.id} style={{ ...card, cursor: 'pointer' }} onClick={() => viewDocument(doc.id)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>
                {doc.source_filename || doc.id.slice(0, 8) + '...'}
              </span>
              <span style={statusBadge(doc.status)}>{doc.status}</span>
            </div>
            <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
              {doc.word_count} words
              {doc.classification_confidence != null && ` | ${(doc.classification_confidence * 100).toFixed(0)}% classified`}
              {' | '}{new Date(doc.created_at).toLocaleString()}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
