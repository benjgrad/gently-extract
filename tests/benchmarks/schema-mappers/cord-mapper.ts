// tests/benchmarks/schema-mappers/cord-mapper.ts

import { GroundTruthDocument, GroundTruthItem } from '../benchmark.config';

/**
 * Raw CORD v2 gt_parse structure.
 */
export interface CordAnnotation {
  gt_parse: {
    menu?: CordMenuItem[] | CordMenuItem;
    sub_total?: {
      subtotal_price?: string;
      tax_price?: string;
      discount_price?: string;
      service_price?: string;
      othersvc_price?: string;
      etc?: string;
    };
    total?: {
      total_price?: string;
      total_etc?: string;
      cashprice?: string;
      changeprice?: string;
    };
  };
}

export interface CordMenuItem {
  nm?: string;
  cnt?: string;
  price?: string;
  unitprice?: string;
  discountprice?: string;
  itemsubtotal?: string;
  vatyn?: string;
  sub?: {
    nm?: string;
    cnt?: string;
  };
}

/**
 * Map a CORD annotation to a GroundTruthDocument (Receipt schema).
 *
 * CORD -> Receipt mapping:
 *   menu[].nm        -> items[].description
 *   menu[].cnt       -> items[].quantity (parse to number)
 *   menu[].price     -> items[].price (parse comma-formatted number)
 *   sub_total.subtotal_price -> subtotal
 *   sub_total.tax_price      -> tax
 *   total.total_price        -> total
 *   merchant_name, date, payment_method -> excluded (anonymized/absent in CORD)
 */
export function mapCordToGroundTruth(
  id: string,
  sourceFile: string,
  raw: CordAnnotation
): GroundTruthDocument {
  const parse = raw.gt_parse;

  // menu can be a single dict or an array of dicts — normalize to array
  const rawMenu = parse.menu || [];
  const menuArray: CordMenuItem[] = Array.isArray(rawMenu) ? rawMenu : [rawMenu];

  const items: GroundTruthItem[] = menuArray
    .filter((item) => item.nm) // skip items without a name
    .map((item) => ({
      description: item.nm || '',
      quantity: parseCordNumber(item.cnt) ?? 1,
      price: parseCordNumber(item.price) ?? 0,
    }));

  return {
    id,
    dataset: 'cord',
    sourceFile,
    documentType: 'Receipt',
    fields: {
      items: items.length > 0 ? items : null,
      subtotal: parseCordNumber(parse.sub_total?.subtotal_price),
      tax: parseCordNumber(parse.sub_total?.tax_price),
      total: parseCordNumber(parse.total?.total_price),
    },
    excludeFields: ['merchant_name', 'date', 'payment_method'],
  };
}

/**
 * Parse CORD number format. Numbers use commas as thousands separators
 * (e.g., "58,000" = 58000). Some values may be empty strings.
 */
export function parseCordNumber(val: string | string[] | undefined | null): number | null {
  // Some CORD annotations have arrays of strings (duplicate OCR reads) — take the first
  const str = Array.isArray(val) ? val[0] : val;
  if (!str || str.trim() === '') return null;
  const cleaned = str.replace(/,/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}
