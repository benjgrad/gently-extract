// tests/benchmarks/ground-truth-loader.test.ts

import path from 'path';
import fs from 'fs';
import { loadDatasetGroundTruth, loadAllGroundTruth } from './ground-truth-loader';
import { DatasetManifest, GroundTruthDocument } from './benchmark.config';

const FIXTURE_DIR = path.join(__dirname, '__fixtures__', 'ground-truth-loader');

beforeAll(() => {
  // Create temp fixture directories
  const sroieDir = path.join(FIXTURE_DIR, 'sroie');
  const cordDir = path.join(FIXTURE_DIR, 'cord');
  fs.mkdirSync(sroieDir, { recursive: true });
  fs.mkdirSync(cordDir, { recursive: true });

  // SROIE manifest + ground truth
  const sroieManifest: DatasetManifest = {
    dataset: 'sroie',
    documentType: 'Receipt',
    documentCount: 2,
    files: ['gt-001.json', 'gt-002.json'],
  };
  fs.writeFileSync(path.join(sroieDir, 'manifest.json'), JSON.stringify(sroieManifest));

  const sroieGt1: GroundTruthDocument = {
    id: 'sroie-001',
    dataset: 'sroie',
    sourceFile: 'X00016469612.jpg',
    documentType: 'Receipt',
    fields: { merchant_name: 'BOOK TA .K', date: '2018-08-20', total: 3.00 },
    excludeFields: [],
  };
  fs.writeFileSync(path.join(sroieDir, 'gt-001.json'), JSON.stringify(sroieGt1));

  const sroieGt2: GroundTruthDocument = {
    id: 'sroie-002',
    dataset: 'sroie',
    sourceFile: 'X51005711705.jpg',
    documentType: 'Receipt',
    fields: { merchant_name: 'GARDENIA BAKERIES', date: '2018-01-10', total: 22.80 },
    excludeFields: [],
  };
  fs.writeFileSync(path.join(sroieDir, 'gt-002.json'), JSON.stringify(sroieGt2));

  // CORD manifest with no files (empty dataset)
  const cordManifest: DatasetManifest = {
    dataset: 'cord',
    documentType: 'Receipt',
    documentCount: 0,
    files: [],
  };
  fs.writeFileSync(path.join(cordDir, 'manifest.json'), JSON.stringify(cordManifest));
});

afterAll(() => {
  fs.rmSync(FIXTURE_DIR, { recursive: true, force: true });
});

describe('Ground Truth Loader', () => {
  it('loads a dataset with documents', () => {
    const docs = loadDatasetGroundTruth(path.join(FIXTURE_DIR, 'sroie'));
    expect(docs).toHaveLength(2);
    expect(docs[0].id).toBe('sroie-001');
    expect(docs[0].fields.merchant_name).toBe('BOOK TA .K');
    expect(docs[1].id).toBe('sroie-002');
    expect(docs[1].fields.total).toBe(22.80);
  });

  it('returns empty array for dataset with no documents', () => {
    const docs = loadDatasetGroundTruth(path.join(FIXTURE_DIR, 'cord'));
    expect(docs).toHaveLength(0);
  });

  it('throws for missing manifest', () => {
    expect(() => loadDatasetGroundTruth(path.join(FIXTURE_DIR, 'nonexistent'))).toThrow(
      /manifest.json not found/
    );
  });

  it('loadAllGroundTruth loads multiple datasets', () => {
    const all = loadAllGroundTruth({
      sroie: path.join(FIXTURE_DIR, 'sroie'),
      cord: path.join(FIXTURE_DIR, 'cord'),
    });
    expect(all.sroie).toHaveLength(2);
    expect(all.cord).toHaveLength(0);
  });
});
