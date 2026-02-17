import { useState } from 'react';
import SchemaBuilder from './components/SchemaBuilder';
import DocumentUploader from './components/DocumentUploader';
import ReviewQueue from './components/ReviewQueue';
import ExtractionViewer from './components/ExtractionViewer';

type Tab = 'schemas' | 'documents' | 'review' | 'extractions';

const tabStyle = (active: boolean): React.CSSProperties => ({
  padding: '10px 24px',
  cursor: 'pointer',
  border: 'none',
  borderBottom: active ? '3px solid #2563eb' : '3px solid transparent',
  background: 'none',
  fontWeight: active ? 700 : 400,
  fontSize: 15,
  color: active ? '#2563eb' : '#555',
});

export default function App() {
  const [tab, setTab] = useState<Tab>('schemas');

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '20px 16px', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>Gently Extract</h1>
      <p style={{ margin: '0 0 20px', color: '#666', fontSize: 14 }}>
        Schema-driven document extraction service
      </p>

      <nav style={{ borderBottom: '1px solid #ddd', marginBottom: 24 }}>
        <button style={tabStyle(tab === 'schemas')} onClick={() => setTab('schemas')}>
          Schema Builder
        </button>
        <button style={tabStyle(tab === 'documents')} onClick={() => setTab('documents')}>
          Documents
        </button>
        <button style={tabStyle(tab === 'review')} onClick={() => setTab('review')}>
          Review
        </button>
        <button style={tabStyle(tab === 'extractions')} onClick={() => setTab('extractions')}>
          Extractions
        </button>
      </nav>

      {tab === 'schemas' && <SchemaBuilder />}
      {tab === 'documents' && <DocumentUploader />}
      {tab === 'review' && <ReviewQueue />}
      {tab === 'extractions' && <ExtractionViewer />}
    </div>
  );
}
