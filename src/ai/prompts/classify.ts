import { DocumentType, DocumentTypeExample } from '../../types';
import { DocumentProfile } from '../../services/profiler';

export interface ClassificationPrompt {
  system: string;
  user: string;
}

export function buildClassificationPrompt(
  types: DocumentType[],
  examples: DocumentTypeExample[],
  profile: DocumentProfile,
  reviewInstructions?: string | null,
): ClassificationPrompt {
  const typeSections = types.map((t) => {
    const config = t.classification_config;
    const lines = [
      `### ${t.name}`,
      `ID: ${t.id}`,
      `Description: ${t.description}`,
      `Keywords: ${config.keywords.join(', ')}`,
      'Structural patterns:',
      ...config.structural_patterns.map((p) => `  - ${p}`),
      `Negative indicators: ${config.negative_indicators.join(', ')}`,
    ];
    return lines.join('\n');
  });

  const examplesByType = new Map<string, DocumentTypeExample[]>();
  for (const ex of examples) {
    const list = examplesByType.get(ex.document_type_id) || [];
    list.push(ex);
    examplesByType.set(ex.document_type_id, list);
  }

  const exampleSections: string[] = [];
  for (const type of types) {
    const typeExamples = examplesByType.get(type.id) || [];
    for (const ex of typeExamples) {
      exampleSections.push(
        `### Example: ${type.name} (${ex.label})\n"""\n${ex.content}\n"""`,
      );
    }
  }

  const profileSection = [
    '## Document Profile',
    `Sections: ${profile.section_count} | Has tables: ${profile.has_tables ? 'yes' : 'no'} | Word count: ${profile.word_count}`,
  ].join('\n');

  const system = [
    'You are a document classifier for an ERP system.',
    '',
    '## Available Document Types',
    '',
    ...typeSections,
    '',
    ...(exampleSections.length > 0 ? ['## Examples', '', ...exampleSections, ''] : []),
    profileSection,
    '',
    '## Instructions',
    'Classify the document below. Respond with JSON:',
    '{',
    '  "document_type_id": "the exact ID from the matching type above, or null if unknown",',
    '  "type_name": "the name of the matching type, or \'unknown\'",',
    '  "confidence": 0.0 to 1.0,',
    '  "reasoning": "Brief explanation"',
    '}',
    '',
    'IMPORTANT: document_type_id must be the exact UUID from the type definitions above (e.g. the value after "ID:"). Do not make up UUIDs.',
    'Be conservative. If ambiguous, use confidence < 0.7.',
    'If no type matches, set type_name to "unknown" and document_type_id to null.',
    ...(reviewInstructions ? [
      '',
      '## User Review Instructions',
      'A human reviewer has examined this document and provided the following guidance. Give this strong weight:',
      reviewInstructions,
    ] : []),
  ].join('\n');

  return { system, user: '' };
}
