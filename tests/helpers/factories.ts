import { Pool } from 'pg';
import { Document, DocumentType, ExtractionQueueJob, ClassificationConfig, ExtractionSchema } from '../../src/types';

export function createMockPool(): Pool {
  return { query: jest.fn() } as unknown as Pool;
}

export function buildDocument(overrides: Partial<Document> = {}): Document {
  return {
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
    ...overrides,
  };
}

export function buildDocumentType(overrides: Partial<DocumentType> = {}): DocumentType {
  const classConfig: ClassificationConfig = {
    keywords: ['invoice'],
    structural_patterns: [],
    negative_indicators: [],
    expected_sections: [],
  };

  const schema: ExtractionSchema = {
    fields: [
      { name: 'invoice_number', type: 'string', required: true, description: 'Invoice ID' },
      { name: 'vendor_name', type: 'string', required: true, description: 'Vendor' },
      { name: 'total_amount', type: 'number', required: true, description: 'Total' },
    ],
  };

  return {
    id: 'type-invoice',
    name: 'Invoice',
    description: 'A bill from vendor',
    version: 1,
    is_active: true,
    classification_config: classConfig,
    extraction_schema: schema,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

export function buildQueueJob(overrides: Partial<ExtractionQueueJob> = {}): ExtractionQueueJob {
  return {
    id: 'job-1',
    document_id: 'doc-1',
    status: 'processing',
    priority: 0,
    attempts: 1,
    max_attempts: 3,
    error_message: null,
    created_at: new Date(),
    started_at: new Date(),
    completed_at: null,
    ...overrides,
  };
}
