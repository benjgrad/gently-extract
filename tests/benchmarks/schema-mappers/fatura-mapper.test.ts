// tests/benchmarks/schema-mappers/fatura-mapper.test.ts

import {
  mapFaturaToGroundTruth,
  parseFaturaNumber,
  FaturaRawDocument,
} from './fatura-mapper';

describe('FATURA Mapper', () => {
  describe('parseFaturaNumber', () => {
    it('parses comma-separated numbers', () => {
      expect(parseFaturaNumber('1,250.00')).toBe(1250);
    });

    it('parses plain numbers', () => {
      expect(parseFaturaNumber('99.95')).toBe(99.95);
    });

    it('returns null for empty string', () => {
      expect(parseFaturaNumber('')).toBeNull();
    });

    it('returns null for undefined', () => {
      expect(parseFaturaNumber(undefined)).toBeNull();
    });

    it('returns null for null', () => {
      expect(parseFaturaNumber(null)).toBeNull();
    });

    it('returns null for unparseable', () => {
      expect(parseFaturaNumber('abc')).toBeNull();
    });
  });

  describe('mapFaturaToGroundTruth', () => {
    const annotation: FaturaRawDocument = [
      { label: 'NUMBER', value: 'INV-2024-001' },
      { label: 'SELLER_NAME', value: 'Acme Corp' },
      { label: 'DATE', value: '2024-01-15' },
      { label: 'DUE_DATE', value: '2024-02-15' },
      {
        label: 'TABLE',
        value: JSON.stringify([
          { description: 'Widget A', quantity: 10, unit_price: 25.5 },
          { description: 'Widget B', quantity: 5, unit_price: 12.0 },
        ]),
      },
      { label: 'SUB-TOTAL', value: '315.00' },
      { label: 'TAX', value: '47.25' },
      { label: 'TOTAL', value: '362.25' },
    ];

    it('maps invoice_number', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.fields.invoice_number).toBe('INV-2024-001');
    });

    it('maps vendor_name', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.fields.vendor_name).toBe('Acme Corp');
    });

    it('maps issue_date as-is', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.fields.issue_date).toBe('2024-01-15');
    });

    it('maps due_date as-is', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.fields.due_date).toBe('2024-02-15');
    });

    it('maps subtotal as number', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.fields.subtotal).toBe(315);
    });

    it('maps tax as number', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.fields.tax).toBe(47.25);
    });

    it('maps total_amount as number', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.fields.total_amount).toBe(362.25);
    });

    it('parses TABLE into line_items array', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      const lineItems = result.fields.line_items as Array<Record<string, unknown>>;

      expect(lineItems).toHaveLength(2);
      expect(lineItems[0]).toEqual({ description: 'Widget A', quantity: 10, unit_price: 25.5 });
      expect(lineItems[1]).toEqual({ description: 'Widget B', quantity: 5, unit_price: 12 });
    });

    it('excludes currency and payment_terms', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.excludeFields).toContain('currency');
      expect(result.excludeFields).toContain('payment_terms');
      expect(result.excludeFields).toHaveLength(2);
    });

    it('sets correct metadata', () => {
      const result = mapFaturaToGroundTruth('fat-001', 'invoice_001.png', annotation);
      expect(result.id).toBe('fat-001');
      expect(result.dataset).toBe('fatura');
      expect(result.sourceFile).toBe('invoice_001.png');
      expect(result.documentType).toBe('Invoice');
    });

    it('handles missing fields gracefully', () => {
      const sparse: FaturaRawDocument = [
        { label: 'TOTAL', value: '100.00' },
      ];
      const result = mapFaturaToGroundTruth('fat-002', 'invoice_002.png', sparse);

      expect(result.fields.invoice_number).toBeNull();
      expect(result.fields.vendor_name).toBeNull();
      expect(result.fields.issue_date).toBeNull();
      expect(result.fields.due_date).toBeNull();
      expect(result.fields.line_items).toBeNull();
      expect(result.fields.subtotal).toBeNull();
      expect(result.fields.tax).toBeNull();
      expect(result.fields.total_amount).toBe(100);
    });

    it('handles malformed TABLE JSON gracefully', () => {
      const badTable: FaturaRawDocument = [
        { label: 'TABLE', value: 'not valid json' },
        { label: 'TOTAL', value: '50' },
      ];
      const result = mapFaturaToGroundTruth('fat-003', 'invoice_003.png', badTable);
      expect(result.fields.line_items).toBeNull();
    });

    it('handles empty TABLE array', () => {
      const emptyTable: FaturaRawDocument = [
        { label: 'TABLE', value: '[]' },
      ];
      const result = mapFaturaToGroundTruth('fat-004', 'invoice_004.png', emptyTable);
      expect(result.fields.line_items).toBeNull();
    });
  });
});
