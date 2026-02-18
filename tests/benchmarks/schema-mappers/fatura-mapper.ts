// tests/benchmarks/schema-mappers/fatura-mapper.ts

import { GroundTruthDocument, GroundTruthItem } from '../benchmark.config';

/**
 * Raw FATURA annotation: an array of labeled fields.
 */
export interface FaturaAnnotation {
  label: string; // e.g. "NUMBER", "DATE", "SELLER_NAME", etc.
  value: string; // the text value
}

export type FaturaRawDocument = FaturaAnnotation[];

/**
 * Map a FATURA annotation to a GroundTruthDocument (Invoice schema).
 *
 * FATURA -> Invoice mapping:
 *   NUMBER      -> invoice_number (string)
 *   SELLER_NAME -> vendor_name (string)
 *   DATE        -> issue_date (string, as-is)
 *   DUE_DATE    -> due_date (string, as-is)
 *   TABLE       -> line_items (array, parse JSON string)
 *   SUB-TOTAL   -> subtotal (number, parse)
 *   TAX         -> tax (number, parse)
 *   TOTAL       -> total_amount (number, parse)
 *   currency, payment_terms -> excluded (not in FATURA ground truth)
 */
export function mapFaturaToGroundTruth(
  id: string,
  sourceFile: string,
  raw: FaturaRawDocument
): GroundTruthDocument {
  // Build a lookup from label to value for easy access
  const lookup = new Map<string, string>();
  for (const entry of raw) {
    lookup.set(entry.label, entry.value);
  }

  // Parse TABLE JSON into line_items
  let lineItems: GroundTruthItem[] | null = null;
  const tableVal = lookup.get('TABLE');
  if (tableVal) {
    try {
      const parsed = JSON.parse(tableVal);
      if (Array.isArray(parsed) && parsed.length > 0) {
        lineItems = parsed.map((item: Record<string, unknown>) => ({
          description: (item.description as string) || '',
          quantity: parseFaturaNumber(String(item.quantity ?? '')) ?? 0,
          unit_price: parseFaturaNumber(String(item.unit_price ?? '')) ?? 0,
        }));
      }
    } catch {
      // Malformed JSON — treat as no line items
      lineItems = null;
    }
  }

  return {
    id,
    dataset: 'fatura',
    sourceFile,
    documentType: 'Invoice',
    fields: {
      invoice_number: lookup.get('NUMBER') ?? null,
      vendor_name: lookup.get('SELLER_NAME') ?? null,
      issue_date: lookup.get('DATE') ?? null,
      due_date: lookup.get('DUE_DATE') ?? null,
      line_items: lineItems,
      subtotal: parseFaturaNumber(lookup.get('SUB-TOTAL')),
      tax: parseFaturaNumber(lookup.get('TAX')),
      total_amount: parseFaturaNumber(lookup.get('TOTAL')),
    },
    excludeFields: ['currency', 'payment_terms'],
  };
}

/**
 * Parse FATURA number format. Numbers may use commas as thousands separators
 * (e.g., "1,250.00" = 1250). Some values may be empty strings.
 */
export function parseFaturaNumber(val: string | undefined | null): number | null {
  if (!val || val.trim() === '') return null;
  const cleaned = val.replace(/,/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}
