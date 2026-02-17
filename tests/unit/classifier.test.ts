import { DocumentType, DocumentTypeExample, ClassificationConfig, ExtractionSchema } from '../../src/types';
import { DocumentProfile } from '../../src/services/profiler';
import { mockClassificationResponse } from '../helpers/mock-openai';

// Mock the AI client
const mockChatJSON = jest.fn();
jest.mock('../../src/ai/client', () => ({
  createAIClient: () => ({ chatJSON: mockChatJSON }),
  estimateTokens: (text: string) => Math.ceil(text.length / 4),
}));

function makeDocType(overrides: Partial<DocumentType> = {}): DocumentType {
  const classConfig: ClassificationConfig = {
    keywords: ['invoice', 'bill to', 'amount due'],
    structural_patterns: ['contains line items table'],
    negative_indicators: ['purchase order', 'PO number'],
    expected_sections: ['vendor_info', 'line_items', 'totals'],
  };
  const extractSchema: ExtractionSchema = { fields: [] };
  return {
    id: 'type-1',
    name: 'Invoice',
    description: 'A bill from a vendor',
    version: 1,
    is_active: true,
    classification_config: classConfig,
    extraction_schema: extractSchema,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

function makeExample(overrides: Partial<DocumentTypeExample> = {}): DocumentTypeExample {
  return {
    id: 'ex-1',
    document_type_id: 'type-1',
    content: 'INVOICE #INV-001\nFrom: Acme Corp\nTotal: $100.00',
    label: 'positive',
    notes: null,
    created_at: new Date(),
    ...overrides,
  };
}

const defaultProfile: DocumentProfile = {
  section_count: 4,
  has_tables: true,
  word_count: 150,
  language: 'en',
};

describe('classifier', () => {
  let buildClassificationPrompt: typeof import('../../src/ai/prompts/classify').buildClassificationPrompt;
  let classify: typeof import('../../src/services/classifier').classify;

  beforeAll(() => {
    buildClassificationPrompt = require('../../src/ai/prompts/classify').buildClassificationPrompt;
    classify = require('../../src/services/classifier').classify;
  });

  beforeEach(() => {
    mockChatJSON.mockReset();
  });

  describe('buildClassificationPrompt', () => {
    it('includes document type names and descriptions', () => {
      const types = [makeDocType()];
      const prompt = buildClassificationPrompt(types, [], defaultProfile);

      expect(prompt.system).toContain('Invoice');
      expect(prompt.system).toContain('A bill from a vendor');
    });

    it('includes keywords from classification config', () => {
      const types = [makeDocType()];
      const prompt = buildClassificationPrompt(types, [], defaultProfile);

      expect(prompt.system).toContain('invoice');
      expect(prompt.system).toContain('bill to');
    });

    it('includes negative indicators', () => {
      const types = [makeDocType()];
      const prompt = buildClassificationPrompt(types, [], defaultProfile);

      expect(prompt.system).toContain('purchase order');
      expect(prompt.system).toContain('PO number');
    });

    it('includes few-shot examples', () => {
      const types = [makeDocType()];
      const examples = [
        makeExample(),
        makeExample({ id: 'ex-2', content: 'PO #123 Ship To: Warehouse', label: 'negative' }),
      ];
      const prompt = buildClassificationPrompt(types, examples, defaultProfile);

      expect(prompt.system).toContain('INVOICE #INV-001');
      expect(prompt.system).toContain('positive');
      expect(prompt.system).toContain('PO #123');
      expect(prompt.system).toContain('negative');
    });

    it('includes document profile', () => {
      const types = [makeDocType()];
      const prompt = buildClassificationPrompt(types, [], defaultProfile);

      expect(prompt.system).toContain('4');  // section_count
      expect(prompt.system).toContain('yes'); // has_tables
      expect(prompt.system).toContain('150'); // word_count
    });

    it('handles multiple document types', () => {
      const types = [
        makeDocType(),
        makeDocType({
          id: 'type-2',
          name: 'Purchase Order',
          description: 'A request to purchase goods',
          classification_config: {
            keywords: ['purchase order', 'PO', 'ship to'],
            structural_patterns: ['has shipping address'],
            negative_indicators: ['invoice', 'amount due'],
            expected_sections: ['shipping', 'items'],
          },
        }),
      ];
      const prompt = buildClassificationPrompt(types, [], defaultProfile);

      expect(prompt.system).toContain('Invoice');
      expect(prompt.system).toContain('Purchase Order');
    });

    it('handles missing examples gracefully', () => {
      const types = [makeDocType()];
      const prompt = buildClassificationPrompt(types, [], defaultProfile);

      // Should still produce a valid prompt even without examples
      expect(prompt.system).toBeDefined();
      expect(prompt.system.length).toBeGreaterThan(100);
    });

    it('includes review instructions when provided', () => {
      const types = [makeDocType()];
      const prompt = buildClassificationPrompt(types, [], defaultProfile, 'This is an invoice from Acme Corp');

      expect(prompt.system).toContain('User Review Instructions');
      expect(prompt.system).toContain('This is an invoice from Acme Corp');
    });

    it('omits review instructions section when not provided', () => {
      const types = [makeDocType()];
      const prompt = buildClassificationPrompt(types, [], defaultProfile, null);

      expect(prompt.system).not.toContain('User Review Instructions');
    });
  });

  describe('classify', () => {
    it('parses classification response correctly', async () => {
      const response = mockClassificationResponse();
      mockChatJSON.mockResolvedValueOnce(response);

      const result = await classify(
        { chatJSON: mockChatJSON } as any,
        'Some document text',
        [makeDocType()],
        [makeExample()],
        defaultProfile,
      );

      expect(result.document_type_id).toBe('type-uuid-1');
      expect(result.type_name).toBe('Invoice');
      expect(result.confidence).toBe(0.92);
      expect(result.reasoning).toBeDefined();
    });

    it('returns unknown when confidence below threshold', async () => {
      const response = mockClassificationResponse({ confidence: 0.3, type_name: 'Invoice' });
      mockChatJSON.mockResolvedValueOnce(response);

      const result = await classify(
        { chatJSON: mockChatJSON } as any,
        'Ambiguous text',
        [makeDocType()],
        [],
        defaultProfile,
        { confidenceThreshold: 0.7 },
      );

      expect(result.type_name).toBe('unknown');
      expect(result.document_type_id).toBeNull();
      expect(result.confidence).toBe(0.3);
    });

    it('passes document text as user prompt', async () => {
      mockChatJSON.mockResolvedValueOnce(mockClassificationResponse());

      await classify(
        { chatJSON: mockChatJSON } as any,
        'My document content here',
        [makeDocType()],
        [],
        defaultProfile,
      );

      const userPrompt = mockChatJSON.mock.calls[0][1];
      expect(userPrompt).toContain('My document content here');
    });
  });
});
