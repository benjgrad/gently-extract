// tests/benchmarks/schema-mappers/kleister-nda-mapper.test.ts

import {
  parseKleisterLine,
  mapKleisterToGroundTruth,
  KleisterNdaAnnotation,
} from './kleister-nda-mapper';

describe('Kleister-NDA Mapper', () => {
  describe('parseKleisterLine', () => {
    it('parses a full annotation line', () => {
      const line =
        'effective_date=2023-01-15 jurisdiction=California party=ABC_Corp party=XYZ_Inc term=3_years';
      const result = parseKleisterLine(line);

      expect(result.effective_date).toBe('2023-01-15');
      expect(result.jurisdiction).toBe('California');
      expect(result.party).toEqual(['ABC_Corp', 'XYZ_Inc']);
      expect(result.term).toBe('3_years');
    });

    it('handles single party', () => {
      const line = 'party=Solo_Corp term=1_year';
      const result = parseKleisterLine(line);

      expect(result.party).toEqual(['Solo_Corp']);
      expect(result.effective_date).toBeUndefined();
    });

    it('handles three parties', () => {
      const line = 'party=A party=B party=C';
      const result = parseKleisterLine(line);
      expect(result.party).toEqual(['A', 'B', 'C']);
    });

    it('handles empty/whitespace line', () => {
      const result = parseKleisterLine('  ');
      expect(result.party).toEqual([]);
    });
  });

  describe('mapKleisterToGroundTruth', () => {
    const annotation: KleisterNdaAnnotation = {
      effective_date: '2023-01-15',
      jurisdiction: 'New_York',
      party: ['Acme_Industries', 'Bob_Smith'],
      term: '11_months',
    };

    it('maps effective_date directly', () => {
      const result = mapKleisterToGroundTruth('nda-001', 'doc001.txt', annotation);
      expect(result.fields.effective_date).toBe('2023-01-15');
    });

    it('maps first party to party_a with underscores to spaces', () => {
      const result = mapKleisterToGroundTruth('nda-001', 'doc001.txt', annotation);
      expect(result.fields.party_a).toBe('Acme Industries');
    });

    it('maps second party to party_b with underscores to spaces', () => {
      const result = mapKleisterToGroundTruth('nda-001', 'doc001.txt', annotation);
      expect(result.fields.party_b).toBe('Bob Smith');
    });

    it('maps jurisdiction to governing_law with underscores to spaces', () => {
      const result = mapKleisterToGroundTruth('nda-001', 'doc001.txt', annotation);
      expect(result.fields.governing_law).toBe('New York');
    });

    it('maps term to terms_summary with underscores to spaces', () => {
      const result = mapKleisterToGroundTruth('nda-001', 'doc001.txt', annotation);
      expect(result.fields.terms_summary).toBe('11 months');
    });

    it('excludes contract_number, termination_date, contract_value', () => {
      const result = mapKleisterToGroundTruth('nda-001', 'doc001.txt', annotation);
      expect(result.excludeFields).toContain('contract_number');
      expect(result.excludeFields).toContain('termination_date');
      expect(result.excludeFields).toContain('contract_value');
    });

    it('handles missing optional fields', () => {
      const sparse: KleisterNdaAnnotation = {
        party: ['Only_One'],
      };
      const result = mapKleisterToGroundTruth('nda-002', 'doc002.txt', sparse);
      expect(result.fields.effective_date).toBeNull();
      expect(result.fields.party_a).toBe('Only One');
      expect(result.fields.party_b).toBeNull();
      expect(result.fields.governing_law).toBeNull();
      expect(result.fields.terms_summary).toBeNull();
    });

    it('sets correct metadata', () => {
      const result = mapKleisterToGroundTruth('nda-001', 'doc001.txt', annotation);
      expect(result.id).toBe('nda-001');
      expect(result.dataset).toBe('kleister-nda');
      expect(result.sourceFile).toBe('doc001.txt');
      expect(result.documentType).toBe('Contract');
    });
  });
});
