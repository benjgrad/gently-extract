import { useState, useEffect, useCallback } from 'react';

interface SearchResult {
  id: string;
  document_id?: string;
  source_filename?: string;
  status?: string;
  document_type_id?: string | null;
  classification_confidence?: number | null;
  word_count?: number;
  rank?: number;
  similarity?: number;
  extracted_data?: Record<string, unknown>;
  confidence?: number | null;
}

interface DocumentDetail {
  id: string;
  original_text: string;
  source_filename: string | null;
  status: string;
  classification_confidence: number | null;
  classification_reasoning: string | null;
  word_count: number;
  document_type_id: string | null;
  extractions: Array<{
    id: string;
    extracted_data: Record<string, unknown>;
    confidence: number | null;
    field_confidences: Record<string, number> | null;
    field_provenance: Record<string, { section: string; text_snippet: string }> | null;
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

export default function ExtractionViewer() {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'keyword' | 'semantic'>('keyword');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  // Document detail with extraction provenance
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);

  // Load all extracted documents by default
  const [allDocs, setAllDocs] = useState<SearchResult[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);

  const fetchAllDocs = useCallback(async () => {
    try {
      setLoadingDocs(true);
      const res = await fetch('/api/documents?status=extracted&limit=1000');
      if (res.ok) {
        const data = await res.json();
        setAllDocs(data.documents || []);
      }
    } catch {
      // ignore, not critical
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => { fetchAllDocs(); }, [fetchAllDocs]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError('');
    setSearched(true);

    try {
      const params = new URLSearchParams({ q: query.trim(), mode });
      const res = await fetch(`/api/search?${params}`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Search failed');
      }
      const data = await res.json();
      setResults(data.results || []);
      setTotal(data.total || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const viewDocument = async (id: string) => {
    try {
      const res = await fetch(`/api/documents/${id}`);
      if (!res.ok) throw new Error('Failed to fetch document');
      setSelectedDoc(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  };

  if (selectedDoc) {
    return (
      <div>
        <button style={{ ...btn, background: '#555', marginBottom: 16 }} onClick={() => setSelectedDoc(null)}>
          Back to results
        </button>

        <div style={card}>
          <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Extraction Detail</h3>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 4 }}>
            Document: {selectedDoc.source_filename || selectedDoc.id}
          </div>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 4 }}>
            Status: {selectedDoc.status}
            {selectedDoc.classification_confidence != null &&
              ` | Classification: ${(selectedDoc.classification_confidence * 100).toFixed(0)}%`
            }
          </div>
          {selectedDoc.classification_reasoning && (
            <div style={{ fontSize: 12, color: '#555', marginBottom: 12 }}>
              Reasoning: {selectedDoc.classification_reasoning}
            </div>
          )}

          {selectedDoc.source_filename && /\.(png|jpg|jpeg)$/i.test(selectedDoc.source_filename) && (
            <div style={{ marginBottom: 12 }}>
              <img
                src={`/api/documents/${selectedDoc.id}/file`}
                alt="Original document"
                style={{ maxWidth: '100%', maxHeight: 400, borderRadius: 4, border: '1px solid #ddd' }}
              />
            </div>
          )}

          {selectedDoc.extractions.length === 0 ? (
            <p style={{ color: '#888' }}>No extractions available for this document.</p>
          ) : (
            selectedDoc.extractions.map(ext => (
              <div key={ext.id} style={{ border: '1px solid #e5e7eb', borderRadius: 4, padding: 12, marginBottom: 12 }}>
                {ext.confidence != null && (
                  <div style={{ fontSize: 13, marginBottom: 8 }}>
                    Overall confidence: <strong>{(ext.confidence * 100).toFixed(0)}%</strong>
                  </div>
                )}

                <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Extracted Fields</h4>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                      <th style={{ textAlign: 'left', padding: '4px 8px' }}>Field</th>
                      <th style={{ textAlign: 'left', padding: '4px 8px' }}>Value</th>
                      <th style={{ textAlign: 'left', padding: '4px 8px' }}>Confidence</th>
                      <th style={{ textAlign: 'left', padding: '4px 8px' }}>Provenance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(ext.extracted_data).map(([key, value]) => (
                      <tr key={key} style={{ borderBottom: '1px solid #f3f4f6' }}>
                        <td style={{ padding: '6px 8px', fontWeight: 600 }}>{key}</td>
                        <td style={{ padding: '6px 8px' }}>
                          {typeof value === 'object'
                            ? <pre style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap' }}>{JSON.stringify(value, null, 2)}</pre>
                            : String(value ?? '--')
                          }
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          {ext.field_confidences?.[key] != null
                            ? `${(ext.field_confidences[key] * 100).toFixed(0)}%`
                            : '--'
                          }
                        </td>
                        <td style={{ padding: '6px 8px', fontSize: 12, color: '#555' }}>
                          {ext.field_provenance?.[key]
                            ? (
                              <span>
                                <em>[{ext.field_provenance[key].section}]</em>{' '}
                                "{ext.field_provenance[key].text_snippet}"
                              </span>
                            )
                            : '--'
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {ext.extraction_notes && (
                  <div style={{ marginTop: 8, padding: 8, background: '#fffbeb', borderRadius: 4, fontSize: 12, color: '#92400e' }}>
                    Notes: {ext.extraction_notes}
                  </div>
                )}
              </div>
            ))
          )}

          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Original Text</summary>
            <pre style={{ fontSize: 12, background: '#f5f5f5', padding: 10, borderRadius: 4, whiteSpace: 'pre-wrap', maxHeight: 300, overflow: 'auto' }}>
              {selectedDoc.original_text}
            </pre>
          </details>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ margin: '0 0 16px', fontSize: 20 }}>Search & View Extractions</h2>

      {error && (
        <div style={{ padding: 10, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 4, marginBottom: 12, color: '#b91c1c', fontSize: 13 }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        <input
          style={{ ...input, flex: 1 }}
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search documents..."
        />
        <select
          style={{ ...input, width: 120 }}
          value={mode}
          onChange={e => setMode(e.target.value as 'keyword' | 'semantic')}
        >
          <option value="keyword">Keyword</option>
          <option value="semantic">Semantic</option>
        </select>
        <button type="submit" style={btn} disabled={searching}>
          {searching ? 'Searching...' : 'Search'}
        </button>
      </form>

      {/* Search results */}
      {searched && (
        <div style={{ marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>
            Search Results ({total} found)
          </h3>

          {results.length === 0 ? (
            <p style={{ color: '#888' }}>No results found.</p>
          ) : (
            results.map(r => {
              const docId = r.document_id || r.id;
              return (
                <div key={r.id} style={{ ...card, cursor: 'pointer' }} onClick={() => viewDocument(docId)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 14, fontWeight: 500 }}>
                      {r.source_filename || docId.slice(0, 12) + '...'}
                    </span>
                    {r.rank != null && (
                      <span style={{ fontSize: 11, color: '#888' }}>rank: {r.rank.toFixed(4)}</span>
                    )}
                    {r.similarity != null && (
                      <span style={{ fontSize: 11, color: '#888' }}>similarity: {(r.similarity * 100).toFixed(1)}%</span>
                    )}
                  </div>
                  {r.extracted_data && (
                    <pre style={{ fontSize: 11, background: '#f5f5f5', padding: 8, borderRadius: 4, margin: '8px 0 0', whiteSpace: 'pre-wrap', maxHeight: 120, overflow: 'auto' }}>
                      {JSON.stringify(r.extracted_data, null, 2)}
                    </pre>
                  )}
                  {r.word_count != null && (
                    <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
                      {r.word_count} words
                      {r.status && ` | ${r.status}`}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* All extracted documents */}
      {!searched && (
        <div>
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Extracted Documents</h3>

          {loadingDocs ? (
            <p style={{ color: '#888' }}>Loading...</p>
          ) : allDocs.length === 0 ? (
            <p style={{ color: '#888' }}>No extracted documents yet. Submit a document first.</p>
          ) : (
            allDocs.map(doc => (
              <div key={doc.id} style={{ ...card, cursor: 'pointer' }} onClick={() => viewDocument(doc.id)}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>
                    {doc.source_filename || doc.id.slice(0, 12) + '...'}
                  </span>
                  <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 600 }}>extracted</span>
                </div>
                <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
                  {doc.word_count} words
                  {doc.classification_confidence != null && ` | ${(doc.classification_confidence * 100).toFixed(0)}% classified`}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
