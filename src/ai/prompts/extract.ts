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
    '## Extraction Strategy',
    'Before extracting, analyze the document structure:',
    '1. Identify which sections of the document contain each field.',
    '2. For financial fields, look for summary tables or totals sections — not individual line items.',
    '3. For party/entity names, use the FULL legal name including Inc., LLC, Corp., Ltd., etc.',
    '4. For dates, look for explicit labels like "Effective Date:", "Date:", "Report Date:" — not random dates in the body.',
    '',
    '## Rules',
    '1. Extract ONLY fields listed above.',
    '2. For REQUIRED fields that are missing, set to null and note in extraction_notes.',
    '3. Dates: Always output YYYY-MM-DD format. Convert "January 15, 2024" to "2024-01-15", "15/01/2024" to "2024-01-15".',
    '4. Numbers: Output plain numbers without currency symbols, commas, or spaces. "$1,234.56" becomes 1234.56.',
    '5. For party names / entity names, include the complete legal entity name. Do NOT abbreviate.',
    '6. For array fields (like line items), extract ALL items visible in the document, not just the first few.',
    '7. For each field, note WHERE in the document you found it (provenance).',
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
