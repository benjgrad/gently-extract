import { FieldDefinition, FieldProvenance } from '../types';

export interface FlattenedField {
  fieldName: string;
  fieldValue: string | null;
  fieldType: string;
  confidence: number | null;
  sourceSnippet: string | null;
}

/**
 * Flatten extracted fields into individual rows for the extracted_fields table.
 * Scalar fields produce one row each. Array fields with an items schema are
 * recursively expanded into dotted notation (e.g., "line_items.0.description").
 */
export function flattenFieldsForStorage(
  fields: Record<string, unknown>,
  schema: FieldDefinition[],
  fieldConfidences: Record<string, number>,
  fieldProvenance: Record<string, FieldProvenance> | null,
): FlattenedField[] {
  const result: FlattenedField[] = [];

  for (const [fieldName, fieldValue] of Object.entries(fields)) {
    const fieldDef = schema.find((f) => f.name === fieldName);

    flattenField(
      result,
      fieldName,
      fieldValue,
      fieldDef,
      fieldConfidences[fieldName] ?? null,
      fieldProvenance?.[fieldName]?.text_snippet ?? null,
    );
  }

  return result;
}

function flattenField(
  result: FlattenedField[],
  path: string,
  value: unknown,
  fieldDef: FieldDefinition | undefined,
  confidence: number | null,
  sourceSnippet: string | null,
): void {
  // Array field with items schema: recurse into each item
  if (fieldDef?.type === 'array' && fieldDef.items && Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const item = value[i];
      if (item && typeof item === 'object') {
        for (const subFieldDef of fieldDef.items.fields) {
          const subValue = (item as Record<string, unknown>)[subFieldDef.name];
          flattenField(
            result,
            `${path}.${i}.${subFieldDef.name}`,
            subValue,
            subFieldDef,
            confidence,
            sourceSnippet,
          );
        }
      }
    }
    return;
  }

  // Null/undefined array values: skip
  if (fieldDef?.type === 'array' && fieldDef.items && value == null) {
    return;
  }

  // Scalar field (or array without items schema): one row
  result.push({
    fieldName: path,
    fieldValue: value != null ? JSON.stringify(value) : null,
    fieldType: fieldDef?.type ?? 'string',
    confidence,
    sourceSnippet,
  });
}
