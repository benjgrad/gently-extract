// tests/benchmarks/schema-mappers/kleister-charity-mapper.ts

import { GroundTruthDocument } from '../benchmark.config';

/**
 * Raw Kleister-Charity expected.tsv line parsed into key-value pairs.
 * Format: "key1=val1 key2=val2 key3=val3"
 * Compound fields use double-underscore nesting (e.g. address__postcode).
 * Underscores in values represent spaces.
 */
export interface KleisterCharityAnnotation {
  charity_name?: string;       // underscore = space
  charity_number?: string;     // numeric string, keep as string
  address__post_town?: string; // underscore = space
  address__postcode?: string;
  address__street_line?: string; // underscore = space
  income_annually_in_british_pounds?: string;  // numeric string
  spending_annually_in_british_pounds?: string; // numeric string
  report_date?: string;        // YYYY-MM-DD already
}

/**
 * Parse a Kleister-Charity expected.tsv line into structured annotation.
 * Format: "charity_name=Some_Charity charity_number=123456 address__postcode=SW1A_1AA report_date=2023-01-15"
 */
export function parseKleisterCharityLine(line: string): KleisterCharityAnnotation {
  const pairs = line.trim().split(/\s+/);
  const result: KleisterCharityAnnotation = {};

  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;

    const key = pair.substring(0, eqIdx);
    const value = pair.substring(eqIdx + 1);

    switch (key) {
      case 'charity_name':
        result.charity_name = value;
        break;
      case 'charity_number':
        result.charity_number = value;
        break;
      case 'address__post_town':
        result.address__post_town = value;
        break;
      case 'address__postcode':
        result.address__postcode = value;
        break;
      case 'address__street_line':
        result.address__street_line = value;
        break;
      case 'income_annually_in_british_pounds':
        result.income_annually_in_british_pounds = value;
        break;
      case 'spending_annually_in_british_pounds':
        result.spending_annually_in_british_pounds = value;
        break;
      case 'report_date':
        result.report_date = value;
        break;
    }
  }

  return result;
}

/**
 * Map a Kleister-Charity annotation to a GroundTruthDocument (Financial Report schema).
 *
 * Kleister-Charity -> Financial Report mapping:
 *   charity_name                         -> charity_name (underscore -> space)
 *   charity_number                       -> charity_number (as-is)
 *   address__street_line + post_town + postcode -> address (concatenated, underscore -> space)
 *   income_annually_in_british_pounds    -> income (parseFloat)
 *   spending_annually_in_british_pounds  -> spending (parseFloat)
 *   report_date                          -> report_date (as-is)
 */
export function mapKleisterCharityToGroundTruth(
  id: string,
  sourceFile: string,
  raw: KleisterCharityAnnotation
): GroundTruthDocument {
  const addressParts: string[] = [];
  if (raw.address__street_line) addressParts.push(underscoreToSpace(raw.address__street_line));
  if (raw.address__post_town) addressParts.push(underscoreToSpace(raw.address__post_town));
  if (raw.address__postcode) addressParts.push(underscoreToSpace(raw.address__postcode));

  const fields: Record<string, string | number | null> = {
    charity_name: raw.charity_name ? underscoreToSpace(raw.charity_name) : null,
    charity_number: raw.charity_number || null,
    address: addressParts.length > 0 ? addressParts.join(', ') : null,
    income: raw.income_annually_in_british_pounds
      ? parseFloat(raw.income_annually_in_british_pounds)
      : null,
    spending: raw.spending_annually_in_british_pounds
      ? parseFloat(raw.spending_annually_in_british_pounds)
      : null,
    report_date: raw.report_date || null,
  };

  return {
    id,
    dataset: 'kleister-charity',
    sourceFile,
    documentType: 'Financial Report',
    fields,
    excludeFields: [],
  };
}

function underscoreToSpace(s: string): string {
  return s.replace(/_/g, ' ');
}
