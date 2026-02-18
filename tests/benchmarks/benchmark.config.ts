// tests/benchmarks/benchmark.config.ts

import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// --- Interfaces ---

/** A single field's ground truth value */
export type GroundTruthValue = string | number | null | GroundTruthItem[];

/** A line item in an array field (e.g., receipt items) */
export interface GroundTruthItem {
  [fieldName: string]: string | number | null;
}

/** Ground truth for a single document */
export interface GroundTruthDocument {
  id: string;
  dataset: DatasetName;
  sourceFile: string;
  documentType: string; // 'Receipt' or 'Contract'
  fields: Record<string, GroundTruthValue>;
  /** Fields to exclude from scoring (no ground truth available) */
  excludeFields: string[];
}

/** Manifest listing all ground truth documents for a dataset */
export interface DatasetManifest {
  dataset: DatasetName;
  documentType: string;
  documentCount: number;
  files: string[];
}

/** Score for a single field across documents */
export interface FieldScore {
  fieldName: string;
  fieldType: 'string' | 'number' | 'date' | 'array';
  precision: number;
  recall: number;
  f1: number;
  totalExpected: number;
  totalPredicted: number;
  totalMatched: number;
}

/** Score for a single document */
export interface DocumentScore {
  documentId: string;
  dataset: DatasetName;
  fieldScores: Record<string, { expected: GroundTruthValue; actual: GroundTruthValue; matched: boolean }>;
  precision: number;
  recall: number;
  f1: number;
}

/** Aggregate score for a dataset */
export interface DatasetScore {
  dataset: DatasetName;
  documentCount: number;
  fieldScores: FieldScore[];
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
}

/** Full benchmark report */
export interface BenchmarkReport {
  timestamp: string;
  datasets: DatasetScore[];
  overallF1: number;
}

// --- Dataset definitions ---

export type DatasetName = 'cord' | 'kleister-nda' | 'sroie' | 'fatura' | 'vrdu' | 'kleister-charity';

export interface DatasetDefinition {
  name: DatasetName;
  documentType: string;
  docCount: number;
  fixturesDir: string;
  groundTruthDir: string;
  fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'>;
}

const ROOT = path.resolve(__dirname, '../..');

export const DATASETS: Record<DatasetName, DatasetDefinition> = {
  cord: {
    name: 'cord',
    documentType: 'Receipt',
    docCount: 200,
    fixturesDir: path.join(ROOT, 'tests/fixtures/public/cord'),
    groundTruthDir: path.join(ROOT, 'tests/benchmarks/ground-truth/cord'),
    fieldTypes: {
      'items': 'array',
      'subtotal': 'number',
      'tax': 'number',
      'total': 'number',
    },
  },
  'kleister-nda': {
    name: 'kleister-nda',
    documentType: 'Contract',
    docCount: 150,
    fixturesDir: path.join(ROOT, 'tests/fixtures/public/kleister-nda'),
    groundTruthDir: path.join(ROOT, 'tests/benchmarks/ground-truth/kleister-nda'),
    fieldTypes: {
      'effective_date': 'date',
      'party_a': 'string',
      'party_b': 'string',
      'governing_law': 'string',
      'terms_summary': 'string',
    },
  },
  sroie: {
    name: 'sroie',
    documentType: 'Receipt',
    docCount: 150,
    fixturesDir: path.join(ROOT, 'tests/fixtures/public/sroie'),
    groundTruthDir: path.join(ROOT, 'tests/benchmarks/ground-truth/sroie'),
    fieldTypes: {
      'merchant_name': 'string',
      'date': 'date',
      'total': 'number',
    },
  },
  fatura: {
    name: 'fatura',
    documentType: 'Invoice',
    docCount: 200,
    fixturesDir: path.join(ROOT, 'tests/fixtures/public/fatura'),
    groundTruthDir: path.join(ROOT, 'tests/benchmarks/ground-truth/fatura'),
    fieldTypes: {
      'invoice_number': 'string',
      'vendor_name': 'string',
      'issue_date': 'date',
      'due_date': 'date',
      'line_items': 'array',
      'subtotal': 'number',
      'tax': 'number',
      'total_amount': 'number',
    },
  },
  vrdu: {
    name: 'vrdu',
    documentType: 'Registration Form',
    docCount: 150,
    fixturesDir: path.join(ROOT, 'tests/fixtures/public/vrdu'),
    groundTruthDir: path.join(ROOT, 'tests/benchmarks/ground-truth/vrdu'),
    fieldTypes: {
      'registration_number': 'string',
      'registrant_name': 'string',
      'file_date': 'date',
      'signer_name': 'string',
      'foreign_principal_name': 'string',
      'signer_title': 'string',
    },
  },
  'kleister-charity': {
    name: 'kleister-charity',
    documentType: 'Financial Report',
    docCount: 150,
    fixturesDir: path.join(ROOT, 'tests/fixtures/public/kleister-charity'),
    groundTruthDir: path.join(ROOT, 'tests/benchmarks/ground-truth/kleister-charity'),
    fieldTypes: {
      'charity_name': 'string',
      'charity_number': 'string',
      'address': 'string',
      'income': 'number',
      'spending': 'number',
      'report_date': 'date',
    },
  },
};


// --- Benchmark settings ---

export const BENCHMARK_DB_URL =
  process.env.BENCHMARK_DB_URL || process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/gently_benchmark';

export const BENCHMARK_CONCURRENCY = parseInt(process.env.BENCHMARK_CONCURRENCY || '5', 10);
