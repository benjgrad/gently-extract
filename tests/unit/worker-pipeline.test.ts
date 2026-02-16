import { Pool } from 'pg';
import { ExtractionQueueJob, Document, DocumentType, DocumentTypeExample } from '../../src/types';
import { mockClassificationResponse, mockExtractionResponse } from '../helpers/mock-openai';
import { ExtractionResult } from '../../src/services/extractor';
import { ClassificationResult } from '../../src/services/classifier';

// Mock the AI client
const mockChatJSON = jest.fn();
jest.mock('../../src/ai/client', () => ({
  createAIClient: () => ({ chatJSON: mockChatJSON }),
  estimateTokens: (text: string) => Math.ceil(text.length / 4),
}));

function createMockPool() {
  return {
    query: jest.fn(),
  } as unknown as Pool;
}

const mockDocument: Document = {
  id: 'doc-1',
  original_text: 'INVOICE #INV-001\nFrom: Acme Corp\n\nItem  Qty  Price\nWidget  10  $5.00\n\nTotal: $50.00',
  content_hash: 'abc123',
  source_filename: 'test.txt',
  document_type_id: null,
  classification_confidence: null,
  classification_reasoning: null,
  status: 'pending',
  error_message: null,
  word_count: 20,
  section_count: null,
  has_tables: null,
  language: null,
  created_at: new Date(),
  updated_at: new Date(),
};

const mockDocType: DocumentType = {
  id: 'type-invoice',
  name: 'Invoice',
  description: 'A bill from vendor',
  version: 1,
  is_active: true,
  classification_config: {
    keywords: ['invoice'],
    structural_patterns: [],
    negative_indicators: [],
    expected_sections: [],
  },
  extraction_schema: {
    fields: [
      { name: 'invoice_number', type: 'string', required: true, description: 'Invoice ID' },
      { name: 'vendor_name', type: 'string', required: true, description: 'Vendor' },
      { name: 'total_amount', type: 'number', required: true, description: 'Total' },
    ],
  },
  created_at: new Date(),
  updated_at: new Date(),
};

describe('worker pipeline', () => {
  let processDocument: typeof import('../../src/services/worker').processDocument;

  beforeAll(() => {
    processDocument = require('../../src/services/worker').processDocument;
  });

  beforeEach(() => {
    mockChatJSON.mockReset();
  });

  it('runs full pipeline: profile → classify → extract → store', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    // 1. Fetch document
    query.mockResolvedValueOnce({ rows: [mockDocument] });

    // 2. Update document with profile data
    query.mockResolvedValueOnce({ rows: [] });

    // 3. Fetch active document types for classification
    query.mockResolvedValueOnce({ rows: [mockDocType] });

    // 4. Fetch examples for classification
    query.mockResolvedValueOnce({ rows: [] });

    // Mock classification response
    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: 'type-invoice', confidence: 0.92 }),
    );

    // 5. Update document with classification result
    query.mockResolvedValueOnce({ rows: [] });

    // 6. Fetch document type for extraction (using classified type)
    query.mockResolvedValueOnce({ rows: [mockDocType] });

    // Mock extraction response
    mockChatJSON.mockResolvedValueOnce(
      mockExtractionResponse({
        fields: { invoice_number: 'INV-001', vendor_name: 'Acme Corp', total_amount: 50 },
      }),
    );

    // 7. Insert extraction record
    query.mockResolvedValueOnce({ rows: [{ id: 'ext-1' }] });

    // 8. Insert extracted fields (3 fields)
    query.mockResolvedValueOnce({ rows: [] });
    query.mockResolvedValueOnce({ rows: [] });
    query.mockResolvedValueOnce({ rows: [] });

    // 9. Update document status to extracted
    query.mockResolvedValueOnce({ rows: [] });

    await processDocument(pool, { chatJSON: mockChatJSON } as any, 'doc-1');

    // Verify document was fetched
    expect(query.mock.calls[0][0]).toContain('SELECT');
    expect(query.mock.calls[0][1]).toContain('doc-1');

    // Verify profile was stored
    const profileUpdateSql = query.mock.calls[1][0];
    expect(profileUpdateSql).toContain('section_count');
    expect(profileUpdateSql).toContain('has_tables');

    // Verify classification LLM was called
    expect(mockChatJSON).toHaveBeenCalledTimes(2); // classify + extract

    // Verify final status update to 'extracted'
    const lastCall = query.mock.calls[query.mock.calls.length - 1];
    expect(lastCall[0]).toContain('status');
    expect(lastCall[1]).toContain('extracted');
  });

  it('marks document as failed on classification error', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    // Fetch document
    query.mockResolvedValueOnce({ rows: [mockDocument] });
    // Update profile
    query.mockResolvedValueOnce({ rows: [] });
    // Fetch document types
    query.mockResolvedValueOnce({ rows: [mockDocType] });
    // Fetch examples
    query.mockResolvedValueOnce({ rows: [] });

    // Classification fails
    mockChatJSON.mockRejectedValueOnce(new Error('OpenAI error'));

    // Update document status to failed
    query.mockResolvedValueOnce({ rows: [] });

    await expect(
      processDocument(pool, { chatJSON: mockChatJSON } as any, 'doc-1'),
    ).rejects.toThrow('OpenAI error');
  });

  it('skips extraction when classification confidence is low', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    // Fetch document
    query.mockResolvedValueOnce({ rows: [mockDocument] });
    // Update profile
    query.mockResolvedValueOnce({ rows: [] });
    // Fetch document types
    query.mockResolvedValueOnce({ rows: [mockDocType] });
    // Fetch examples
    query.mockResolvedValueOnce({ rows: [] });

    // Low confidence classification
    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ confidence: 0.3, type_name: 'unknown', document_type_id: null }),
    );

    // Update document with classification (unknown)
    query.mockResolvedValueOnce({ rows: [] });
    // Update document status to classified (not extracted since unknown)
    query.mockResolvedValueOnce({ rows: [] });

    await processDocument(pool, { chatJSON: mockChatJSON } as any, 'doc-1');

    // Only one LLM call (classification, no extraction)
    expect(mockChatJSON).toHaveBeenCalledTimes(1);
  });
});
