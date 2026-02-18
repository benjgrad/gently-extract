import { Pool } from 'pg';
import { ExtractionQueueJob, Document, DocumentType, DocumentTypeExample } from '../../src/types';
import { mockClassificationResponse, mockExtractionResponse } from '../helpers/mock-openai';
import { ExtractionResult } from '../../src/services/extractor';
import { ClassificationResult } from '../../src/services/classifier';

// Mock the AI client
const mockChatJSON = jest.fn();
jest.mock('../../src/ai/client', () => ({
  createAIClient: () => ({ chatJSON: mockChatJSON, vision: jest.fn() }),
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
  review_instructions: null,
  status: 'pending',
  error_message: null,
  word_count: 20,
  section_count: null,
  has_tables: null,
  language: null,
  original_file_path: null,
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

describe('storeExtractionResults', () => {
  let storeExtractionResults: typeof import('../../src/services/worker').storeExtractionResults;

  beforeAll(() => {
    storeExtractionResults = require('../../src/services/worker').storeExtractionResults;
  });

  it('inserts extraction record and returns extractionId', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    query.mockResolvedValueOnce({ rows: [{ id: 'ext-1' }] }); // INSERT extraction
    query.mockResolvedValueOnce({ rows: [] }); // INSERT extracted_fields (1 field)

    const result = await storeExtractionResults({
      pool,
      documentId: 'doc-1',
      docType: mockDocType,
      extraction: {
        fields: { invoice_number: 'INV-001' },
        field_confidences: { invoice_number: 0.9 },
        field_provenance: null,
        extraction_notes: '',
      },
      classificationConfidence: 0.92,
      originalText: 'test text',
    });

    expect(result).toBe('ext-1');
    expect(query.mock.calls[0][0]).toContain('INSERT INTO extractions');
  });

  it('inserts flattened fields for each schema field', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    query.mockResolvedValueOnce({ rows: [{ id: 'ext-1' }] });
    query.mockResolvedValueOnce({ rows: [] }); // field 1
    query.mockResolvedValueOnce({ rows: [] }); // field 2
    query.mockResolvedValueOnce({ rows: [] }); // field 3

    await storeExtractionResults({
      pool,
      documentId: 'doc-1',
      docType: mockDocType,
      extraction: {
        fields: { invoice_number: 'INV-001', vendor_name: 'Acme', total_amount: 50 },
        field_confidences: { invoice_number: 0.9, vendor_name: 0.8, total_amount: 0.95 },
        field_provenance: null,
        extraction_notes: '',
      },
      classificationConfidence: 0.92,
      originalText: 'test text',
    });

    const insertFieldCalls = query.mock.calls.filter(
      (call: any[]) => typeof call[0] === 'string' && call[0].includes('INSERT INTO extracted_fields'),
    );
    expect(insertFieldCalls).toHaveLength(3);
  });

  it('generates embedding when embedder is provided', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    query.mockResolvedValueOnce({ rows: [{ id: 'ext-1' }] });
    query.mockResolvedValueOnce({ rows: [] }); // 1 field
    query.mockResolvedValueOnce({ rows: [] }); // embedding update

    const mockEmbedder = { embed: jest.fn().mockResolvedValue([0.1, 0.2, 0.3]) };

    await storeExtractionResults({
      pool,
      documentId: 'doc-1',
      docType: mockDocType,
      extraction: {
        fields: { invoice_number: 'INV-001' },
        field_confidences: { invoice_number: 0.9 },
        field_provenance: null,
        extraction_notes: '',
      },
      classificationConfidence: 0.92,
      embedder: mockEmbedder as any,
      originalText: 'test text',
    });

    expect(mockEmbedder.embed).toHaveBeenCalled();
    const embeddingCall = query.mock.calls.find(
      (call: any[]) => typeof call[0] === 'string' && call[0].includes('embedding'),
    );
    expect(embeddingCall).toBeDefined();
  });

  it('skips embedding when embedder is not provided', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    query.mockResolvedValueOnce({ rows: [{ id: 'ext-1' }] });
    query.mockResolvedValueOnce({ rows: [] }); // 1 field

    await storeExtractionResults({
      pool,
      documentId: 'doc-1',
      docType: mockDocType,
      extraction: {
        fields: { invoice_number: 'INV-001' },
        field_confidences: { invoice_number: 0.9 },
        field_provenance: null,
        extraction_notes: '',
      },
      classificationConfidence: 0.92,
      originalText: 'test text',
    });

    const embeddingCall = query.mock.calls.find(
      (call: any[]) => typeof call[0] === 'string' && call[0].includes('embedding'),
    );
    expect(embeddingCall).toBeUndefined();
  });
});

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

  it('passes review instructions through to classification and extraction', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    const docWithInstructions = {
      ...mockDocument,
      review_instructions: 'This is definitely an invoice from Acme',
    };

    // 1. Fetch document (with review instructions)
    query.mockResolvedValueOnce({ rows: [docWithInstructions] });
    // 2. Update profile
    query.mockResolvedValueOnce({ rows: [] });
    // 3. Fetch document types
    query.mockResolvedValueOnce({ rows: [mockDocType] });
    // 4. Fetch examples
    query.mockResolvedValueOnce({ rows: [] });

    // Mock classification response
    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: 'type-invoice', confidence: 0.95 }),
    );

    // 5. Update classification
    query.mockResolvedValueOnce({ rows: [] });
    // 6. Fetch document type for extraction
    query.mockResolvedValueOnce({ rows: [mockDocType] });

    // Mock extraction response
    mockChatJSON.mockResolvedValueOnce(
      mockExtractionResponse({
        fields: { invoice_number: 'INV-001', vendor_name: 'Acme Corp', total_amount: 50 },
      }),
    );

    // 7. Insert extraction
    query.mockResolvedValueOnce({ rows: [{ id: 'ext-1' }] });
    // 8. Insert extracted fields (3)
    query.mockResolvedValueOnce({ rows: [] });
    query.mockResolvedValueOnce({ rows: [] });
    query.mockResolvedValueOnce({ rows: [] });
    // 9. Update document status
    query.mockResolvedValueOnce({ rows: [] });

    await processDocument(pool, { chatJSON: mockChatJSON } as any, 'doc-1');

    // Verify classification prompt includes review instructions
    const classifySystemPrompt = mockChatJSON.mock.calls[0][0];
    expect(classifySystemPrompt).toContain('User Review Instructions');
    expect(classifySystemPrompt).toContain('This is definitely an invoice from Acme');

    // Verify extraction prompt includes review instructions
    const extractSystemPrompt = mockChatJSON.mock.calls[1][0];
    expect(extractSystemPrompt).toContain('User Review Instructions');
    expect(extractSystemPrompt).toContain('This is definitely an invoice from Acme');
  });

  it('flattens array fields into dotted extracted_fields rows', async () => {
    const pool = createMockPool();
    const query = pool.query as jest.Mock;

    const docTypeWithArray: DocumentType = {
      ...mockDocType,
      extraction_schema: {
        fields: [
          { name: 'merchant_name', type: 'string', required: true, description: 'Merchant' },
          {
            name: 'items',
            type: 'array',
            required: true,
            description: 'Items',
            items: {
              fields: [
                { name: 'description', type: 'string', required: true, description: '' },
                { name: 'price', type: 'number', required: true, description: '' },
              ],
            },
          },
        ],
      },
    };

    // 1. Fetch document
    query.mockResolvedValueOnce({ rows: [mockDocument] });
    // 2. Update profile
    query.mockResolvedValueOnce({ rows: [] });
    // 3. Fetch document types
    query.mockResolvedValueOnce({ rows: [docTypeWithArray] });
    // 4. Fetch examples
    query.mockResolvedValueOnce({ rows: [] });

    mockChatJSON.mockResolvedValueOnce(
      mockClassificationResponse({ document_type_id: 'type-invoice', confidence: 0.92 }),
    );

    // 5. Update classification
    query.mockResolvedValueOnce({ rows: [] });
    // 6. Fetch document type for extraction
    query.mockResolvedValueOnce({ rows: [docTypeWithArray] });

    mockChatJSON.mockResolvedValueOnce(
      mockExtractionResponse({
        fields: {
          merchant_name: 'Corner Hardware',
          items: [
            { description: 'Screwdriver', price: 7.98 },
            { description: 'Duct tape', price: 5.49 },
          ],
        },
      }),
    );

    // 7. Insert extraction record
    query.mockResolvedValueOnce({ rows: [{ id: 'ext-1' }] });
    // 8. Insert extracted fields: 1 scalar + 2 items * 2 sub-fields = 5 rows
    for (let i = 0; i < 5; i++) {
      query.mockResolvedValueOnce({ rows: [] });
    }
    // 9. Update document status
    query.mockResolvedValueOnce({ rows: [] });

    await processDocument(pool, { chatJSON: mockChatJSON } as any, 'doc-1');

    // Find all INSERT INTO extracted_fields calls
    const insertCalls = query.mock.calls.filter(
      (call: any[]) => typeof call[0] === 'string' && call[0].includes('INSERT INTO extracted_fields'),
    );

    expect(insertCalls).toHaveLength(5);

    // Verify dotted notation field names
    const fieldNames = insertCalls.map((call: any[]) => call[1][2]);
    expect(fieldNames).toContain('merchant_name');
    expect(fieldNames).toContain('items.0.description');
    expect(fieldNames).toContain('items.0.price');
    expect(fieldNames).toContain('items.1.description');
    expect(fieldNames).toContain('items.1.price');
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
