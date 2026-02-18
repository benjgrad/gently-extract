// tests/benchmarks/schema-mappers/vrdu-mapper.ts

import { GroundTruthDocument } from '../benchmark.config';

/**
 * VRDU Registration Form annotation parsed into key-value pairs.
 * Note: "principle" is the original misspelling in the source dataset.
 */
export interface VrduParsedAnnotation {
  registration_num?: string;
  registrant_name?: string;
  file_date?: string;
  signer_name?: string;
  foreign_principle_name?: string;  // NOTE: misspelled "principle" in source data
  signer_title?: string;
}

/**
 * Parse raw VRDU annotation array into structured annotation.
 * Input format: [[field_name, [[text, bbox, spans], ...]]]
 * For each annotation tuple, take the first text value.
 */
export function parseVrduAnnotations(
  raw: [string, [string, unknown[], unknown[]][]][]
): VrduParsedAnnotation {
  const result: VrduParsedAnnotation = {};

  for (const [fieldName, values] of raw) {
    if (!values || values.length === 0) continue;

    const text = values[0][0]; // first text value from first tuple

    switch (fieldName) {
      case 'registration_num':
        result.registration_num = text;
        break;
      case 'registrant_name':
        result.registrant_name = text;
        break;
      case 'file_date':
        result.file_date = text;
        break;
      case 'signer_name':
        result.signer_name = text;
        break;
      case 'foreign_principle_name':
        result.foreign_principle_name = text;
        break;
      case 'signer_title':
        result.signer_title = text;
        break;
    }
  }

  return result;
}

/**
 * Map a VRDU parsed annotation to a GroundTruthDocument (Registration Form schema).
 *
 * VRDU -> Registration Form mapping:
 *   registration_num        -> registration_number (fix abbreviation)
 *   registrant_name         -> registrant_name (direct)
 *   file_date               -> file_date (direct)
 *   signer_name             -> signer_name (direct)
 *   foreign_principle_name  -> foreign_principal_name (fix spelling: principle -> principal)
 *   signer_title            -> signer_title (direct)
 */
export function mapVrduToGroundTruth(
  id: string,
  sourceFile: string,
  raw: VrduParsedAnnotation
): GroundTruthDocument {
  const fields: Record<string, string | number | null> = {
    registration_number: raw.registration_num || null,
    registrant_name: raw.registrant_name || null,
    file_date: raw.file_date || null,
    signer_name: raw.signer_name || null,
    foreign_principal_name: raw.foreign_principle_name || null,
    signer_title: raw.signer_title || null,
  };

  return {
    id,
    dataset: 'vrdu',
    sourceFile,
    documentType: 'Registration Form',
    fields,
    excludeFields: [],
  };
}
