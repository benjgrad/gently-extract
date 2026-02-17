import { flattenFieldsForStorage, FlattenedField } from '../../src/services/field-flattener';
import { FieldDefinition, FieldProvenance } from '../../src/types';

describe('flattenFieldsForStorage', () => {
  it('passes scalar fields through unchanged', () => {
    const fields = { vendor_name: 'Acme', total: 100 };
    const schema: FieldDefinition[] = [
      { name: 'vendor_name', type: 'string', required: true, description: '' },
      { name: 'total', type: 'number', required: true, description: '' },
    ];
    const confidences = { vendor_name: 0.95, total: 0.9 };
    const provenance = {
      vendor_name: { section: 'header', text_snippet: 'From: Acme' },
      total: { section: 'totals', text_snippet: 'Total: $100' },
    };

    const result = flattenFieldsForStorage(fields, schema, confidences, provenance);

    expect(result).toHaveLength(2);
    expect(result).toContainEqual({
      fieldName: 'vendor_name',
      fieldValue: '"Acme"',
      fieldType: 'string',
      confidence: 0.95,
      sourceSnippet: 'From: Acme',
    });
    expect(result).toContainEqual({
      fieldName: 'total',
      fieldValue: '100',
      fieldType: 'number',
      confidence: 0.9,
      sourceSnippet: 'Total: $100',
    });
  });

  it('flattens array fields to dotted notation', () => {
    const fields = {
      items: [{ description: 'Chair', price: 249.99 }],
    };
    const schema: FieldDefinition[] = [
      {
        name: 'items',
        type: 'array',
        required: true,
        description: '',
        items: {
          fields: [
            { name: 'description', type: 'string', required: true, description: '' },
            { name: 'price', type: 'number', required: true, description: '' },
          ],
        },
      },
    ];

    const result = flattenFieldsForStorage(fields, schema, { items: 0.9 }, null);

    expect(result).toHaveLength(2);
    expect(result).toContainEqual({
      fieldName: 'items.0.description',
      fieldValue: '"Chair"',
      fieldType: 'string',
      confidence: 0.9,
      sourceSnippet: null,
    });
    expect(result).toContainEqual({
      fieldName: 'items.0.price',
      fieldValue: '249.99',
      fieldType: 'number',
      confidence: 0.9,
      sourceSnippet: null,
    });
  });

  it('uses sequential indices for multiple array items', () => {
    const fields = {
      items: [
        { description: 'Chair' },
        { description: 'Desk' },
      ],
    };
    const schema: FieldDefinition[] = [
      {
        name: 'items',
        type: 'array',
        required: true,
        description: '',
        items: {
          fields: [
            { name: 'description', type: 'string', required: true, description: '' },
          ],
        },
      },
    ];

    const result = flattenFieldsForStorage(fields, schema, {}, null);

    expect(result).toHaveLength(2);
    expect(result[0].fieldName).toBe('items.0.description');
    expect(result[0].fieldValue).toBe('"Chair"');
    expect(result[1].fieldName).toBe('items.1.description');
    expect(result[1].fieldValue).toBe('"Desk"');
  });

  it('produces no rows for empty arrays', () => {
    const fields = { items: [] };
    const schema: FieldDefinition[] = [
      {
        name: 'items',
        type: 'array',
        required: true,
        description: '',
        items: {
          fields: [
            { name: 'description', type: 'string', required: true, description: '' },
          ],
        },
      },
    ];

    const result = flattenFieldsForStorage(fields, schema, {}, null);
    expect(result).toHaveLength(0);
  });

  it('produces no rows for null array values', () => {
    const fields = { items: null };
    const schema: FieldDefinition[] = [
      {
        name: 'items',
        type: 'array',
        required: true,
        description: '',
        items: {
          fields: [
            { name: 'description', type: 'string', required: true, description: '' },
          ],
        },
      },
    ];

    const result = flattenFieldsForStorage(fields, schema, {}, null);
    expect(result).toHaveLength(0);
  });

  it('handles mixed scalar and array fields', () => {
    const fields = {
      merchant_name: 'Corner Hardware',
      total: 52.92,
      items: [
        { description: 'Screwdriver', quantity: 2, price: 7.98 },
      ],
    };
    const schema: FieldDefinition[] = [
      { name: 'merchant_name', type: 'string', required: true, description: '' },
      { name: 'total', type: 'number', required: true, description: '' },
      {
        name: 'items',
        type: 'array',
        required: true,
        description: '',
        items: {
          fields: [
            { name: 'description', type: 'string', required: true, description: '' },
            { name: 'quantity', type: 'number', required: true, description: '' },
            { name: 'price', type: 'number', required: true, description: '' },
          ],
        },
      },
    ];

    const result = flattenFieldsForStorage(fields, schema, {}, null);

    // 2 scalar + 3 sub-fields = 5
    expect(result).toHaveLength(5);
    const fieldNames = result.map((r) => r.fieldName);
    expect(fieldNames).toContain('merchant_name');
    expect(fieldNames).toContain('total');
    expect(fieldNames).toContain('items.0.description');
    expect(fieldNames).toContain('items.0.quantity');
    expect(fieldNames).toContain('items.0.price');
  });

  it('propagates confidence and provenance from parent array to sub-fields', () => {
    const fields = {
      items: [{ description: 'Chair' }],
    };
    const schema: FieldDefinition[] = [
      {
        name: 'items',
        type: 'array',
        required: true,
        description: '',
        items: {
          fields: [
            { name: 'description', type: 'string', required: true, description: '' },
          ],
        },
      },
    ];
    const confidences = { items: 0.87 };
    const provenance: Record<string, FieldProvenance> = {
      items: { section: 'line_items', text_snippet: 'Chair  10  $249.99' },
    };

    const result = flattenFieldsForStorage(fields, schema, confidences, provenance);

    expect(result).toHaveLength(1);
    expect(result[0].confidence).toBe(0.87);
    expect(result[0].sourceSnippet).toBe('Chair  10  $249.99');
  });

  it('falls back to scalar behavior for array without items schema', () => {
    const fields = {
      tags: ['urgent', 'review'],
    };
    const schema: FieldDefinition[] = [
      { name: 'tags', type: 'array', required: false, description: '' },
      // No items property
    ];

    const result = flattenFieldsForStorage(fields, schema, {}, null);

    expect(result).toHaveLength(1);
    expect(result[0].fieldName).toBe('tags');
    expect(result[0].fieldValue).toBe('["urgent","review"]');
    expect(result[0].fieldType).toBe('array');
  });

  it('flattens deeply nested arrays recursively', () => {
    const fields = {
      clauses: [
        {
          title: 'Termination',
          sub_clauses: [
            { number: '3.1', text: 'Either party may terminate' },
            { number: '3.2', text: 'With 30 days notice' },
          ],
        },
      ],
    };
    const schema: FieldDefinition[] = [
      {
        name: 'clauses',
        type: 'array',
        required: true,
        description: '',
        items: {
          fields: [
            { name: 'title', type: 'string', required: true, description: '' },
            {
              name: 'sub_clauses',
              type: 'array',
              required: true,
              description: '',
              items: {
                fields: [
                  { name: 'number', type: 'string', required: true, description: '' },
                  { name: 'text', type: 'string', required: true, description: '' },
                ],
              },
            },
          ],
        },
      },
    ];

    const result = flattenFieldsForStorage(fields, schema, { clauses: 0.85 }, null);

    // 1 title + 2 sub_clauses * 2 fields = 5
    expect(result).toHaveLength(5);

    const fieldNames = result.map((r) => r.fieldName);
    expect(fieldNames).toContain('clauses.0.title');
    expect(fieldNames).toContain('clauses.0.sub_clauses.0.number');
    expect(fieldNames).toContain('clauses.0.sub_clauses.0.text');
    expect(fieldNames).toContain('clauses.0.sub_clauses.1.number');
    expect(fieldNames).toContain('clauses.0.sub_clauses.1.text');

    const titleField = result.find((r) => r.fieldName === 'clauses.0.title');
    expect(titleField?.fieldValue).toBe('"Termination"');
    expect(titleField?.fieldType).toBe('string');

    const subClauseField = result.find((r) => r.fieldName === 'clauses.0.sub_clauses.0.text');
    expect(subClauseField?.fieldValue).toBe('"Either party may terminate"');
  });
});
