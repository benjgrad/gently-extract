#!/usr/bin/env ts-node
// scripts/curate-ground-truth.ts
//
// Reads raw dataset annotations from tests/fixtures/public/ and produces
// normalized ground truth JSON files in tests/benchmarks/ground-truth/.
//
// Usage: npx ts-node scripts/curate-ground-truth.ts
//   OR:  npm run benchmark:curate

import fs from 'fs';
import path from 'path';
import { DatasetManifest, DatasetName, GroundTruthDocument } from '../tests/benchmarks/benchmark.config';
import { mapSroieToGroundTruth, SroieKeyFile } from '../tests/benchmarks/schema-mappers/sroie-mapper';
import { mapCordToGroundTruth, CordAnnotation } from '../tests/benchmarks/schema-mappers/cord-mapper';
import { mapKleisterToGroundTruth, parseKleisterLine } from '../tests/benchmarks/schema-mappers/kleister-nda-mapper';
import { mapFaturaToGroundTruth, FaturaRawDocument } from '../tests/benchmarks/schema-mappers/fatura-mapper';
import { mapVrduToGroundTruth, parseVrduAnnotations } from '../tests/benchmarks/schema-mappers/vrdu-mapper';
import { mapKleisterCharityToGroundTruth, parseKleisterCharityLine } from '../tests/benchmarks/schema-mappers/kleister-charity-mapper';

const PROJECT_ROOT = path.resolve(__dirname, '..');
const FIXTURES_DIR = path.join(PROJECT_ROOT, 'tests/fixtures/public');
const GROUND_TRUTH_DIR = path.join(PROJECT_ROOT, 'tests/benchmarks/ground-truth');

// --- SROIE ---

function curateSroie(): GroundTruthDocument[] {
  const keyDir = path.join(FIXTURES_DIR, 'sroie/key');
  if (!fs.existsSync(keyDir)) {
    console.log('[SROIE] No key directory found, skipping.');
    return [];
  }

  const keyFiles = fs.readdirSync(keyDir).filter(f => f.endsWith('.json') || f.endsWith('.txt'));
  if (keyFiles.length === 0) {
    console.log('[SROIE] No key files found, skipping.');
    return [];
  }

  const docs: GroundTruthDocument[] = [];
  for (let i = 0; i < keyFiles.length; i++) {
    const filename = keyFiles[i];
    const filePath = path.join(keyDir, filename);
    const rawContent = fs.readFileSync(filePath, 'utf-8');

    let raw: SroieKeyFile;
    if (filename.endsWith('.json')) {
      raw = JSON.parse(rawContent);
    } else {
      // SROIE .txt key files: 4 lines (company, address, date, total)
      const lines = rawContent.trim().split('\n');
      raw = {
        company: lines[0] || '',
        address: lines[1] || '',
        date: lines[2] || '',
        total: lines[3] || '',
      };
    }

    const fileId = path.basename(filename, path.extname(filename));
    const idx = String(i + 1).padStart(4, '0');
    const sourceFile = `sroie/images/${fileId}.jpg`;

    docs.push(mapSroieToGroundTruth(`sroie-${idx}`, sourceFile, raw));
  }

  console.log(`[SROIE] Curated ${docs.length} documents.`);
  return docs;
}

// --- CORD ---

function curateCord(): GroundTruthDocument[] {
  const annDir = path.join(FIXTURES_DIR, 'cord/annotations');
  if (!fs.existsSync(annDir)) {
    console.log('[CORD] No annotations directory found, skipping.');
    return [];
  }

  const annFiles = fs.readdirSync(annDir)
    .filter(f => f.endsWith('.json'))
    .sort();

  if (annFiles.length === 0) {
    console.log('[CORD] No annotation files found, skipping.');
    return [];
  }

  const docs: GroundTruthDocument[] = [];
  for (let i = 0; i < annFiles.length; i++) {
    const filename = annFiles[i];
    const filePath = path.join(annDir, filename);
    const rawContent = fs.readFileSync(filePath, 'utf-8');
    const raw: CordAnnotation = JSON.parse(rawContent);

    const idx = String(i + 1).padStart(4, '0');
    const sourceFile = `cord/images/${filename.replace('.json', '.jpg')}`;

    docs.push(mapCordToGroundTruth(`cord-${idx}`, sourceFile, raw));
  }

  console.log(`[CORD] Curated ${docs.length} documents.`);
  return docs;
}

// --- Kleister-NDA ---

function curateKleisterNda(): GroundTruthDocument[] {
  const baseDir = path.join(FIXTURES_DIR, 'kleister-nda');
  const expectedFile = path.join(baseDir, 'expected.tsv');
  const textDir = path.join(baseDir, 'text');

  if (!fs.existsSync(expectedFile)) {
    console.log('[Kleister-NDA] No expected.tsv found, skipping.');
    return [];
  }

  if (!fs.existsSync(textDir)) {
    console.log('[Kleister-NDA] No text directory found, skipping.');
    return [];
  }

  const expectedLines = fs.readFileSync(expectedFile, 'utf-8').trim().split('\n');
  const textFiles = fs.readdirSync(textDir)
    .filter(f => f.endsWith('.txt'))
    .sort();

  // Match expected lines to text files by index
  const count = Math.min(expectedLines.length, textFiles.length);
  const docs: GroundTruthDocument[] = [];

  for (let i = 0; i < count; i++) {
    const annotation = parseKleisterLine(expectedLines[i]);
    const idx = String(i + 1).padStart(4, '0');
    const sourceFile = `kleister-nda/text/${textFiles[i]}`;

    docs.push(mapKleisterToGroundTruth(`kleister-nda-${idx}`, sourceFile, annotation));
  }

  console.log(`[Kleister-NDA] Curated ${docs.length} documents.`);
  return docs;
}

// --- FATURA ---

function curateFatura(): GroundTruthDocument[] {
  const annDir = path.join(FIXTURES_DIR, 'fatura/annotations');
  if (!fs.existsSync(annDir)) {
    console.log('[FATURA] No annotations directory found, skipping.');
    return [];
  }

  const annFiles = fs.readdirSync(annDir)
    .filter(f => f.endsWith('.json'))
    .sort();

  if (annFiles.length === 0) {
    console.log('[FATURA] No annotation files found, skipping.');
    return [];
  }

  const docs: GroundTruthDocument[] = [];
  for (let i = 0; i < annFiles.length; i++) {
    const filename = annFiles[i];
    const filePath = path.join(annDir, filename);
    const rawContent = fs.readFileSync(filePath, 'utf-8');
    const raw: FaturaRawDocument = JSON.parse(rawContent);

    const idx = String(i + 1).padStart(4, '0');
    const sourceFile = `fatura/images/${filename.replace('.json', '.jpg')}`;

    docs.push(mapFaturaToGroundTruth(`fatura-${idx}`, sourceFile, raw));
  }

  console.log(`[FATURA] Curated ${docs.length} documents.`);
  return docs;
}

// --- VRDU ---

function curateVrdu(): GroundTruthDocument[] {
  const annDir = path.join(FIXTURES_DIR, 'vrdu/annotations');
  const textDir = path.join(FIXTURES_DIR, 'vrdu/text');

  if (!fs.existsSync(annDir)) {
    console.log('[VRDU] No annotations directory found, skipping.');
    return [];
  }

  if (!fs.existsSync(textDir)) {
    console.log('[VRDU] No text directory found, skipping.');
    return [];
  }

  const annFiles = fs.readdirSync(annDir)
    .filter(f => f.endsWith('.json'))
    .sort();

  if (annFiles.length === 0) {
    console.log('[VRDU] No annotation files found, skipping.');
    return [];
  }

  const docs: GroundTruthDocument[] = [];
  for (let i = 0; i < annFiles.length; i++) {
    const filename = annFiles[i];
    const filePath = path.join(annDir, filename);
    const rawContent = fs.readFileSync(filePath, 'utf-8');
    const rawAnnotations = JSON.parse(rawContent);

    const parsed = parseVrduAnnotations(rawAnnotations);
    const idx = String(i + 1).padStart(4, '0');
    const sourceFile = `vrdu/text/${filename.replace('.json', '.txt')}`;

    docs.push(mapVrduToGroundTruth(`vrdu-${idx}`, sourceFile, parsed));
  }

  console.log(`[VRDU] Curated ${docs.length} documents.`);
  return docs;
}

// --- Kleister-Charity ---

function curateKleisterCharity(): GroundTruthDocument[] {
  const baseDir = path.join(FIXTURES_DIR, 'kleister-charity');
  const expectedFile = path.join(baseDir, 'expected.tsv');
  const textDir = path.join(baseDir, 'text');

  if (!fs.existsSync(expectedFile)) {
    console.log('[Kleister-Charity] No expected.tsv found, skipping.');
    return [];
  }

  if (!fs.existsSync(textDir)) {
    console.log('[Kleister-Charity] No text directory found, skipping.');
    return [];
  }

  const expectedLines = fs.readFileSync(expectedFile, 'utf-8').trim().split('\n');
  const textFiles = fs.readdirSync(textDir)
    .filter(f => f.endsWith('.txt'))
    .sort();

  const count = Math.min(expectedLines.length, textFiles.length);
  const docs: GroundTruthDocument[] = [];

  for (let i = 0; i < count; i++) {
    const annotation = parseKleisterCharityLine(expectedLines[i]);
    const idx = String(i + 1).padStart(4, '0');
    const sourceFile = `kleister-charity/text/${textFiles[i]}`;

    docs.push(mapKleisterCharityToGroundTruth(`kleister-charity-${idx}`, sourceFile, annotation));
  }

  console.log(`[Kleister-Charity] Curated ${docs.length} documents.`);
  return docs;
}

// --- Write ground truth files ---

function writeGroundTruth(dataset: DatasetName, documentType: string, docs: GroundTruthDocument[]): void {
  const dir = path.join(GROUND_TRUTH_DIR, dataset);
  fs.mkdirSync(dir, { recursive: true });

  // Write individual document files
  const files: string[] = [];
  for (let i = 0; i < docs.length; i++) {
    const idx = String(i + 1).padStart(4, '0');
    const filename = `gt-${idx}.json`;
    const filePath = path.join(dir, filename);
    fs.writeFileSync(filePath, JSON.stringify(docs[i], null, 2) + '\n');
    files.push(filename);
  }

  // Write manifest
  const manifest: DatasetManifest = {
    dataset,
    documentType,
    documentCount: docs.length,
    files,
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  console.log(`  Wrote ${files.length} ground truth files + manifest to ${dir}`);
}

// --- Main ---

function main(): void {
  console.log('=== Ground Truth Curation ===\n');

  const sroieDocs = curateSroie();
  if (sroieDocs.length > 0) writeGroundTruth('sroie', 'Receipt', sroieDocs);

  const cordDocs = curateCord();
  if (cordDocs.length > 0) writeGroundTruth('cord', 'Receipt', cordDocs);

  const kleisterDocs = curateKleisterNda();
  if (kleisterDocs.length > 0) writeGroundTruth('kleister-nda', 'Contract', kleisterDocs);

  const faturaDocs = curateFatura();
  if (faturaDocs.length > 0) writeGroundTruth('fatura', 'Invoice', faturaDocs);

  const vrduDocs = curateVrdu();
  if (vrduDocs.length > 0) writeGroundTruth('vrdu', 'Registration Form', vrduDocs);

  const charityDocs = curateKleisterCharity();
  if (charityDocs.length > 0) writeGroundTruth('kleister-charity', 'Financial Report', charityDocs);

  const total = sroieDocs.length + cordDocs.length + kleisterDocs.length +
    faturaDocs.length + vrduDocs.length + charityDocs.length;
  console.log(`\n=== Done. ${total} ground truth documents curated. ===`);

  if (total === 0) {
    console.log('\nNo raw data found. Run `npm run benchmark:download` first.');
    process.exit(1);
  }
}

main();
