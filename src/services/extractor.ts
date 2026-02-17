import { AIClient } from '../ai/client';
import { buildExtractionPrompt } from '../ai/prompts/extract';
import { DocumentType, FieldProvenance } from '../types';

export interface ExtractionResult {
  fields: Record<string, unknown>;
  field_confidences: Record<string, number>;
  field_provenance: Record<string, FieldProvenance> | null;
  extraction_notes: string;
}

export interface ExtractOptions {
  reviewInstructions?: string | null;
}

export async function extract(
  client: AIClient,
  documentText: string,
  type: DocumentType,
  options: ExtractOptions = {},
): Promise<ExtractionResult> {
  const prompt = buildExtractionPrompt(type, options.reviewInstructions);
  const userPrompt = `## Document\n\n${documentText}`;

  const raw = await client.chatJSON<ExtractionResult>(prompt.system, userPrompt);

  // Validate required fields and fill missing ones with null
  const missingRequired: string[] = [];
  const fields = { ...raw.fields };

  for (const fieldDef of type.extraction_schema.fields) {
    if (!(fieldDef.name in fields) || fields[fieldDef.name] === undefined) {
      fields[fieldDef.name] = null;
      if (fieldDef.required) {
        missingRequired.push(fieldDef.name);
      }
    }
  }

  let notes = raw.extraction_notes || '';
  if (missingRequired.length > 0) {
    const missing = `Missing required fields: ${missingRequired.join(', ')}`;
    notes = notes ? `${notes}; ${missing}` : missing;
  }

  return {
    fields,
    field_confidences: raw.field_confidences || {},
    field_provenance: raw.field_provenance || null,
    extraction_notes: notes,
  };
}
