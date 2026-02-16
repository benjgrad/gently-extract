describe('document profiler', () => {
  const getProfile = () => require('../../src/services/profiler').profileDocument;

  it('counts sections split by double newlines', () => {
    const profile = getProfile();
    const text = 'Section one\n\nSection two\n\nSection three';
    const result = profile(text);
    expect(result.section_count).toBe(3);
  });

  it('counts sections split by horizontal rules', () => {
    const profile = getProfile();
    const text = 'Section one\n---\nSection two\n===\nSection three';
    const result = profile(text);
    expect(result.section_count).toBe(3);
  });

  it('detects table presence with aligned columns', () => {
    const profile = getProfile();
    const text = `Invoice Details

Item          Qty    Price    Amount
-----------------------------------------
Widget A       10   $5.00    $50.00
Widget B        5  $10.00    $50.00

Total: $100.00`;
    const result = profile(text);
    expect(result.has_tables).toBe(true);
  });

  it('detects table presence with tab-separated data', () => {
    const profile = getProfile();
    const text = 'Name\tQty\tPrice\nWidget\t10\t$5.00\nGadget\t5\t$10.00';
    const result = profile(text);
    expect(result.has_tables).toBe(true);
  });

  it('reports no tables for plain text', () => {
    const profile = getProfile();
    const text = 'This is just a regular paragraph of text with no tables.';
    const result = profile(text);
    expect(result.has_tables).toBe(false);
  });

  it('counts words accurately', () => {
    const profile = getProfile();
    const text = 'one two three four five';
    expect(profile(text).word_count).toBe(5);
  });

  it('handles extra whitespace in word count', () => {
    const profile = getProfile();
    const text = '  one   two   three  ';
    expect(profile(text).word_count).toBe(3);
  });

  it('returns complete profile object', () => {
    const profile = getProfile();
    const text = 'Section one\n\nSection two';
    const result = profile(text);

    expect(result).toHaveProperty('section_count');
    expect(result).toHaveProperty('has_tables');
    expect(result).toHaveProperty('word_count');
    expect(result).toHaveProperty('language');
  });

  it('defaults language to english', () => {
    const profile = getProfile();
    const result = profile('hello world');
    expect(result.language).toBe('en');
  });

  it('handles a realistic invoice document', () => {
    const profile = getProfile();
    const invoice = `INVOICE #INV-2024-001
Date: January 15, 2024

From: Acme Supplies Inc.
      123 Industrial Way

Bill To: Widget Corp

Item          Qty    Price    Amount
-----------------------------------------
Office Chairs  10   $249.99  $2,499.90
Standing Desks  5   $599.99  $2,999.95

Subtotal: $5,499.85
Tax (8%): $439.99
Total Due: $5,939.84

Payment Terms: Net 30`;

    const result = profile(invoice);
    expect(result.section_count).toBeGreaterThanOrEqual(3);
    expect(result.has_tables).toBe(true);
    expect(result.word_count).toBeGreaterThan(30);
  });
});
