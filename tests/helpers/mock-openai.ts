/**
 * Deterministic mock responses for OpenAI API calls.
 * Used across classifier, extractor, and embedder tests.
 */

export function mockClassificationResponse(overrides: Partial<{
  document_type_id: string | null;
  type_name: string;
  confidence: number;
  reasoning: string;
}> = {}) {
  return {
    document_type_id: overrides.document_type_id ?? 'type-uuid-1',
    type_name: overrides.type_name ?? 'Invoice',
    confidence: overrides.confidence ?? 0.92,
    reasoning: overrides.reasoning ?? 'Contains invoice number, line items with quantities and prices, and payment terms.',
  };
}

export function mockExtractionResponse(overrides: Partial<{
  fields: Record<string, unknown>;
  field_confidences: Record<string, number>;
  field_provenance: Record<string, { section: string; text_snippet: string }>;
  extraction_notes: string;
}> = {}) {
  return {
    fields: overrides.fields ?? {
      invoice_number: 'INV-2024-001',
      vendor_name: 'Acme Corp',
      total_amount: 108.00,
      line_items: [
        { description: 'Widget A', quantity: 10, unit_price: 5.00, amount: 50.00 },
        { description: 'Widget B', quantity: 5, unit_price: 10.00, amount: 50.00 },
      ],
    },
    field_confidences: overrides.field_confidences ?? {
      invoice_number: 0.98,
      vendor_name: 0.95,
      total_amount: 0.97,
      line_items: 0.90,
    },
    field_provenance: overrides.field_provenance ?? {
      invoice_number: { section: 'header', text_snippet: 'INVOICE #INV-2024-001' },
      vendor_name: { section: 'header', text_snippet: 'From: Acme Corp' },
      total_amount: { section: 'totals', text_snippet: 'Total Due: $108.00' },
    },
    extraction_notes: overrides.extraction_notes ?? '',
  };
}

export function mockEmbeddingResponse(dimensions = 1536): number[] {
  // Deterministic vector: normalized random-looking values
  const vector: number[] = [];
  for (let i = 0; i < dimensions; i++) {
    vector.push(Math.sin(i * 0.1) * 0.5);
  }
  return vector;
}
