// src/types/index.ts

// Document Types (Schema Registry)
export interface FieldDefinition {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'array';
  required: boolean;
  description: string;
  items?: { fields: FieldDefinition[] }; // For array types
}

export interface ExtractionSchema {
  fields: FieldDefinition[];
}

export interface ClassificationConfig {
  keywords: string[];
  structural_patterns: string[];
  negative_indicators: string[];
  expected_sections: string[];
}

export interface DocumentType {
  id: string;
  name: string;
  description: string;
  version: number;
  is_active: boolean;
  classification_config: ClassificationConfig;
  extraction_schema: ExtractionSchema;
  created_at: Date;
  updated_at: Date;
}

export interface DocumentTypeExample {
  id: string;
  document_type_id: string;
  content: string;
  label: 'positive' | 'negative';
  notes: string | null;
  created_at: Date;
}

// Documents
export type DocumentStatus = 'pending' | 'processing' | 'classified' | 'extracted' | 'failed';

export interface Document {
  id: string;
  original_text: string;
  content_hash: string;
  source_filename: string | null;
  document_type_id: string | null;
  classification_confidence: number | null;
  classification_reasoning: string | null;
  review_instructions: string | null;
  status: DocumentStatus;
  error_message: string | null;
  word_count: number;
  section_count: number | null;
  has_tables: boolean | null;
  language: string | null;
  original_file_path: string | null;
  created_at: Date;
  updated_at: Date;
}

// Extraction Queue
export type QueueStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface ExtractionQueueJob {
  id: string;
  document_id: string;
  status: QueueStatus;
  priority: number;
  attempts: number;
  max_attempts: number;
  error_message: string | null;
  created_at: Date;
  started_at: Date | null;
  completed_at: Date | null;
}

// Extractions
export interface FieldProvenance {
  section: string;
  text_snippet: string;
}

export interface Extraction {
  id: string;
  document_id: string;
  document_type_id: string;
  schema_version: number;
  extracted_data: Record<string, unknown>;
  confidence: number | null;
  field_confidences: Record<string, number> | null;
  extraction_notes: string | null;
  field_provenance: Record<string, FieldProvenance> | null;
  created_at: Date;
}

export interface ExtractedField {
  id: string;
  extraction_id: string;
  document_id: string;
  field_name: string;
  field_value: string | null;
  field_type: string;
  confidence: number | null;
  source_snippet: string | null;
  created_at: Date;
}

// API Request/Response types
export interface IngestionRequest {
  text: string;
  source_filename?: string;
  original_file_path?: string;
}

export interface IngestionResponse {
  id: string;
  status: DocumentStatus;
  is_duplicate: boolean;
}

export interface SearchQuery {
  q: string;
  mode?: 'keyword' | 'semantic' | 'hybrid';
  type?: string;
  limit?: number;
  offset?: number;
}

export interface StructuredQuery {
  type: string;
  field: string;
  value?: string;
  gt?: number;
  lt?: number;
  limit?: number;
  offset?: number;
}
