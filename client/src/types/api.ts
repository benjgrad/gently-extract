export interface FieldDefinition {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'array';
  required: boolean;
  description: string;
  items?: { fields: FieldDefinition[] };
}

export interface ClassificationConfig {
  keywords: string[];
  structural_patterns: string[];
  negative_indicators: string[];
  expected_sections: string[];
}

export interface ExtractionSchema {
  fields: FieldDefinition[];
}

export interface DocumentType {
  id: string;
  name: string;
  description: string;
  version: number;
  is_active: boolean;
  classification_config: ClassificationConfig;
  extraction_schema: ExtractionSchema;
  created_at: string;
  updated_at: string;
}

export interface DocumentTypeExample {
  id: string;
  document_type_id: string;
  content: string;
  label: 'positive' | 'negative';
  notes: string | null;
  created_at: string;
}

export type DocumentStatus = 'pending' | 'processing' | 'classified' | 'extracted' | 'failed';

export interface DocumentSummary {
  id: string;
  content_hash: string;
  source_filename: string | null;
  document_type_id: string | null;
  classification_confidence: number | null;
  status: DocumentStatus;
  word_count: number;
  created_at: string;
  updated_at: string;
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
  field_provenance: Record<string, { section: string; text_snippet: string }> | null;
  created_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  original_text: string;
  classification_reasoning: string | null;
  review_instructions: string | null;
  error_message: string | null;
  section_count: number | null;
  has_tables: boolean | null;
  language: string | null;
  original_file_path: string | null;
  extractions: Extraction[];
}

export interface KeywordSearchResult {
  id: string;
  source_filename: string | null;
  status: DocumentStatus;
  document_type_id: string | null;
  classification_confidence: number | null;
  word_count: number;
  created_at: string;
  rank: number;
}

export interface SemanticSearchResult {
  id: string;
  document_id: string;
  document_type_id: string | null;
  extracted_data: Record<string, unknown>;
  confidence: number | null;
  similarity: number;
}

export interface ExtractedFieldResult {
  id: string;
  extraction_id: string;
  document_id: string;
  field_name: string;
  field_value: string;
  field_type: string;
  confidence: number | null;
  source_snippet: string | null;
  created_at: string;
}

export interface QueueCounts {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}

export interface PaginatedResponse<T> {
  total: number;
  limit: number;
  offset: number;
  results?: T[];
  documents?: T[];
}

export interface SearchResponse<T> extends PaginatedResponse<T> {
  mode: string;
}

// Benchmark types for landing page
export interface FieldScore {
  fieldName: string;
  fieldType: string;
  precision: number;
  recall: number;
  f1: number;
  totalExpected: number;
  totalPredicted: number;
  totalMatched: number;
}

export interface DatasetScore {
  dataset: string;
  documentCount: number;
  fieldScores: FieldScore[];
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
}

export interface BenchmarkReport {
  timestamp: string;
  datasets: DatasetScore[];
  overallF1: number;
}
