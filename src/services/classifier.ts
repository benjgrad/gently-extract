import { AIClient } from '../ai/client';
import { buildClassificationPrompt } from '../ai/prompts/classify';
import { DocumentType, DocumentTypeExample } from '../types';
import { DocumentProfile } from './profiler';

export interface ClassificationResult {
  document_type_id: string | null;
  type_name: string;
  confidence: number;
  reasoning: string;
}

export interface ClassifyOptions {
  confidenceThreshold?: number;
  reviewInstructions?: string | null;
}

export async function classify(
  client: AIClient,
  documentText: string,
  types: DocumentType[],
  examples: DocumentTypeExample[],
  profile: DocumentProfile,
  options: ClassifyOptions = {},
): Promise<ClassificationResult> {
  const threshold = options.confidenceThreshold ?? 0.7;
  const prompt = buildClassificationPrompt(types, examples, profile, options.reviewInstructions);
  const userPrompt = `## Document\n\n${documentText}`;

  const result = await client.chatJSON<ClassificationResult>(prompt.system, userPrompt);

  if (result.confidence < threshold) {
    return {
      ...result,
      document_type_id: null,
      type_name: 'unknown',
    };
  }

  return result;
}
