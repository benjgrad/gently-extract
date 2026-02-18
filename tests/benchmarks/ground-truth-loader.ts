// tests/benchmarks/ground-truth-loader.ts

import fs from 'fs';
import path from 'path';
import { DatasetManifest, DatasetName, GroundTruthDocument } from './benchmark.config';

/**
 * Load all ground truth documents for a single dataset directory.
 * Expects manifest.json + gt-*.json files in the directory.
 */
export function loadDatasetGroundTruth(datasetDir: string): GroundTruthDocument[] {
  const manifestPath = path.join(datasetDir, 'manifest.json');

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`manifest.json not found in ${datasetDir}`);
  }

  const manifest: DatasetManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

  return manifest.files.map((filename) => {
    const filePath = path.join(datasetDir, filename);
    const doc: GroundTruthDocument = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return doc;
  });
}

/**
 * Load ground truth for multiple datasets.
 * @param datasetDirs Map of dataset name -> directory path
 */
export function loadAllGroundTruth(
  datasetDirs: Partial<Record<DatasetName, string>>
): Partial<Record<DatasetName, GroundTruthDocument[]>> {
  const result: Partial<Record<DatasetName, GroundTruthDocument[]>> = {};

  for (const [name, dir] of Object.entries(datasetDirs)) {
    result[name as DatasetName] = loadDatasetGroundTruth(dir!);
  }

  return result;
}
