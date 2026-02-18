// tests/benchmarks/schema-mappers/cord-mapper.test.ts

import { mapCordToGroundTruth, parseCordNumber, CordAnnotation } from './cord-mapper';

describe('CORD Mapper', () => {
  describe('parseCordNumber', () => {
    it('parses comma-separated numbers', () => {
      expect(parseCordNumber('58,000')).toBe(58000);
    });

    it('parses plain numbers', () => {
      expect(parseCordNumber('4.95')).toBe(4.95);
    });

    it('returns null for empty string', () => {
      expect(parseCordNumber('')).toBeNull();
    });

    it('returns null for undefined', () => {
      expect(parseCordNumber(undefined)).toBeNull();
    });

    it('returns null for unparseable', () => {
      expect(parseCordNumber('abc')).toBeNull();
    });
  });

  describe('mapCordToGroundTruth', () => {
    const annotation: CordAnnotation = {
      gt_parse: {
        menu: [
          { nm: 'SPGTHY BOLOGNASE', cnt: '1', price: '58,000' },
          { nm: 'PEPPER AUS', cnt: '1', price: '165,000' },
          { nm: 'FUSION TEA', cnt: '2', price: '56,000' },
        ],
        sub_total: {
          subtotal_price: '251,000',
          tax_price: '26,407',
        },
        total: {
          total_price: '289,957',
        },
      },
    };

    it('maps menu items to items array', () => {
      const result = mapCordToGroundTruth('cord-001', 'receipt_001.png', annotation);
      const items = result.fields.items as Array<Record<string, unknown>>;

      expect(items).toHaveLength(3);
      expect(items[0]).toEqual({ description: 'SPGTHY BOLOGNASE', quantity: 1, price: 58000 });
      expect(items[1]).toEqual({ description: 'PEPPER AUS', quantity: 1, price: 165000 });
      expect(items[2]).toEqual({ description: 'FUSION TEA', quantity: 2, price: 56000 });
    });

    it('maps subtotal', () => {
      const result = mapCordToGroundTruth('cord-001', 'receipt_001.png', annotation);
      expect(result.fields.subtotal).toBe(251000);
    });

    it('maps tax', () => {
      const result = mapCordToGroundTruth('cord-001', 'receipt_001.png', annotation);
      expect(result.fields.tax).toBe(26407);
    });

    it('maps total', () => {
      const result = mapCordToGroundTruth('cord-001', 'receipt_001.png', annotation);
      expect(result.fields.total).toBe(289957);
    });

    it('excludes merchant_name, date, payment_method', () => {
      const result = mapCordToGroundTruth('cord-001', 'receipt_001.png', annotation);
      expect(result.excludeFields).toContain('merchant_name');
      expect(result.excludeFields).toContain('date');
      expect(result.excludeFields).toContain('payment_method');
    });

    it('handles missing menu gracefully', () => {
      const sparse: CordAnnotation = {
        gt_parse: {
          total: { total_price: '100' },
        },
      };
      const result = mapCordToGroundTruth('cord-002', 'receipt_002.png', sparse);
      expect(result.fields.items).toBeNull();
      expect(result.fields.total).toBe(100);
    });

    it('skips menu items without a name', () => {
      const withEmpty: CordAnnotation = {
        gt_parse: {
          menu: [
            { nm: 'Valid Item', cnt: '1', price: '10' },
            { cnt: '1', price: '5' }, // no name
          ],
          total: { total_price: '15' },
        },
      };
      const result = mapCordToGroundTruth('cord-003', 'receipt_003.png', withEmpty);
      const items = result.fields.items as Array<Record<string, unknown>>;
      expect(items).toHaveLength(1);
      expect(items[0].description).toBe('Valid Item');
    });

    it('defaults quantity to 1 when missing', () => {
      const noCount: CordAnnotation = {
        gt_parse: {
          menu: [{ nm: 'Item', price: '100' }],
          total: { total_price: '100' },
        },
      };
      const result = mapCordToGroundTruth('cord-004', 'receipt_004.png', noCount);
      const items = result.fields.items as Array<Record<string, unknown>>;
      expect(items[0].quantity).toBe(1);
    });

    it('handles menu as a single dict (not array)', () => {
      const singleMenu: CordAnnotation = {
        gt_parse: {
          menu: { nm: 'Solo Item', cnt: '3', price: '15,000' },
          total: { total_price: '15,000' },
        },
      };
      const result = mapCordToGroundTruth('cord-005', 'receipt_005.png', singleMenu);
      const items = result.fields.items as Array<Record<string, unknown>>;
      expect(items).toHaveLength(1);
      expect(items[0]).toEqual({ description: 'Solo Item', quantity: 3, price: 15000 });
    });
  });
});
