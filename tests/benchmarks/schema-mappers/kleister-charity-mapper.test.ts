// tests/benchmarks/schema-mappers/kleister-charity-mapper.test.ts

import {
  parseKleisterCharityLine,
  mapKleisterCharityToGroundTruth,
  KleisterCharityAnnotation,
} from './kleister-charity-mapper';

describe('Kleister-Charity Mapper', () => {
  describe('parseKleisterCharityLine', () => {
    it('parses a full annotation line', () => {
      const line =
        'charity_name=Save_The_Children charity_number=213890 address__post_town=London address__postcode=SE1_7JY address__street_line=1_St_Johns_Lane income_annually_in_british_pounds=450000 spending_annually_in_british_pounds=420000 report_date=2023-03-31';
      const result = parseKleisterCharityLine(line);

      expect(result.charity_name).toBe('Save_The_Children');
      expect(result.charity_number).toBe('213890');
      expect(result.address__post_town).toBe('London');
      expect(result.address__postcode).toBe('SE1_7JY');
      expect(result.address__street_line).toBe('1_St_Johns_Lane');
      expect(result.income_annually_in_british_pounds).toBe('450000');
      expect(result.spending_annually_in_british_pounds).toBe('420000');
      expect(result.report_date).toBe('2023-03-31');
    });

    it('handles partial line with missing fields', () => {
      const line = 'charity_name=Oxfam charity_number=202918 report_date=2022-12-31';
      const result = parseKleisterCharityLine(line);

      expect(result.charity_name).toBe('Oxfam');
      expect(result.charity_number).toBe('202918');
      expect(result.report_date).toBe('2022-12-31');
      expect(result.address__post_town).toBeUndefined();
      expect(result.address__postcode).toBeUndefined();
      expect(result.address__street_line).toBeUndefined();
      expect(result.income_annually_in_british_pounds).toBeUndefined();
      expect(result.spending_annually_in_british_pounds).toBeUndefined();
    });

    it('handles empty/whitespace line', () => {
      const result = parseKleisterCharityLine('  ');
      expect(result).toEqual({});
    });
  });

  describe('mapKleisterCharityToGroundTruth', () => {
    const annotation: KleisterCharityAnnotation = {
      charity_name: 'Save_The_Children',
      charity_number: '213890',
      address__post_town: 'London',
      address__postcode: 'SE1_7JY',
      address__street_line: '1_St_Johns_Lane',
      income_annually_in_british_pounds: '450000',
      spending_annually_in_british_pounds: '420000',
      report_date: '2023-03-31',
    };

    it('maps charity_name with underscores to spaces', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.fields.charity_name).toBe('Save The Children');
    });

    it('maps charity_number as-is', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.fields.charity_number).toBe('213890');
    });

    it('concatenates address parts correctly', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.fields.address).toBe('1 St Johns Lane, London, SE1 7JY');
    });

    it('parses income to number', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.fields.income).toBe(450000);
    });

    it('parses spending to number', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.fields.spending).toBe(420000);
    });

    it('maps report_date directly', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.fields.report_date).toBe('2023-03-31');
    });

    it('handles missing optional fields with null values', () => {
      const sparse: KleisterCharityAnnotation = {
        charity_name: 'Oxfam',
      };
      const result = mapKleisterCharityToGroundTruth('charity-002', 'doc002.txt', sparse);
      expect(result.fields.charity_name).toBe('Oxfam');
      expect(result.fields.charity_number).toBeNull();
      expect(result.fields.address).toBeNull();
      expect(result.fields.income).toBeNull();
      expect(result.fields.spending).toBeNull();
      expect(result.fields.report_date).toBeNull();
    });

    it('sets correct metadata', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.id).toBe('charity-001');
      expect(result.dataset).toBe('kleister-charity');
      expect(result.sourceFile).toBe('doc001.txt');
      expect(result.documentType).toBe('Financial Report');
    });

    it('has empty excludeFields', () => {
      const result = mapKleisterCharityToGroundTruth('charity-001', 'doc001.txt', annotation);
      expect(result.excludeFields).toEqual([]);
    });
  });
});
