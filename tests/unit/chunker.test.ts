import path from 'path';
import fs from 'fs';

describe('chunker', () => {
  let chunkDocument: typeof import('../../src/services/chunker').chunkDocument;
  let mergeExtractions: typeof import('../../src/services/chunker').mergeExtractions;
  let estimateTokens: typeof import('../../src/services/chunker').estimateTokens;

  const fixturesDir = path.join(__dirname, '..', 'fixtures');

  beforeAll(() => {
    const mod = require('../../src/services/chunker');
    chunkDocument = mod.chunkDocument;
    mergeExtractions = mod.mergeExtractions;
    estimateTokens = mod.estimateTokens;
  });

  it('returns single chunk for short documents (<10000 tokens)', () => {
    const text = 'Short document with just a few words.';
    const chunks = chunkDocument(text);

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBe(text);
  });

  it('splits long documents on section boundaries', () => {
    // Create a document with clear sections, each ~1500 tokens (6000 chars)
    const section = 'word '.repeat(1500); // ~1500 tokens
    const text = `Section One\n\n${section}\n\nSection Two\n\n${section}\n\nSection Three\n\n${section}`;

    const chunks = chunkDocument(text, { maxTokens: 2000 });

    expect(chunks.length).toBeGreaterThan(1);
    // Each chunk should be within token limit
    for (const chunk of chunks) {
      expect(estimateTokens(chunk)).toBeLessThanOrEqual(2200); // Allow some slack for overlap
    }
  });

  it('preserves complete sections when possible', () => {
    const smallSection = 'This is a small section with some content.';
    const text = `${smallSection}\n\n${smallSection}\n\n${smallSection}`;

    const chunks = chunkDocument(text, { maxTokens: 3000 });

    // Should keep it as one chunk since total is well under limit
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain(smallSection);
  });

  it('estimates token count correctly (~text.length/4)', () => {
    const text = 'a'.repeat(400);
    expect(estimateTokens(text)).toBe(100);
  });

  it('handles realistic invoice fixture', () => {
    const invoice = fs.readFileSync(path.join(fixturesDir, 'sample-invoice.txt'), 'utf-8');
    const chunks = chunkDocument(invoice);

    // Invoice is short enough for single chunk
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toContain('INVOICE');
  });

  it('handles empty text', () => {
    const chunks = chunkDocument('');
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBe('');
  });

  describe('edge cases', () => {
    it('handles whitespace-only documents', () => {
      const chunks = chunkDocument('   \n\n   \t  ');
      expect(chunks).toHaveLength(1);
    });

    it('triggers hardSplit for single very long line with no section boundaries', () => {
      // Create a document that exceeds maxTokens but has no section breaks
      const longLine = 'x'.repeat(1000); // ~250 tokens
      const chunks = chunkDocument(longLine, { maxTokens: 100 });

      expect(chunks.length).toBeGreaterThan(1);
      // All content should be preserved across chunks
      const totalContent = chunks.reduce((acc, c) => acc + c.length, 0);
      expect(totalContent).toBeGreaterThanOrEqual(longLine.length);
    });

    it('hardSplit produces overlapping chunks', () => {
      const longLine = 'abcdefghij'.repeat(200); // 2000 chars = ~500 tokens
      const chunks = chunkDocument(longLine, { maxTokens: 200, overlapTokens: 50 });

      expect(chunks.length).toBeGreaterThan(1);
      // The end of chunk[0] should overlap with the start of chunk[1]
      const overlapChars = 50 * 4; // overlapTokens * charsPerToken
      const chunk0End = chunks[0].slice(-overlapChars);
      expect(chunks[1].startsWith(chunk0End)).toBe(true);
    });

    it('estimateTokens returns 1 for very short non-empty text', () => {
      expect(estimateTokens('a')).toBe(1);
      expect(estimateTokens('ab')).toBe(1);
      expect(estimateTokens('abc')).toBe(1);
    });

    it('estimateTokens returns 0 for empty string', () => {
      expect(estimateTokens('')).toBe(0);
    });
  });

  describe('mergeExtractions', () => {
    it('takes highest confidence for scalar fields', () => {
      const results = [
        {
          fields: { invoice_number: 'INV-001', vendor_name: 'Acme' },
          field_confidences: { invoice_number: 0.8, vendor_name: 0.95 },
          field_provenance: null,
          extraction_notes: '',
        },
        {
          fields: { invoice_number: 'INV-001', vendor_name: 'Acme Corp' },
          field_confidences: { invoice_number: 0.95, vendor_name: 0.7 },
          field_provenance: null,
          extraction_notes: '',
        },
      ];

      const merged = mergeExtractions(results);

      // invoice_number: second has higher confidence
      expect(merged.fields.invoice_number).toBe('INV-001');
      expect(merged.field_confidences.invoice_number).toBe(0.95);
      // vendor_name: first has higher confidence
      expect(merged.fields.vendor_name).toBe('Acme');
      expect(merged.field_confidences.vendor_name).toBe(0.95);
    });

    it('deduplicates arrays by combining unique items', () => {
      const results = [
        {
          fields: {
            line_items: [
              { description: 'Widget A', quantity: 10 },
            ],
          },
          field_confidences: { line_items: 0.9 },
          field_provenance: null,
          extraction_notes: '',
        },
        {
          fields: {
            line_items: [
              { description: 'Widget A', quantity: 10 },
              { description: 'Widget B', quantity: 5 },
            ],
          },
          field_confidences: { line_items: 0.85 },
          field_provenance: null,
          extraction_notes: '',
        },
      ];

      const merged = mergeExtractions(results);
      const items = merged.fields.line_items as any[];

      // Should have both unique items
      expect(items).toHaveLength(2);
      expect(items.some((i: any) => i.description === 'Widget A')).toBe(true);
      expect(items.some((i: any) => i.description === 'Widget B')).toBe(true);
    });

    it('returns single result unchanged', () => {
      const result = {
        fields: { invoice_number: 'INV-001' },
        field_confidences: { invoice_number: 0.95 },
        field_provenance: null,
        extraction_notes: 'Some note',
      };

      const merged = mergeExtractions([result]);
      expect(merged).toEqual(result);
    });
  });
});
