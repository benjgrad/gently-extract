import type { BenchmarkReport } from '@/types/api';

// Static copy of tests/benchmarks/reports/benchmark-1771368673602.json
// VRDU dataset excluded from display — ground truth mapper produced empty expected/predicted
// values, yielding a misleading perfect score. See decision-log D027.
export const BENCHMARK_REPORT: BenchmarkReport = {
  timestamp: '2026-02-17T15:02:13.649Z',
  datasets: [
    {
      dataset: 'sroie',
      documentCount: 160,
      fieldScores: [
        { fieldName: 'merchant_name', fieldType: 'string', precision: 0.884, recall: 0.619, f1: 0.728, totalExpected: 160, totalPredicted: 112, totalMatched: 99 },
        { fieldName: 'date', fieldType: 'date', precision: 0.591, recall: 0.406, f1: 0.481, totalExpected: 160, totalPredicted: 110, totalMatched: 65 },
        { fieldName: 'total', fieldType: 'number', precision: 0.982, recall: 0.848, f1: 0.910, totalExpected: 145, totalPredicted: 112, totalMatched: 123 },
      ],
      macroPrecision: 0.598,
      macroRecall: 0.598,
      macroF1: 0.598,
    },
    {
      dataset: 'cord',
      documentCount: 210,
      fieldScores: [
        { fieldName: 'items', fieldType: 'array', precision: 0.874, recall: 0.495, f1: 0.632, totalExpected: 210, totalPredicted: 119, totalMatched: 104 },
        { fieldName: 'total', fieldType: 'number', precision: 0.831, recall: 0.516, f1: 0.636, totalExpected: 190, totalPredicted: 118, totalMatched: 98 },
      ],
      macroPrecision: 0.619,
      macroRecall: 0.619,
      macroF1: 0.619,
    },
    {
      dataset: 'kleister-charity',
      documentCount: 150,
      fieldScores: [
        { fieldName: 'charity_name', fieldType: 'string', precision: 0.832, recall: 0.827, f1: 0.829, totalExpected: 150, totalPredicted: 149, totalMatched: 124 },
        { fieldName: 'charity_number', fieldType: 'string', precision: 1.0, recall: 0.973, f1: 0.986, totalExpected: 149, totalPredicted: 145, totalMatched: 145 },
        { fieldName: 'address', fieldType: 'string', precision: 0.288, recall: 0.282, f1: 0.285, totalExpected: 149, totalPredicted: 146, totalMatched: 42 },
        { fieldName: 'income', fieldType: 'number', precision: 0.429, recall: 0.408, f1: 0.418, totalExpected: 147, totalPredicted: 140, totalMatched: 60 },
        { fieldName: 'spending', fieldType: 'number', precision: 0.518, recall: 0.490, f1: 0.503, totalExpected: 147, totalPredicted: 139, totalMatched: 72 },
        { fieldName: 'report_date', fieldType: 'date', precision: 0.966, recall: 0.960, f1: 0.963, totalExpected: 150, totalPredicted: 149, totalMatched: 144 },
      ],
      macroPrecision: 0.652,
      macroRecall: 0.652,
      macroF1: 0.652,
    },
    {
      dataset: 'kleister-nda',
      documentCount: 150,
      fieldScores: [
        { fieldName: 'effective_date', fieldType: 'date', precision: 0.105, recall: 0.124, f1: 0.114, totalExpected: 105, totalPredicted: 124, totalMatched: 13 },
        { fieldName: 'party_a', fieldType: 'string', precision: 0.040, recall: 0.040, f1: 0.040, totalExpected: 149, totalPredicted: 150, totalMatched: 6 },
        { fieldName: 'party_b', fieldType: 'string', precision: 0.058, recall: 0.061, f1: 0.059, totalExpected: 132, totalPredicted: 138, totalMatched: 8 },
        { fieldName: 'governing_law', fieldType: 'string', precision: 0.131, recall: 0.130, f1: 0.131, totalExpected: 146, totalPredicted: 145, totalMatched: 19 },
      ],
      macroPrecision: 0.172,
      macroRecall: 0.172,
      macroF1: 0.172,
    },
  ],
  overallF1: 0.608,
};

// Dataset metadata for display
export const DATASET_INFO: Record<string, { name: string; domain: string; description: string; source: string }> = {
  sroie: { name: 'SROIE', domain: 'Receipts', description: 'Scanned receipts with merchant, date, and total fields', source: 'ICDAR 2019' },
  cord: { name: 'CORD', domain: 'Receipts', description: 'Receipt images with line items and totals', source: 'HuggingFace' },
  'kleister-charity': { name: 'Kleister-Charity', domain: 'Financial Reports', description: 'UK charity annual reports with organizational and financial data', source: 'GitHub' },
  'kleister-nda': { name: 'Kleister-NDA', domain: 'Legal Contracts', description: 'Non-disclosure agreements with party names, dates, and terms', source: 'GitHub' },
};
