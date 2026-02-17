import { useState, useEffect, useCallback } from 'react';

interface FieldDef {
  name: string;
  type: string;
  required: boolean;
  description: string;
  items?: { fields: FieldDef[] };
}

interface DocumentType {
  id: string;
  name: string;
  description: string;
  version: number;
  classification_config: {
    keywords: string[];
    structural_patterns: string[];
    negative_indicators: string[];
    expected_sections: string[];
  };
  extraction_schema: { fields: FieldDef[] };
  created_at: string;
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

const label: React.CSSProperties = {
  display: 'block',
  fontSize: 13,
  fontWeight: 600,
  marginBottom: 4,
  marginTop: 12,
};

const hint: React.CSSProperties = {
  fontSize: 11,
  color: '#888',
  marginBottom: 4,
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

const btnSmall: React.CSSProperties = {
  ...btn,
  padding: '4px 10px',
  fontSize: 12,
  background: '#555',
};

const btnDanger: React.CSSProperties = {
  ...btnSmall,
  background: '#dc2626',
};

export default function SchemaBuilder() {
  const [schemas, setSchemas] = useState<DocumentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [keywords, setKeywords] = useState('');
  const [structuralPatterns, setStructuralPatterns] = useState('');
  const [negativeIndicators, setNegativeIndicators] = useState('');
  const [expectedSections, setExpectedSections] = useState('');
  const [fields, setFields] = useState<FieldDef[]>([
    { name: '', type: 'string', required: true, description: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const fetchSchemas = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/schemas');
      if (!res.ok) throw new Error('Failed to fetch schemas');
      setSchemas(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSchemas(); }, [fetchSchemas]);

  const addField = () => {
    setFields([...fields, { name: '', type: 'string', required: false, description: '' }]);
  };

  const removeField = (idx: number) => {
    setFields(fields.filter((_, i) => i !== idx));
  };

  const updateField = (idx: number, key: keyof FieldDef, value: string | boolean) => {
    setFields(fields.map((f, i) => {
      if (i !== idx) return f;
      const updated = { ...f, [key]: value };
      if (key === 'type' && value === 'array' && !f.items) {
        updated.items = { fields: [{ name: '', type: 'string', required: true, description: '' }] };
      }
      if (key === 'type' && value !== 'array') {
        delete updated.items;
      }
      return updated;
    }));
  };

  const addSubField = (fieldIdx: number) => {
    setFields(fields.map((f, i) => {
      if (i !== fieldIdx) return f;
      return {
        ...f,
        items: {
          fields: [...(f.items?.fields || []), { name: '', type: 'string', required: false, description: '' }],
        },
      };
    }));
  };

  const removeSubField = (fieldIdx: number, subIdx: number) => {
    setFields(fields.map((f, i) => {
      if (i !== fieldIdx || !f.items) return f;
      return {
        ...f,
        items: { fields: f.items.fields.filter((_, si) => si !== subIdx) },
      };
    }));
  };

  const updateSubField = (fieldIdx: number, subIdx: number, key: keyof FieldDef, value: string | boolean) => {
    setFields(fields.map((f, i) => {
      if (i !== fieldIdx || !f.items) return f;
      return {
        ...f,
        items: {
          fields: f.items.fields.map((sf, si) =>
            si === subIdx ? { ...sf, [key]: value } : sf
          ),
        },
      };
    }));
  };

  const splitLines = (s: string): string[] =>
    s.split('\n').map(l => l.trim()).filter(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const body = {
        name: name.trim(),
        description: description.trim(),
        classification_config: {
          keywords: splitLines(keywords),
          structural_patterns: splitLines(structuralPatterns),
          negative_indicators: splitLines(negativeIndicators),
          expected_sections: splitLines(expectedSections),
        },
        extraction_schema: {
          fields: fields
            .filter(f => f.name.trim())
            .map(f => {
              const field: Record<string, unknown> = {
                name: f.name.trim(),
                type: f.type,
                required: f.required,
                description: f.description.trim(),
              };
              if (f.type === 'array' && f.items) {
                field.items = {
                  fields: f.items.fields.filter(sf => sf.name.trim()),
                };
              }
              return field;
            }),
        },
      };

      const res = await fetch('/api/schemas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create schema');
      }

      // Reset form
      setName('');
      setDescription('');
      setKeywords('');
      setStructuralPatterns('');
      setNegativeIndicators('');
      setExpectedSections('');
      setFields([{ name: '', type: 'string', required: true, description: '' }]);
      setShowForm(false);
      fetchSchemas();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setSubmitting(false);
    }
  };

  const formatFieldLabel = (f: FieldDef): string => {
    let text = `${f.name} (${f.type}${f.required ? ', req' : ''})`;
    if (f.type === 'array' && f.items?.fields?.length) {
      text += ` [${f.items.fields.map(sf => sf.name).join(', ')}]`;
    }
    return text;
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 20 }}>Document Types</h2>
        <button style={btn} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New Type'}
        </button>
      </div>

      {error && (
        <div style={{ padding: 10, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 4, marginBottom: 12, color: '#b91c1c', fontSize: 13 }}>
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} style={{ ...card, background: '#fff', border: '1px solid #bfdbfe' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Create Document Type</h3>

          <span style={label}>Name</span>
          <input style={input} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Invoice, Purchase Order, Receipt" required />

          <span style={label}>Description</span>
          <input style={input} value={description} onChange={e => setDescription(e.target.value)} placeholder="A bill issued by a vendor requesting payment for goods or services" required />

          <span style={label}>Keywords</span>
          <div style={hint}>
            Words or phrases that strongly indicate this document type. One per line.
            Use terms that appear frequently in this type but rarely in others.
          </div>
          <textarea style={{ ...input, height: 60 }} value={keywords} onChange={e => setKeywords(e.target.value)}
            placeholder={"invoice\nbill to\namount due\npayment terms\nremittance"} />

          <span style={label}>Structural Patterns</span>
          <div style={hint}>
            Describe the visual or structural layout that distinguishes this document type.
            Think about what makes it look different from similar documents. One per line.
          </div>
          <textarea style={{ ...input, height: 60 }} value={structuralPatterns} onChange={e => setStructuralPatterns(e.target.value)}
            placeholder={"Contains a table of line items with quantities and prices\nHas vendor info and invoice number header\nIncludes payment terms and due date"} />

          <span style={label}>Negative Indicators</span>
          <div style={hint}>
            Words or patterns that mean this is NOT this document type, even if some keywords match.
            Helps distinguish similar types (e.g., invoice vs. purchase order). One per line.
          </div>
          <textarea style={{ ...input, height: 48 }} value={negativeIndicators} onChange={e => setNegativeIndicators(e.target.value)}
            placeholder={"purchase order\nPO number\nship to address\nrequisition"} />

          <span style={label}>Expected Sections</span>
          <div style={hint}>
            Logical sections this document type typically contains. Use short snake_case identifiers.
            The AI checks whether the document has these sections during classification.
          </div>
          <textarea style={{ ...input, height: 48 }} value={expectedSections} onChange={e => setExpectedSections(e.target.value)}
            placeholder={"vendor_info\nbilling_info\nline_items\ntotals\npayment_info"} />

          <div style={{ marginTop: 16, marginBottom: 8 }}>
            <span style={{ ...label, marginTop: 0 }}>Extraction Schema Fields</span>
            <div style={hint}>
              Define the fields to extract from documents of this type.
              Use "array" for repeating items (e.g., line items on an invoice).
            </div>
          </div>

          {fields.map((f, i) => (
            <div key={i}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center' }}>
                <input style={{ ...input, flex: 2 }} placeholder="Field name" value={f.name}
                  onChange={e => updateField(i, 'name', e.target.value)} />
                <select style={{ ...input, flex: 1 }} value={f.type}
                  onChange={e => updateField(i, 'type', e.target.value)}>
                  <option value="string">string</option>
                  <option value="number">number</option>
                  <option value="date">date</option>
                  <option value="boolean">boolean</option>
                  <option value="array">array</option>
                </select>
                <label style={{ fontSize: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" checked={f.required}
                    onChange={e => updateField(i, 'required', e.target.checked)} />
                  Req
                </label>
                <input style={{ ...input, flex: 3 }} placeholder="Description" value={f.description}
                  onChange={e => updateField(i, 'description', e.target.value)} />
                <button type="button" style={btnDanger} onClick={() => removeField(i)}>X</button>
              </div>

              {f.type === 'array' && (
                <div style={{ marginLeft: 32, marginBottom: 8, padding: 12, background: '#f0f4ff', borderRadius: 4, borderLeft: '3px solid #2563eb' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#1e40af' }}>
                    Array item fields:
                  </span>
                  {(f.items?.fields || []).map((sf, si) => (
                    <div key={si} style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                      <input style={{ ...input, flex: 2 }} placeholder="Sub-field name"
                        value={sf.name}
                        onChange={e => updateSubField(i, si, 'name', e.target.value)} />
                      <select style={{ ...input, flex: 1 }} value={sf.type}
                        onChange={e => updateSubField(i, si, 'type', e.target.value)}>
                        <option value="string">string</option>
                        <option value="number">number</option>
                        <option value="date">date</option>
                        <option value="boolean">boolean</option>
                      </select>
                      <label style={{ fontSize: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <input type="checkbox" checked={sf.required}
                          onChange={e => updateSubField(i, si, 'required', e.target.checked)} />
                        Req
                      </label>
                      <input style={{ ...input, flex: 3 }} placeholder="Description"
                        value={sf.description}
                        onChange={e => updateSubField(i, si, 'description', e.target.value)} />
                      <button type="button" style={btnDanger} onClick={() => removeSubField(i, si)}>X</button>
                    </div>
                  ))}
                  <button type="button" style={{ ...btnSmall, marginTop: 6 }} onClick={() => addSubField(i)}>
                    + Sub-field
                  </button>
                </div>
              )}
            </div>
          ))}

          <button type="button" style={{ ...btnSmall, marginTop: 4 }} onClick={addField}>+ Field</button>

          <div style={{ marginTop: 16 }}>
            <button type="submit" style={btn} disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Document Type'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p style={{ color: '#888' }}>Loading schemas...</p>
      ) : schemas.length === 0 ? (
        <p style={{ color: '#888' }}>No document types defined yet.</p>
      ) : (
        schemas.map(s => (
          <div key={s.id} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>{s.name}</h3>
              <span style={{ fontSize: 12, color: '#888' }}>v{s.version}</span>
            </div>
            <p style={{ margin: '4px 0 8px', fontSize: 13, color: '#555' }}>{s.description}</p>

            {s.classification_config?.keywords?.length > 0 && (
              <div style={{ marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Keywords: </span>
                <span style={{ fontSize: 12, color: '#555' }}>{s.classification_config.keywords.join(', ')}</span>
              </div>
            )}

            <div>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Fields: </span>
              <span style={{ fontSize: 12, color: '#555' }}>
                {s.extraction_schema?.fields?.map(f => formatFieldLabel(f)).join(', ') || 'none'}
              </span>
            </div>

            <div style={{ fontSize: 11, color: '#aaa', marginTop: 6 }}>
              ID: {s.id} | Created: {new Date(s.created_at).toLocaleString()}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
