import type { BenchmarkReport } from '@/types/api';

// Static copy of tests/benchmarks/reports/benchmark-1771413620532.json
// VRDU dataset excluded from display — ground truth mapper produced empty expected/predicted
// values, yielding a misleading perfect score. See decision-log D027.
export const BENCHMARK_REPORT: BenchmarkReport = {
  timestamp: '2026-02-18T04:59:57.825Z',
  datasets: [
    {
      dataset: 'sroie',
      documentCount: 160,
      fieldScores: [
        { fieldName: 'merchant_name', fieldType: 'string', precision: 0.977, recall: 0.806, f1: 0.884, totalExpected: 160, totalPredicted: 132, totalMatched: 129 },
        { fieldName: 'date', fieldType: 'date', precision: 0.606, recall: 0.500, f1: 0.548, totalExpected: 160, totalPredicted: 132, totalMatched: 80 },
        { fieldName: 'total', fieldType: 'number', precision: 0.947, recall: 0.862, f1: 0.903, totalExpected: 145, totalPredicted: 132, totalMatched: 125 },
      ],
      macroPrecision: 0.696,
      macroRecall: 0.705,
      macroF1: 0.700,
    },
    {
      dataset: 'cord',
      documentCount: 210,
      fieldScores: [
        { fieldName: 'items', fieldType: 'array', precision: 0.876, recall: 0.843, f1: 0.859, totalExpected: 210, totalPredicted: 202, totalMatched: 177 },
        { fieldName: 'subtotal', fieldType: 'number', precision: 0.788, recall: 0.818, f1: 0.803, totalExpected: 132, totalPredicted: 137, totalMatched: 108 },
        { fieldName: 'tax', fieldType: 'number', precision: 0.718, recall: 0.593, f1: 0.650, totalExpected: 86, totalPredicted: 71, totalMatched: 51 },
        { fieldName: 'total', fieldType: 'number', precision: 0.800, recall: 0.842, f1: 0.821, totalExpected: 190, totalPredicted: 200, totalMatched: 160 },
      ],
      macroPrecision: 0.804,
      macroRecall: 0.819,
      macroF1: 0.797,
    },
    {
      dataset: 'kleister-charity',
      documentCount: 150,
      fieldScores: [
        { fieldName: 'charity_name', fieldType: 'string', precision: 0.953, recall: 0.940, f1: 0.946, totalExpected: 150, totalPredicted: 148, totalMatched: 141 },
        { fieldName: 'charity_number', fieldType: 'string', precision: 0.993, recall: 0.960, f1: 0.976, totalExpected: 149, totalPredicted: 144, totalMatched: 143 },
        { fieldName: 'address', fieldType: 'string', precision: 0.753, recall: 0.738, f1: 0.746, totalExpected: 149, totalPredicted: 146, totalMatched: 110 },
        { fieldName: 'income', fieldType: 'number', precision: 0.626, recall: 0.592, f1: 0.608, totalExpected: 147, totalPredicted: 139, totalMatched: 87 },
        { fieldName: 'spending', fieldType: 'number', precision: 0.616, recall: 0.578, f1: 0.596, totalExpected: 147, totalPredicted: 138, totalMatched: 85 },
        { fieldName: 'report_date', fieldType: 'date', precision: 0.980, recall: 0.967, f1: 0.973, totalExpected: 150, totalPredicted: 148, totalMatched: 145 },
      ],
      macroPrecision: 0.814,
      macroRecall: 0.799,
      macroF1: 0.805,
    },
    {
      dataset: 'kleister-nda',
      documentCount: 150,
      fieldScores: [
        { fieldName: 'effective_date', fieldType: 'date', precision: 0.055, recall: 0.067, f1: 0.060, totalExpected: 105, totalPredicted: 127, totalMatched: 7 },
        { fieldName: 'party_a', fieldType: 'string', precision: 0.053, recall: 0.054, f1: 0.054, totalExpected: 149, totalPredicted: 150, totalMatched: 8 },
        { fieldName: 'party_b', fieldType: 'string', precision: 0.047, recall: 0.045, f1: 0.046, totalExpected: 132, totalPredicted: 128, totalMatched: 6 },
        { fieldName: 'governing_law', fieldType: 'string', precision: 0.137, recall: 0.137, f1: 0.137, totalExpected: 146, totalPredicted: 146, totalMatched: 20 },
        { fieldName: 'terms_summary', fieldType: 'string', precision: 0.248, recall: 0.526, f1: 0.337, totalExpected: 57, totalPredicted: 121, totalMatched: 30 },
      ],
      macroPrecision: 0.108,
      macroRecall: 0.109,
      macroF1: 0.108,
    },
  ],
  overallF1: 0.602,
};

// Dataset metadata for display
export const DATASET_INFO: Record<string, { name: string; domain: string; description: string; source: string }> = {
  sroie: { name: 'SROIE', domain: 'Receipts', description: 'Scanned receipts with merchant, date, and total fields', source: 'ICDAR 2019' },
  cord: { name: 'CORD', domain: 'Receipts', description: 'Receipt images with line items and totals', source: 'HuggingFace' },
  'kleister-charity': { name: 'Kleister-Charity', domain: 'Financial Reports', description: 'UK charity annual reports with organizational and financial data', source: 'GitHub' },
  'kleister-nda': { name: 'Kleister-NDA', domain: 'Legal Contracts', description: 'Non-disclosure agreements with party names, dates, and terms', source: 'GitHub' },
};
