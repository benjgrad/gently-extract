// tests/benchmarks/schema-mappers/sroie-mapper.test.ts

import { mapSroieToGroundTruth, parseSroieDate, SroieKeyFile } from './sroie-mapper';

describe('SROIE Mapper', () => {
  describe('parseSroieDate', () => {
    it('converts DD/MM/YYYY to ISO', () => {
      expect(parseSroieDate('14/03/2015')).toBe('2015-03-14');
    });

    it('pads single-digit day/month', () => {
      expect(parseSroieDate('1/3/2015')).toBe('2015-03-01');
    });

    it('passes through ISO dates unchanged', () => {
      expect(parseSroieDate('2015-03-14')).toBe('2015-03-14');
    });

    it('returns unparseable dates as-is', () => {
      expect(parseSroieDate('March 14, 2015')).toBe('March 14, 2015');
    });
  });

  describe('mapSroieToGroundTruth', () => {
    const raw: SroieKeyFile = {
      company: 'STARBUCKS STORE #10208',
      date: '14/03/2015',
      address: '11302 EUCLID AVENUE, CLEVELAND, OH (216) 229-0749',
      total: '4.95',
    };

    it('maps company to merchant_name', () => {
      const result = mapSroieToGroundTruth('sroie-001', 'X00016469612.jpg', raw);
      expect(result.fields.merchant_name).toBe('STARBUCKS STORE #10208');
    });

    it('maps date to ISO format', () => {
      const result = mapSroieToGroundTruth('sroie-001', 'X00016469612.jpg', raw);
      expect(result.fields.date).toBe('2015-03-14');
    });

    it('maps total to number', () => {
      const result = mapSroieToGroundTruth('sroie-001', 'X00016469612.jpg', raw);
      expect(result.fields.total).toBe(4.95);
    });

    it('excludes address and items from scoring', () => {
      const result = mapSroieToGroundTruth('sroie-001', 'X00016469612.jpg', raw);
      expect(result.excludeFields).toContain('items');
      expect(result.excludeFields).not.toContain('merchant_name');
    });

    it('sets correct metadata', () => {
      const result = mapSroieToGroundTruth('sroie-001', 'X00016469612.jpg', raw);
      expect(result.id).toBe('sroie-001');
      expect(result.dataset).toBe('sroie');
      expect(result.sourceFile).toBe('X00016469612.jpg');
      expect(result.documentType).toBe('Receipt');
    });
  });
});
