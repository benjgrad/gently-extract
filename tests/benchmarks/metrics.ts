// tests/benchmarks/metrics.ts

import {
  GroundTruthValue,
  GroundTruthItem,
  GroundTruthDocument,
  DocumentScore,
  DatasetScore,
  FieldScore,
  BenchmarkReport,
  DatasetName,
} from './benchmark.config';

// --- Field matching ---

/**
 * Score a single field. Returns boolean for scalar fields, number (0-1) for arrays.
 */
export function scoreField(
  expected: GroundTruthValue,
  actual: GroundTruthValue,
  fieldType: 'string' | 'number' | 'date' | 'array'
): boolean | number {
  if (expected === null && actual === null) return true;
  if (expected === null || actual === null) return fieldType === 'array' ? 0 : false;

  switch (fieldType) {
    case 'string':
      return matchString(expected as string, actual as string);
    case 'number':
      return matchNumber(expected, actual);
    case 'date':
      return matchDate(expected as string, actual as string);
    case 'array':
      return matchArray(expected as GroundTruthItem[], actual as GroundTruthItem[] | null);
  }
}

function matchString(expected: string, actual: string): boolean {
  const normE = normalizeString(String(expected));
  const normA = normalizeString(String(actual));

  if (normE === normA) return true;
  if (normE.includes(normA) || normA.includes(normE)) return true;
  if (levenshtein(normE, normA) <= 3) return true;

  // For longer strings (addresses, party names), use token overlap as fallback
  if (normE.length > 10 && normA.length > 10) {
    if (tokenOverlap(normE, normA) >= 0.5) return true;
  }

  return false;
}

function tokenOverlap(a: string, b: string): number {
  const tokensA = new Set(a.split(/[\s,./]+/).filter(Boolean));
  const tokensB = new Set(b.split(/[\s,./]+/).filter(Boolean));
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union > 0 ? intersection / union : 0;
}

function matchNumber(expected: GroundTruthValue, actual: GroundTruthValue): boolean {
  const numE = parseNumber(expected);
  const numA = parseNumber(actual);

  if (numE === null || numA === null) return false;

  const absDiff = Math.abs(numE - numA);
  if (absDiff <= 0.01) return true;

  // Relative tolerance: 1% of expected value for large numbers (financial totals, income, etc.)
  // Only applies when |expected| > 100 to avoid loosening small-number matching
  if (Math.abs(numE) > 100) {
    const relThreshold = Math.abs(numE) * 0.01;
    if (absDiff <= relThreshold) return true;
  }

  return false;
}

function matchDate(expected: string, actual: string): boolean {
  const dateE = parseDate(String(expected));
  const dateA = parseDate(String(actual));

  if (!dateE || !dateA) return false;
  return dateE === dateA;
}

function matchArray(
  expected: GroundTruthItem[],
  actual: GroundTruthItem[] | null
): number {
  if (!actual || actual.length === 0) {
    return Array.isArray(expected) && expected.length === 0 ? 1 : 0;
  }
  if (!Array.isArray(expected) || expected.length === 0) return 0;

  // Greedy best-match: for each expected item, find best matching actual item
  const usedActual = new Set<number>();
  let matched = 0;

  for (const exp of expected) {
    let bestIdx = -1;
    let bestScore = 0;

    for (let i = 0; i < actual.length; i++) {
      if (usedActual.has(i)) continue;
      const score = itemSimilarity(exp, actual[i]);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0 && bestScore >= 0.5) {
      usedActual.add(bestIdx);
      matched++;
    }
  }

  return matched / Math.max(expected.length, actual.length);
}

function itemSimilarity(expected: GroundTruthItem, actual: GroundTruthItem): number {
  const keys = Object.keys(expected);
  if (keys.length === 0) return 0;

  let matches = 0;
  for (const key of keys) {
    const expVal = expected[key];
    const actVal = actual[key];
    if (expVal === null || actVal === null) continue;

    if (typeof expVal === 'number' || typeof actVal === 'number') {
      if (matchNumber(expVal, actVal)) matches++;
    } else {
      if (matchString(String(expVal), String(actVal))) matches++;
    }
  }

  return matches / keys.length;
}

// --- Document scoring ---

export function scoreDocument(
  groundTruth: GroundTruthDocument,
  actual: Record<string, GroundTruthValue>,
  fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'>
): DocumentScore {
  const fieldScores: DocumentScore['fieldScores'] = {};
  let matchedCount = 0;
  let expectedCount = 0;
  let predictedCount = 0;

  for (const [fieldName, expectedValue] of Object.entries(groundTruth.fields)) {
    if (groundTruth.excludeFields.includes(fieldName)) continue;

    const fieldType = fieldTypes[fieldName];
    if (!fieldType) continue;

    const actualValue = actual[fieldName] ?? null;
    const result = scoreField(expectedValue, actualValue, fieldType);
    const matched = typeof result === 'number' ? result >= 0.5 : result;

    fieldScores[fieldName] = {
      expected: expectedValue,
      actual: actualValue,
      matched,
    };

    if (expectedValue !== null) expectedCount++;
    if (actualValue !== null) predictedCount++;
    if (matched && (expectedValue !== null || actualValue !== null)) matchedCount++;
  }

  const precision = predictedCount > 0 ? matchedCount / predictedCount : 0;
  const recall = expectedCount > 0 ? matchedCount / expectedCount : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    documentId: groundTruth.id,
    dataset: groundTruth.dataset,
    fieldScores,
    precision,
    recall,
    f1,
  };
}

// --- Dataset scoring ---

export function scoreDataset(
  dataset: DatasetName,
  documents: DocumentScore[],
  fieldTypes: Record<string, 'string' | 'number' | 'date' | 'array'>
): DatasetScore {
  const fieldScores: FieldScore[] = [];

  for (const [fieldName, fieldType] of Object.entries(fieldTypes)) {
    let totalExpected = 0;
    let totalPredicted = 0;
    let totalMatched = 0;

    for (const doc of documents) {
      const fs = doc.fieldScores[fieldName];
      if (!fs) continue;

      if (fs.expected !== null) totalExpected++;
      if (fs.actual !== null) totalPredicted++;
      // Only count as matched if at least one side is non-null.
      // Null-null pairs are not scored — they have no bearing on precision or recall.
      if (fs.matched && (fs.expected !== null || fs.actual !== null)) totalMatched++;
    }

    const precision = totalPredicted > 0 ? totalMatched / totalPredicted : 0;
    const recall = totalExpected > 0 ? totalMatched / totalExpected : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    fieldScores.push({ fieldName, fieldType, precision, recall, f1, totalExpected, totalPredicted, totalMatched });
  }

  const macroPrecision = documents.reduce((sum, d) => sum + d.precision, 0) / documents.length;
  const macroRecall = documents.reduce((sum, d) => sum + d.recall, 0) / documents.length;
  const macroF1 = documents.reduce((sum, d) => sum + d.f1, 0) / documents.length;

  return {
    dataset,
    documentCount: documents.length,
    fieldScores,
    macroPrecision,
    macroRecall,
    macroF1,
  };
}

// --- Report formatting ---

export function formatReport(report: BenchmarkReport): string {
  const lines: string[] = [];

  lines.push('');
  lines.push('='.repeat(70));
  lines.push(`  Benchmark Report  |  ${report.timestamp}`);
  lines.push('='.repeat(70));

  for (const ds of report.datasets) {
    lines.push('');
    lines.push(`  Dataset: ${ds.dataset}  (${ds.documentCount} documents)`);
    lines.push('-'.repeat(70));
    lines.push(
      '  ' +
      'Field'.padEnd(20) +
      'Type'.padEnd(10) +
      'Precision'.padEnd(12) +
      'Recall'.padEnd(12) +
      'F1'.padEnd(10)
    );
    lines.push('-'.repeat(70));

    for (const fs of ds.fieldScores) {
      lines.push(
        '  ' +
        fs.fieldName.padEnd(20) +
        fs.fieldType.padEnd(10) +
        fs.precision.toFixed(3).padEnd(12) +
        fs.recall.toFixed(3).padEnd(12) +
        fs.f1.toFixed(3).padEnd(10)
      );
    }

    lines.push('-'.repeat(70));
    lines.push(
      '  ' +
      'MACRO'.padEnd(20) +
      ''.padEnd(10) +
      ds.macroPrecision.toFixed(3).padEnd(12) +
      ds.macroRecall.toFixed(3).padEnd(12) +
      ds.macroF1.toFixed(3).padEnd(10)
    );
  }

  lines.push('');
  lines.push('='.repeat(70));
  lines.push(`  Overall F1: ${report.overallF1.toFixed(3)}`);
  lines.push('='.repeat(70));
  lines.push('');

  return lines.join('\n');
}

// --- Helpers ---

function normalizeString(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

function parseNumber(val: GroundTruthValue): number | null {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,]/g, '').trim();
    const num = parseFloat(cleaned);
    return isNaN(num) ? null : num;
  }
  return null;
}

function parseDate(s: string): string | null {
  if (!s) return null;

  const months: Record<string, string> = {
    january: '01', february: '02', march: '03', april: '04',
    may: '05', june: '06', july: '07', august: '08',
    september: '09', october: '10', november: '11', december: '12',
    jan: '01', feb: '02', mar: '03', apr: '04',
    jun: '06', jul: '07', aug: '08',
    sep: '09', oct: '10', nov: '11', dec: '12',
  };

  // ISO: YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  // ISO with slashes: YYYY/MM/DD
  const isoSlashMatch = s.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (isoSlashMatch) return `${isoSlashMatch[1]}-${isoSlashMatch[2]}-${isoSlashMatch[3]}`;

  // Named month first: "January 15, 2024" or "Jan 15, 2024"
  const namedMatch = s.match(/^(\w+)\s+(\d{1,2}),?\s+(\d{4})/i);
  if (namedMatch) {
    const m = months[namedMatch[1].toLowerCase()];
    if (m) return `${namedMatch[3]}-${m}-${namedMatch[2].padStart(2, '0')}`;
  }

  // Day-first named month: "15 January 2024" or "15 Jan 2024"
  const dayFirstMatch = s.match(/^(\d{1,2})\s+(\w+)\s+(\d{4})$/i);
  if (dayFirstMatch) {
    const m = months[dayFirstMatch[2].toLowerCase()];
    if (m) return `${dayFirstMatch[3]}-${m}-${dayFirstMatch[1].padStart(2, '0')}`;
  }

  // Slash format: try both DD/MM/YYYY and MM/DD/YYYY
  const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slashMatch) {
    const a = parseInt(slashMatch[1]);
    const b = parseInt(slashMatch[2]);
    const year = slashMatch[3];

    // If first number > 12, it must be DD/MM/YYYY
    if (a > 12) {
      return `${year}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
    }
    // If second number > 12, it must be MM/DD/YYYY
    if (b > 12) {
      return `${year}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
    }
    // Ambiguous: default to MM/DD/YYYY (US convention)
    return `${year}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
  }

  return null;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }

  return dp[m][n];
}
