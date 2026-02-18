// tests/benchmarks/schema-mappers/vrdu-mapper.test.ts

import {
  parseVrduAnnotations,
  mapVrduToGroundTruth,
  VrduParsedAnnotation,
} from './vrdu-mapper';

describe('VRDU Mapper', () => {
  describe('parseVrduAnnotations', () => {
    it('parses a full annotation array', () => {
      const raw: [string, [string, unknown[], unknown[]][]][] = [
        ['registration_num', [['5765', [0, 0, 100, 20], [0, 1]]]],
        ['registrant_name', [['FARA Group Inc.', [0, 20, 200, 40], [1, 2]]]],
        ['file_date', [['01/15/2023', [0, 40, 150, 60], [2, 3]]]],
        ['signer_name', [['John Doe', [0, 60, 120, 80], [3, 4]]]],
        ['foreign_principle_name', [['Republic of Freedonia', [0, 80, 250, 100], [4, 5]]]],
        ['signer_title', [['Managing Director', [0, 100, 200, 120], [5, 6]]]],
      ];

      const result = parseVrduAnnotations(raw);

      expect(result.registration_num).toBe('5765');
      expect(result.registrant_name).toBe('FARA Group Inc.');
      expect(result.file_date).toBe('01/15/2023');
      expect(result.signer_name).toBe('John Doe');
      expect(result.foreign_principle_name).toBe('Republic of Freedonia');
      expect(result.signer_title).toBe('Managing Director');
    });

    it('takes the first text value when multiple exist', () => {
      const raw: [string, [string, unknown[], unknown[]][]][] = [
        ['registration_num', [
          ['5765', [0, 0, 100, 20], [0, 1]],
          ['5765-amended', [100, 0, 200, 20], [1, 2]],
        ]],
      ];

      const result = parseVrduAnnotations(raw);
      expect(result.registration_num).toBe('5765');
    });

    it('handles partial annotations', () => {
      const raw: [string, [string, unknown[], unknown[]][]][] = [
        ['registrant_name', [['Solo Corp', [0, 0, 100, 20], [0, 1]]]],
      ];

      const result = parseVrduAnnotations(raw);
      expect(result.registrant_name).toBe('Solo Corp');
      expect(result.registration_num).toBeUndefined();
      expect(result.file_date).toBeUndefined();
      expect(result.signer_name).toBeUndefined();
      expect(result.foreign_principle_name).toBeUndefined();
      expect(result.signer_title).toBeUndefined();
    });

    it('handles empty annotation array', () => {
      const result = parseVrduAnnotations([]);
      expect(result).toEqual({});
    });

    it('skips annotations with empty values array', () => {
      const raw: [string, [string, unknown[], unknown[]][]][] = [
        ['registration_num', []],
        ['registrant_name', [['Present Corp', [0, 0, 100, 20], [0, 1]]]],
      ];

      const result = parseVrduAnnotations(raw);
      expect(result.registration_num).toBeUndefined();
      expect(result.registrant_name).toBe('Present Corp');
    });
  });

  describe('mapVrduToGroundTruth', () => {
    const annotation: VrduParsedAnnotation = {
      registration_num: '5765',
      registrant_name: 'FARA Group Inc.',
      file_date: '01/15/2023',
      signer_name: 'John Doe',
      foreign_principle_name: 'Republic of Freedonia',
      signer_title: 'Managing Director',
    };

    it('maps registration_num to registration_number', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.fields.registration_number).toBe('5765');
    });

    it('maps registrant_name directly', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.fields.registrant_name).toBe('FARA Group Inc.');
    });

    it('maps file_date directly', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.fields.file_date).toBe('01/15/2023');
    });

    it('maps signer_name directly', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.fields.signer_name).toBe('John Doe');
    });

    it('maps foreign_principle_name to foreign_principal_name (spelling fix)', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.fields.foreign_principal_name).toBe('Republic of Freedonia');
    });

    it('maps signer_title directly', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.fields.signer_title).toBe('Managing Director');
    });

    it('has empty excludeFields', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.excludeFields).toEqual([]);
    });

    it('handles missing/sparse annotations with nulls', () => {
      const sparse: VrduParsedAnnotation = {
        registrant_name: 'Solo Corp',
      };
      const result = mapVrduToGroundTruth('vrdu-002', 'form002.txt', sparse);

      expect(result.fields.registration_number).toBeNull();
      expect(result.fields.registrant_name).toBe('Solo Corp');
      expect(result.fields.file_date).toBeNull();
      expect(result.fields.signer_name).toBeNull();
      expect(result.fields.foreign_principal_name).toBeNull();
      expect(result.fields.signer_title).toBeNull();
    });

    it('handles completely empty annotation', () => {
      const empty: VrduParsedAnnotation = {};
      const result = mapVrduToGroundTruth('vrdu-003', 'form003.txt', empty);

      expect(result.fields.registration_number).toBeNull();
      expect(result.fields.registrant_name).toBeNull();
      expect(result.fields.file_date).toBeNull();
      expect(result.fields.signer_name).toBeNull();
      expect(result.fields.foreign_principal_name).toBeNull();
      expect(result.fields.signer_title).toBeNull();
    });

    it('sets correct metadata', () => {
      const result = mapVrduToGroundTruth('vrdu-001', 'form001.txt', annotation);
      expect(result.id).toBe('vrdu-001');
      expect(result.dataset).toBe('vrdu');
      expect(result.sourceFile).toBe('form001.txt');
      expect(result.documentType).toBe('Registration Form');
    });
  });
});
