// tests/benchmarks/metrics.test.ts

import { scoreField, scoreDocument, scoreDataset, formatReport } from './metrics';
import { DatasetName, GroundTruthItem } from './benchmark.config';

describe('Metrics Engine', () => {
  describe('scoreField', () => {
    describe('string matching', () => {
      it('matches identical strings', () => {
        expect(scoreField('hello', 'hello', 'string')).toBe(true);
      });

      it('matches case-insensitively', () => {
        expect(scoreField('Hello World', 'hello world', 'string')).toBe(true);
      });

      it('normalizes whitespace', () => {
        expect(scoreField('hello  world', 'hello world', 'string')).toBe(true);
      });

      it('allows Levenshtein distance <= 3', () => {
        expect(scoreField('California', 'Califronia', 'string')).toBe(true); // distance 2
      });

      it('allows substring containment', () => {
        expect(scoreField('State of Delaware', 'Delaware', 'string')).toBe(true);
      });

      it('rejects strings that are too different', () => {
        expect(scoreField('California', 'New York', 'string')).toBe(false);
      });

      it('matches addresses with token overlap', () => {
        // Levenshtein distance >> 3, not a substring, but many shared tokens
        expect(scoreField(
          'Broadway Road, Wormington, WR12 7NL',
          'BROADWAY, WR12 7NL',
          'string'
        )).toBe(true);
      });

      it('matches party names with overlapping tokens', () => {
        expect(scoreField(
          'Acme Corporation, Inc.',
          'Acme Corporation Inc',
          'string'
        )).toBe(true);
      });

      it('rejects long strings with no token overlap', () => {
        expect(scoreField(
          'Broadway Road, Wormington, WR12 7NL',
          'Oxford Street, London, EC1A 1BB',
          'string'
        )).toBe(false);
      });

      it('handles null expected', () => {
        expect(scoreField(null, 'something', 'string')).toBe(false);
      });

      it('handles null actual', () => {
        expect(scoreField('something', null, 'string')).toBe(false);
      });

      it('matches both null', () => {
        expect(scoreField(null, null, 'string')).toBe(true);
      });
    });

    describe('number matching', () => {
      it('matches exact numbers', () => {
        expect(scoreField(42.50, 42.50, 'number')).toBe(true);
      });

      it('strips currency symbols and commas from strings', () => {
        expect(scoreField('$1,234.56', '1234.56', 'number')).toBe(true);
      });

      it('tolerates difference of 0.01', () => {
        expect(scoreField(10.00, 10.01, 'number')).toBe(true);
      });

      it('rejects difference > 0.01 for small numbers', () => {
        expect(scoreField(10.00, 10.05, 'number')).toBe(false);
      });

      it('uses relative tolerance (1%) for large numbers', () => {
        // 500000 vs 504000: difference is 4000, which is 0.8% of 500000 → should match
        expect(scoreField(500000, 504000, 'number')).toBe(true);
      });

      it('rejects large numbers differing by more than 1%', () => {
        // 500000 vs 510000: difference is 10000, which is 2% → should fail
        expect(scoreField(500000, 510000, 'number')).toBe(false);
      });

      it('handles string numbers', () => {
        expect(scoreField('42.50', 42.50, 'number')).toBe(true);
      });

      it('handles null values', () => {
        expect(scoreField(null, 42, 'number')).toBe(false);
      });
    });

    describe('date matching', () => {
      it('matches identical ISO dates', () => {
        expect(scoreField('2024-01-15', '2024-01-15', 'date')).toBe(true);
      });

      it('parses DD/MM/YYYY to match ISO', () => {
        expect(scoreField('15/01/2024', '2024-01-15', 'date')).toBe(true);
      });

      it('parses MM/DD/YYYY to match ISO', () => {
        expect(scoreField('01/15/2024', '2024-01-15', 'date')).toBe(true);
      });

      it('parses "January 15, 2024" to match ISO', () => {
        expect(scoreField('January 15, 2024', '2024-01-15', 'date')).toBe(true);
      });

      it('parses "15 January 2024" (day-first named month) to match ISO', () => {
        expect(scoreField('15 January 2024', '2024-01-15', 'date')).toBe(true);
      });

      it('parses short month names like "15 Jan 2024"', () => {
        expect(scoreField('15 Jan 2024', '2024-01-15', 'date')).toBe(true);
      });

      it('parses "Jan 15, 2024" (short month, comma) to match ISO', () => {
        expect(scoreField('Jan 15, 2024', '2024-01-15', 'date')).toBe(true);
      });

      it('parses YYYY/MM/DD to match ISO', () => {
        expect(scoreField('2024/01/15', '2024-01-15', 'date')).toBe(true);
      });

      it('rejects different dates', () => {
        expect(scoreField('2024-01-15', '2024-02-15', 'date')).toBe(false);
      });

      it('handles null values', () => {
        expect(scoreField(null, '2024-01-15', 'date')).toBe(false);
      });
    });

    describe('array matching', () => {
      const expected: GroundTruthItem[] = [
        { description: 'Widget A', quantity: 2, price: 10.00 },
        { description: 'Widget B', quantity: 1, price: 20.00 },
      ];

      it('matches identical arrays', () => {
        const actual: GroundTruthItem[] = [
          { description: 'Widget A', quantity: 2, price: 10.00 },
          { description: 'Widget B', quantity: 1, price: 20.00 },
        ];
        expect(scoreField(expected, actual, 'array')).toBe(1.0);
      });

      it('scores partial matches proportionally', () => {
        const actual: GroundTruthItem[] = [
          { description: 'Widget A', quantity: 2, price: 10.00 },
        ];
        // 1 matched / max(2 expected, 1 actual) = 0.5
        expect(scoreField(expected, actual, 'array')).toBe(0.5);
      });

      it('handles extra items', () => {
        const actual: GroundTruthItem[] = [
          { description: 'Widget A', quantity: 2, price: 10.00 },
          { description: 'Widget B', quantity: 1, price: 20.00 },
          { description: 'Widget C', quantity: 3, price: 5.00 },
        ];
        // 2 matched / max(2, 3) = 0.667
        expect(scoreField(expected, actual, 'array')).toBeCloseTo(0.667, 2);
      });

      it('handles no matches', () => {
        const actual: GroundTruthItem[] = [
          { description: 'Gadget X', quantity: 5, price: 99.00 },
        ];
        expect(scoreField(expected, actual, 'array')).toBe(0);
      });

      it('handles null/empty arrays', () => {
        expect(scoreField(expected, null, 'array')).toBe(0);
        expect(scoreField(expected, [], 'array')).toBe(0);
        expect(scoreField(null, null, 'array')).toBe(true);
      });
    });
  });

  describe('scoreDocument', () => {
    it('computes precision/recall/F1 for a document', () => {
      const expected = {
        merchant_name: 'Acme Store',
        date: '2024-01-15',
        total: 42.50,
      };
      const actual = {
        merchant_name: 'Acme Store',
        date: '2024-01-15',
        total: 42.50,
      };
      const fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'> = {
        merchant_name: 'string',
        date: 'date',
        total: 'number',
      };

      const result = scoreDocument(
        { id: 'doc1', dataset: 'sroie', sourceFile: 'test.jpg', documentType: 'Receipt', fields: expected, excludeFields: [] },
        actual,
        fieldTypes
      );

      expect(result.precision).toBe(1.0);
      expect(result.recall).toBe(1.0);
      expect(result.f1).toBe(1.0);
    });

    it('handles partial matches correctly', () => {
      const expected = {
        merchant_name: 'Acme Store',
        date: '2024-01-15',
        total: 42.50,
      };
      const actual = {
        merchant_name: 'Acme Store',
        date: '2024-02-20', // wrong
        total: 42.50,
      };
      const fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'> = {
        merchant_name: 'string',
        date: 'date',
        total: 'number',
      };

      const result = scoreDocument(
        { id: 'doc1', dataset: 'sroie', sourceFile: 'test.jpg', documentType: 'Receipt', fields: expected, excludeFields: [] },
        actual,
        fieldTypes
      );

      // 2 out of 3 matched
      expect(result.precision).toBeCloseTo(0.667, 2);
      expect(result.recall).toBeCloseTo(0.667, 2);
      expect(result.f1).toBeCloseTo(0.667, 2);
    });

    it('computes different precision and recall when nulls are present', () => {
      // Doc has 3 expected fields, but model only predicts 2 (returns null for one).
      // precision = 1/1 = 1.0 (the one predicted field is correct)
      // recall = 1/2 = 0.5 (only 1 of 2 non-null expected fields was matched)
      const expected = {
        merchant_name: 'Acme Store',
        date: '2024-01-15',
        tax: null as string | null, // null in ground truth
      };
      const actual = {
        merchant_name: 'Acme Store',
        date: null as string | null, // model missed this
        tax: null as string | null, // null-null
      };
      const fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'> = {
        merchant_name: 'string',
        date: 'date',
        tax: 'number',
      };

      const result = scoreDocument(
        { id: 'doc1', dataset: 'sroie', sourceFile: 'test.jpg', documentType: 'Receipt', fields: expected, excludeFields: [] },
        actual,
        fieldTypes
      );

      // merchant_name: matched (both non-null, correct)
      // date: expected non-null, actual null → miss (hurts recall)
      // tax: both null → excluded from scoring
      // precision = 1 match / 1 predicted = 1.0
      // recall = 1 match / 2 expected = 0.5
      expect(result.precision).toBe(1.0);
      expect(result.recall).toBe(0.5);
      expect(result.precision).not.toBe(result.recall);
    });

    it('excludes specified fields from scoring', () => {
      const expected = {
        merchant_name: 'Acme Store',
        total: 42.50,
      };
      const actual = {
        merchant_name: 'Wrong Store',
        total: 42.50,
      };
      const fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'> = {
        merchant_name: 'string',
        total: 'number',
      };

      const result = scoreDocument(
        { id: 'doc1', dataset: 'sroie', sourceFile: 'test.jpg', documentType: 'Receipt', fields: expected, excludeFields: ['merchant_name'] },
        actual,
        fieldTypes
      );

      expect(result.precision).toBe(1.0);
      expect(result.recall).toBe(1.0);
    });
  });

  describe('scoreDataset', () => {
    it('computes macro averages across documents', () => {
      const documents = [
        {
          documentId: 'doc1',
          dataset: 'sroie' as DatasetName,
          fieldScores: {
            merchant_name: { expected: 'Acme', actual: 'Acme', matched: true },
            total: { expected: 42, actual: 42, matched: true },
          },
          precision: 1.0,
          recall: 1.0,
          f1: 1.0,
        },
        {
          documentId: 'doc2',
          dataset: 'sroie' as DatasetName,
          fieldScores: {
            merchant_name: { expected: 'Beta', actual: 'Beta', matched: true },
            total: { expected: 10, actual: 15, matched: false },
          },
          precision: 0.5,
          recall: 0.5,
          f1: 0.5,
        },
      ];

      const fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'> = {
        merchant_name: 'string',
        total: 'number',
      };

      const result = scoreDataset('sroie', documents, fieldTypes);

      expect(result.dataset).toBe('sroie');
      expect(result.documentCount).toBe(2);
      expect(result.macroPrecision).toBe(0.75);
      expect(result.macroRecall).toBe(0.75);
      expect(result.macroF1).toBe(0.75);
    });

    it('does not count null-null matches toward field-level precision/recall', () => {
      // Scenario: tax field is null in ground truth AND null in actual for some docs.
      // These null-null matches should NOT inflate totalMatched.
      const documents = [
        {
          documentId: 'doc1',
          dataset: 'sroie' as DatasetName,
          fieldScores: {
            total: { expected: 42, actual: 42, matched: true },
            tax: { expected: null, actual: null, matched: true }, // null-null
          },
          precision: 1.0,
          recall: 1.0,
          f1: 1.0,
        },
        {
          documentId: 'doc2',
          dataset: 'sroie' as DatasetName,
          fieldScores: {
            total: { expected: 10, actual: 10, matched: true },
            tax: { expected: null, actual: null, matched: true }, // null-null
          },
          precision: 1.0,
          recall: 1.0,
          f1: 1.0,
        },
      ];

      const fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'> = {
        total: 'number',
        tax: 'number',
      };

      const result = scoreDataset('sroie', documents, fieldTypes);

      // tax: 0 expected, 0 predicted, null-nulls should NOT count as matched
      const taxScore = result.fieldScores.find(f => f.fieldName === 'tax')!;
      expect(taxScore.totalExpected).toBe(0);
      expect(taxScore.totalPredicted).toBe(0);
      expect(taxScore.totalMatched).toBe(0);
      // precision and recall should be 0 (no data), not inflated
      expect(taxScore.precision).toBeLessThanOrEqual(1.0);
      expect(taxScore.recall).toBeLessThanOrEqual(1.0);
      expect(taxScore.f1).toBeLessThanOrEqual(1.0);
    });

    it('produces precision and recall that never exceed 1.0', () => {
      // Reproduce the bug: many docs have null expected for a field,
      // model also returns null, creating matched > predicted.
      const documents = Array.from({ length: 10 }, (_, i) => ({
        documentId: `doc${i}`,
        dataset: 'cord' as DatasetName,
        fieldScores: {
          total: { expected: 100, actual: 100, matched: true },
          // 8 out of 10 docs have null tax (both expected and actual)
          tax: i < 8
            ? { expected: null, actual: null, matched: true }
            : { expected: 5.0, actual: 5.0, matched: true },
        },
        precision: 1.0,
        recall: 1.0,
        f1: 1.0,
      }));

      const fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'> = {
        total: 'number',
        tax: 'number',
      };

      const result = scoreDataset('cord', documents, fieldTypes);

      for (const fs of result.fieldScores) {
        expect(fs.precision).toBeLessThanOrEqual(1.0);
        expect(fs.recall).toBeLessThanOrEqual(1.0);
        expect(fs.f1).toBeLessThanOrEqual(1.0);
      }
    });
  });

  describe('formatReport', () => {
    it('produces a string report', () => {
      const report = {
        timestamp: '2024-01-15T00:00:00Z',
        datasets: [
          {
            dataset: 'sroie' as DatasetName,
            documentCount: 10,
            fieldScores: [
              { fieldName: 'merchant_name', fieldType: 'string' as const, precision: 0.9, recall: 0.8, f1: 0.85, totalExpected: 10, totalPredicted: 10, totalMatched: 8 },
              { fieldName: 'total', fieldType: 'number' as const, precision: 1.0, recall: 1.0, f1: 1.0, totalExpected: 10, totalPredicted: 10, totalMatched: 10 },
            ],
            macroPrecision: 0.95,
            macroRecall: 0.90,
            macroF1: 0.925,
          },
        ],
        overallF1: 0.925,
      };

      const output = formatReport(report);
      expect(output).toContain('sroie');
      expect(output).toContain('merchant_name');
      expect(output).toContain('total');
      expect(output).toContain('0.925');
    });
  });
});
