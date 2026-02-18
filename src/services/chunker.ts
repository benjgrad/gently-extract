import { ExtractionResult } from './extractor';
import { defaults } from '../config';

export interface ChunkOptions {
  maxTokens?: number;
  overlapTokens?: number;
}

export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.max(1, Math.ceil(text.length / defaults.chunking.charsPerToken));
}

/**
 * Split document text into chunks on section boundaries.
 * Short documents (<maxTokens) return as a single chunk.
 */
export function chunkDocument(text: string, options: ChunkOptions = {}): string[] {
  const maxTokens = options.maxTokens ?? defaults.chunking.maxTokens;
  const overlapTokens = options.overlapTokens ?? defaults.chunking.overlapTokens;

  if (estimateTokens(text) <= maxTokens) {
    return [text];
  }

  // Split on double newlines (section boundaries)
  const sections = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);

  if (sections.length <= 1) {
    // No section boundaries — fall back to hard split
    return hardSplit(text, maxTokens, overlapTokens);
  }

  const chunks: string[] = [];
  let current: string[] = [];
  let currentTokens = 0;

  for (const section of sections) {
    const sectionTokens = estimateTokens(section);

    if (currentTokens + sectionTokens > maxTokens && current.length > 0) {
      chunks.push(current.join('\n\n'));

      // Add overlap: include the last section from current chunk
      const lastSection = current[current.length - 1];
      if (estimateTokens(lastSection) <= overlapTokens) {
        current = [lastSection];
        currentTokens = estimateTokens(lastSection);
      } else {
        current = [];
        currentTokens = 0;
      }
    }

    current.push(section);
    currentTokens += sectionTokens;
  }

  if (current.length > 0) {
    chunks.push(current.join('\n\n'));
  }

  return chunks;
}

function hardSplit(text: string, maxTokens: number, overlapTokens: number): string[] {
  const maxChars = maxTokens * defaults.chunking.charsPerToken;
  const overlapChars = overlapTokens * defaults.chunking.charsPerToken;
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + maxChars, text.length);
    chunks.push(text.slice(start, end));
    if (end >= text.length) break;
    const nextStart = end - overlapChars;
    // Guard: always advance by at least 1 character to avoid infinite loop
    start = Math.max(nextStart, start + 1);
  }

  return chunks;
}

/**
 * Merge extraction results from multiple chunks.
 * Scalar fields: highest confidence wins.
 * Array fields: deduplicate by combining unique items.
 */
export function mergeExtractions(results: ExtractionResult[]): ExtractionResult {
  if (results.length === 1) return results[0];

  const merged: Record<string, unknown> = {};
  const mergedConfidences: Record<string, number> = {};
  const allNotes: string[] = [];

  // Track best confidence per field
  const bestConfidence: Record<string, number> = {};

  for (const result of results) {
    if (result.extraction_notes) {
      allNotes.push(result.extraction_notes);
    }

    for (const [field, value] of Object.entries(result.fields)) {
      const confidence = result.field_confidences[field] ?? 0;

      if (Array.isArray(value)) {
        // Arrays: combine unique items
        const existing = (merged[field] as unknown[] | undefined) || [];
        const combined = [...existing];
        for (const item of value) {
          const serialized = JSON.stringify(item);
          if (!combined.some((e) => JSON.stringify(e) === serialized)) {
            combined.push(item);
          }
        }
        merged[field] = combined;
        mergedConfidences[field] = Math.max(bestConfidence[field] ?? 0, confidence);
      } else {
        // Scalars: highest confidence wins
        if (confidence > (bestConfidence[field] ?? -1)) {
          merged[field] = value;
          mergedConfidences[field] = confidence;
        }
      }

      bestConfidence[field] = Math.max(bestConfidence[field] ?? 0, confidence);
    }
  }

  return {
    fields: merged,
    field_confidences: mergedConfidences,
    field_provenance: null, // Provenance doesn't merge cleanly across chunks
    extraction_notes: allNotes.filter(Boolean).join('; '),
  };
}
