# Benchmark Suite

Measures extraction accuracy against public document understanding datasets using real OpenAI API calls.

## Datasets

| Dataset | Type | Documents | Ground Truth Fields | Source |
|---------|------|-----------|---------------------|--------|
| **CORD** | Receipts (images) | 200 | items, subtotal, tax, total | HuggingFace (test+dev) |
| **SROIE** | Receipts (images) | 150 | merchant_name, date, total | GitHub |
| **Kleister-NDA** | NDAs (text) | 150 | effective_date, party_a, party_b, governing_law, terms_summary | GitHub |
| **FATURA** | Invoices (images) | 200 | invoice_number, vendor_name, issue_date, due_date, line_items, subtotal, tax, total_amount | Zenodo |
| **VRDU** | Registration Forms (text) | 150 | registration_number, registrant_name, file_date, signer_name, foreign_principal_name, signer_title | GitHub |
| **Kleister-Charity** | Financial Reports (text) | 150 | charity_name, charity_number, address, income, spending, report_date | GitHub |

**Total: 1,000 documents across 6 datasets**

### Coverage Gap

The system also supports Letters and Purchase Orders via user-defined schemas, but no public datasets with extraction-level ground truth exist for those types. This is documented honestly — benchmarking with synthetic data would be circular.

## Setup

```bash
# 1. Install Python dependencies (for dataset download)
pip install datasets Pillow

# 2. Download raw dataset files (~1,000 docs across 6 datasets)
npm run benchmark:download

# 3. Curate ground truth JSON from raw annotations
npm run benchmark:curate

# 4. Create benchmark database
createdb gently_benchmark
# Or set BENCHMARK_DB_URL to an existing database
```

## Running

```bash
# Requires OPENAI_API_KEY in environment
npm run benchmark

# Adjust concurrency (default: 5 parallel API calls)
BENCHMARK_CONCURRENCY=10 npm run benchmark
```

Output: console table with per-field precision/recall/F1 + JSON report in `tests/benchmarks/reports/`.

## How It Works

1. Loads ground truth from `tests/benchmarks/ground-truth/{dataset}/`
2. Reads source documents from `tests/fixtures/public/{dataset}/`
3. Ingests each document through the full pipeline (classify + extract)
4. Scores extracted fields against ground truth using fuzzy matching
5. Reports per-field and per-dataset F1 scores

## Metrics

- **String matching**: Case-insensitive, whitespace-normalized. Levenshtein distance <= 3 or substring containment counts as a match.
- **Number matching**: Tolerance of +/- 0.01 after stripping currency symbols and commas.
- **Date matching**: Both sides parsed to YYYY-MM-DD before comparison.
- **Array matching**: Greedy best-match per item, score = matched / max(expected, actual).

## Cost

~$2-5 per full run (1,000 documents x gpt-4o-mini, 2 API calls each). Adjust `BENCHMARK_CONCURRENCY` to control throughput vs. rate limits.

## Concurrency

The benchmark runner processes documents in parallel within each dataset:
- Default: 5 concurrent documents (`BENCHMARK_CONCURRENCY=5`)
- Rate-limited API calls automatically retry with exponential backoff
- Progress tracking with ETA displayed per dataset

## Adding a New Dataset

1. Add a download function to `scripts/download-benchmark-data.sh`
2. Create a schema mapper in `tests/benchmarks/schema-mappers/`
3. Add the dataset to `DATASETS` in `tests/benchmarks/benchmark.config.ts`
4. Add curation logic to `scripts/curate-ground-truth.ts`
5. Add a seeder function in `tests/benchmarks/benchmark-runner.ts`
6. Run `npm run benchmark:download && npm run benchmark:curate`
