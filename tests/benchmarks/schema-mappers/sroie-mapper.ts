// tests/benchmarks/schema-mappers/sroie-mapper.ts

import { GroundTruthDocument } from '../benchmark.config';

/**
 * Raw SROIE Task 3 key file format.
 * Each receipt has exactly these 4 fields.
 */
export interface SroieKeyFile {
  company: string;
  date: string;    // DD/MM/YYYY
  address: string;
  total: string;   // numeric string e.g. "4.95"
}

/**
 * Map a SROIE key file to a GroundTruthDocument (Receipt schema).
 *
 * SROIE -> Receipt mapping:
 *   company    -> merchant_name (direct)
 *   date       -> date (parse DD/MM/YYYY to ISO)
 *   total      -> total (parse to number)
 *   address    -> excluded (not in Receipt schema)
 *   items      -> excluded (SROIE doesn't have line items)
 */
export function mapSroieToGroundTruth(
  id: string,
  sourceFile: string,
  raw: SroieKeyFile
): GroundTruthDocument {
  return {
    id,
    dataset: 'sroie',
    sourceFile,
    documentType: 'Receipt',
    fields: {
      merchant_name: raw.company,
      date: parseSroieDate(raw.date),
      total: parseFloat(raw.total),
    },
    excludeFields: ['items', 'subtotal', 'tax', 'payment_method'],
  };
}

/**
 * Parse SROIE date format (DD/MM/YYYY) to ISO (YYYY-MM-DD).
 * Also handles already-ISO dates.
 */
export function parseSroieDate(dateStr: string): string {
  // Already ISO
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;

  const match = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return dateStr; // Return as-is if unparseable

  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}
