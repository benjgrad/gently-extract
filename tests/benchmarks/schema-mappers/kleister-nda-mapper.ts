// tests/benchmarks/schema-mappers/kleister-nda-mapper.ts

import { GroundTruthDocument } from '../benchmark.config';

/**
 * Raw Kleister-NDA expected.tsv line parsed into key-value pairs.
 * Format: "key1=val1 key2=val2 key3=val3"
 * Multiple parties appear as repeated "party=..." entries.
 * Underscores in values represent spaces.
 */
export interface KleisterNdaAnnotation {
  effective_date?: string;   // YYYY-MM-DD
  jurisdiction?: string;     // underscore-separated state name
  party: string[];           // one or more parties (underscore-separated)
  term?: string;             // e.g. "11_months" or "2_years"
}

/**
 * Parse a Kleister-NDA expected.tsv line into structured annotation.
 * Format: "effective_date=2023-01-15 jurisdiction=California party=ABC_Corp party=XYZ_Inc term=3_years"
 */
export function parseKleisterLine(line: string): KleisterNdaAnnotation {
  const pairs = line.trim().split(/\s+/);
  const result: KleisterNdaAnnotation = { party: [] };

  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;

    const key = pair.substring(0, eqIdx);
    const value = pair.substring(eqIdx + 1);

    switch (key) {
      case 'effective_date':
        result.effective_date = value;
        break;
      case 'jurisdiction':
        result.jurisdiction = value;
        break;
      case 'party':
        result.party.push(value);
        break;
      case 'term':
        result.term = value;
        break;
    }
  }

  return result;
}

/**
 * Map a Kleister-NDA annotation to a GroundTruthDocument (Contract schema).
 *
 * Kleister-NDA -> Contract mapping:
 *   effective_date -> effective_date (already YYYY-MM-DD)
 *   party (1st)    -> party_a (underscore -> space)
 *   party (2nd)    -> party_b (underscore -> space, if exists)
 *   jurisdiction   -> governing_law (underscore -> space)
 *   term           -> terms_summary (e.g. "11_months" -> "11 months")
 *   contract_number, termination_date, contract_value -> excluded (no ground truth)
 */
export function mapKleisterToGroundTruth(
  id: string,
  sourceFile: string,
  raw: KleisterNdaAnnotation
): GroundTruthDocument {
  const fields: Record<string, string | number | null> = {
    effective_date: raw.effective_date || null,
    party_a: raw.party[0] ? underscoreToSpace(raw.party[0]) : null,
    party_b: raw.party[1] ? underscoreToSpace(raw.party[1]) : null,
    governing_law: raw.jurisdiction ? underscoreToSpace(raw.jurisdiction) : null,
    terms_summary: raw.term ? underscoreToSpace(raw.term) : null,
  };

  return {
    id,
    dataset: 'kleister-nda',
    sourceFile,
    documentType: 'Contract',
    fields,
    excludeFields: ['contract_number', 'termination_date', 'contract_value'],
  };
}

function underscoreToSpace(s: string): string {
  return s.replace(/_/g, ' ');
}
