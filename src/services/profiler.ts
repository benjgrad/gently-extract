export interface DocumentProfile {
  section_count: number;
  has_tables: boolean;
  word_count: number;
  language: string;
}

/**
 * Analyze document text for structural features before classification.
 * Lightweight profiling — no NLP libraries, just pattern matching.
 */
export function profileDocument(text: string): DocumentProfile {
  return {
    section_count: countSections(text),
    has_tables: detectTables(text),
    word_count: countWords(text),
    language: 'en', // Simplified: assume English for take-home scope
  };
}

function countSections(text: string): number {
  // Split on double newlines or horizontal rules (--- or ===)
  const sections = text
    .split(/\n\s*\n|^-{3,}$|^={3,}$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  return Math.max(sections.length, 1);
}

function detectTables(text: string): boolean {
  const lines = text.split('\n');

  // Check for tab-separated data (3+ tabs in multiple lines)
  const tabLines = lines.filter((l) => (l.match(/\t/g) || []).length >= 2);
  if (tabLines.length >= 2) return true;

  // Check for aligned columns: lines with 3+ groups of 2+ spaces between words
  const alignedLines = lines.filter((l) => (l.match(/\S\s{2,}\S/g) || []).length >= 2);
  if (alignedLines.length >= 2) return true;

  // Check for separator lines (dashes or equals)
  const hasSeparator = lines.some((l) => /^[-=]{5,}$/.test(l.trim()));
  if (hasSeparator && alignedLines.length >= 1) return true;

  return false;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
