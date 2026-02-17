import { DocumentType, FieldDefinition } from '../../types';

export interface ExtractionPrompt {
  system: string;
  user: string;
}

function formatField(field: FieldDefinition, indent = ''): string {
  const req = field.required ? 'REQUIRED' : 'optional';
  let line = `${indent}- ${field.name} (${field.type}, ${req}): ${field.description}`;

  if (field.type === 'array' && field.items) {
    const subFields = field.items.fields.map((f) => formatField(f, indent + '  ')).join('\n');
    line += '\n' + subFields;
  }

  return line;
}

export function buildExtractionPrompt(type: DocumentType, reviewInstructions?: string | null): ExtractionPrompt {
  const fieldLines = type.extraction_schema.fields.map((f) => formatField(f)).join('\n');

  const system = [
    `You are an ERP data extractor. Extract structured data from a ${type.name} document.`,
    '',
    '## Fields to Extract',
    '',
    fieldLines,
    '',
    '## Rules',
    '1. Extract ONLY fields listed above.',
    '2. For REQUIRED fields that are missing, set to null and note in extraction_notes.',
    '3. Dates in ISO 8601 (YYYY-MM-DD). Numbers without currency symbols.',
    '4. For each field, note WHERE in the document you found it (provenance).',
    '',
    '## Response Format (JSON)',
    'Respond with a single JSON object:',
    '{',
    '  "fields": {"field_name": "value", ...},',
    '  "field_confidences": {"field_name": 0.0 to 1.0, ...},',
    '  "field_provenance": {',
    '    "field_name": {"section": "where found", "text_snippet": "relevant text"}',
    '  },',
    '  "extraction_notes": "Any quality issues, missing data, or ambiguities"',
    '}',
    ...(reviewInstructions ? [
      '',
      '## User Review Instructions',
      'A human reviewer has examined this document and provided the following guidance. Give this strong weight:',
      reviewInstructions,
    ] : []),
  ].join('\n');

  return { system, user: '' };
}
