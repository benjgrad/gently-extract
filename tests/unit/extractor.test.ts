import { DocumentType, ClassificationConfig, ExtractionSchema, FieldDefinition } from '../../src/types';
import { mockExtractionResponse } from '../helpers/mock-openai';

const mockChatJSON = jest.fn();
jest.mock('../../src/ai/client', () => ({
  createAIClient: () => ({ chatJSON: mockChatJSON }),
  estimateTokens: (text: string) => Math.ceil(text.length / 4),
}));

function makeInvoiceType(): DocumentType {
  const classConfig: ClassificationConfig = {
    keywords: ['invoice'],
    structural_patterns: [],
    negative_indicators: [],
    expected_sections: [],
  };
  const extractSchema: ExtractionSchema = {
    fields: [
      { name: 'invoice_number', type: 'string', required: true, description: 'Unique invoice identifier' },
      { name: 'vendor_name', type: 'string', required: true, description: 'Name of vendor' },
      { name: 'total_amount', type: 'number', required: true, description: 'Total amount due' },
      {
        name: 'line_items',
        type: 'array',
        required: true,
        description: 'List of items billed',
        items: {
          fields: [
            { name: 'description', type: 'string', required: true, description: 'Item description' },
            { name: 'quantity', type: 'number', required: true, description: 'Number of units' },
            { name: 'unit_price', type: 'number', required: true, description: 'Price per unit' },
            { name: 'amount', type: 'number', required: true, description: 'Line total' },
          ],
        },
      },
      { name: 'due_date', type: 'date', required: false, description: 'Payment due date' },
      { name: 'currency', type: 'string', required: false, description: 'Currency code' },
    ],
  };
  return {
    id: 'type-invoice',
    name: 'Invoice',
    description: 'A bill from a vendor',
    version: 1,
    is_active: true,
    classification_config: classConfig,
    extraction_schema: extractSchema,
    created_at: new Date(),
    updated_at: new Date(),
  };
}

describe('extractor', () => {
  let buildExtractionPrompt: typeof import('../../src/ai/prompts/extract').buildExtractionPrompt;
  let extract: typeof import('../../src/services/extractor').extract;

  beforeAll(() => {
    buildExtractionPrompt = require('../../src/ai/prompts/extract').buildExtractionPrompt;
    extract = require('../../src/services/extractor').extract;
  });

  beforeEach(() => {
    mockChatJSON.mockReset();
  });

  describe('buildExtractionPrompt', () => {
    it('includes all field definitions with types and descriptions', () => {
      const type = makeInvoiceType();
      const prompt = buildExtractionPrompt(type);

      expect(prompt.system).toContain('invoice_number');
      expect(prompt.system).toContain('string');
      expect(prompt.system).toContain('REQUIRED');
      expect(prompt.system).toContain('vendor_name');
      expect(prompt.system).toContain('total_amount');
      expect(prompt.system).toContain('number');
    });

    it('includes document type name in prompt', () => {
      const type = makeInvoiceType();
      const prompt = buildExtractionPrompt(type);

      expect(prompt.system).toContain('Invoice');
    });

    it('handles nested array fields (line_items with sub-fields)', () => {
      const type = makeInvoiceType();
      const prompt = buildExtractionPrompt(type);

      expect(prompt.system).toContain('line_items');
      expect(prompt.system).toContain('array');
      expect(prompt.system).toContain('description');
      expect(prompt.system).toContain('quantity');
      expect(prompt.system).toContain('unit_price');
    });

    it('marks optional fields as optional', () => {
      const type = makeInvoiceType();
      const prompt = buildExtractionPrompt(type);

      // due_date and currency are optional
      expect(prompt.system).toContain('optional');
    });

    it('includes provenance instructions', () => {
      const type = makeInvoiceType();
      const prompt = buildExtractionPrompt(type);

      expect(prompt.system).toContain('provenance');
    });
  });

  describe('extract', () => {
    it('parses extraction response with fields and confidences', async () => {
      const response = mockExtractionResponse();
      mockChatJSON.mockResolvedValueOnce(response);

      const type = makeInvoiceType();
      const result = await extract(
        { chatJSON: mockChatJSON } as any,
        'Invoice document text...',
        type,
      );

      expect(result.fields).toHaveProperty('invoice_number', 'INV-2024-001');
      expect(result.fields).toHaveProperty('vendor_name', 'Acme Corp');
      expect(result.field_confidences).toHaveProperty('invoice_number', 0.98);
    });

    it('includes field provenance', async () => {
      const response = mockExtractionResponse();
      mockChatJSON.mockResolvedValueOnce(response);

      const type = makeInvoiceType();
      const result = await extract(
        { chatJSON: mockChatJSON } as any,
        'Invoice text',
        type,
      );

      expect(result.field_provenance).toHaveProperty('invoice_number');
      expect(result.field_provenance!.invoice_number.section).toBe('header');
      expect(result.field_provenance!.invoice_number.text_snippet).toContain('INV-2024-001');
    });

    it('validates required fields and notes missing ones', async () => {
      const response = mockExtractionResponse({
        fields: { vendor_name: 'Acme', total_amount: 100 },
        extraction_notes: '',
      });
      mockChatJSON.mockResolvedValueOnce(response);

      const type = makeInvoiceType();
      const result = await extract(
        { chatJSON: mockChatJSON } as any,
        'Partial document',
        type,
      );

      // invoice_number is required but missing — should be noted
      expect(result.extraction_notes).toContain('invoice_number');
    });

    it('marks missing fields as null in output', async () => {
      const response = mockExtractionResponse({
        fields: { vendor_name: 'Acme' },
      });
      mockChatJSON.mockResolvedValueOnce(response);

      const type = makeInvoiceType();
      const result = await extract(
        { chatJSON: mockChatJSON } as any,
        'Minimal document',
        type,
      );

      expect(result.fields.invoice_number).toBeNull();
      expect(result.fields.total_amount).toBeNull();
    });

    it('passes document text as user prompt', async () => {
      mockChatJSON.mockResolvedValueOnce(mockExtractionResponse());

      const type = makeInvoiceType();
      await extract(
        { chatJSON: mockChatJSON } as any,
        'My invoice content here',
        type,
      );

      const userPrompt = mockChatJSON.mock.calls[0][1];
      expect(userPrompt).toContain('My invoice content here');
    });
  });
});
