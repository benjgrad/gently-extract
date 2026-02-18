#!/usr/bin/env bash
# scripts/download-benchmark-data.sh
#
# Downloads ~1,000 documents across 6 datasets for benchmarking.
# Requires: curl, python3, xz, gunzip
#
# Usage: npm run benchmark:download
#        OR: bash scripts/download-benchmark-data.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FIXTURES_DIR="$PROJECT_ROOT/tests/fixtures/public"

# Per-dataset document counts
SROIE_COUNT=150
CORD_COUNT=200
KLEISTER_NDA_COUNT=150
FATURA_COUNT=200
VRDU_COUNT=150
KLEISTER_CHARITY_COUNT=150

TOTAL=$((SROIE_COUNT + CORD_COUNT + KLEISTER_NDA_COUNT + FATURA_COUNT + VRDU_COUNT + KLEISTER_CHARITY_COUNT))

echo "=== Benchmark Data Downloader ==="
echo "Target: $FIXTURES_DIR"
echo "Total documents: $TOTAL"
echo "  SROIE: $SROIE_COUNT | CORD: $CORD_COUNT | Kleister-NDA: $KLEISTER_NDA_COUNT"
echo "  FATURA: $FATURA_COUNT | VRDU: $VRDU_COUNT | Kleister-Charity: $KLEISTER_CHARITY_COUNT"
echo ""

# ---------- SROIE ----------
download_sroie() {
  local dir="$FIXTURES_DIR/sroie"
  local img_dir="$dir/images"
  local key_dir="$dir/key"

  if [ -d "$img_dir" ] && [ "$(ls "$img_dir"/*.jpg 2>/dev/null | wc -l)" -ge "$SROIE_COUNT" ]; then
    echo "[SROIE] Already downloaded ($SROIE_COUNT+ files), skipping."
    return
  fi

  echo "[SROIE] Downloading $SROIE_COUNT docs from GitHub (zzzDavid/ICDAR-2019-SROIE)..."
  mkdir -p "$img_dir" "$key_dir"

  local SROIE_REPO="https://raw.githubusercontent.com/zzzDavid/ICDAR-2019-SROIE/master"
  local count=0

  # Files are named 000.jpg through 625.jpg (zero-padded 3 digits in source)
  for i in $(seq 0 $((SROIE_COUNT - 1))); do
    local src_idx=$(printf "%03d" "$i")
    local dst_idx=$(printf "%04d" "$((i + 1))")

    if curl -sfL "${SROIE_REPO}/data/img/${src_idx}.jpg" -o "$img_dir/${dst_idx}.jpg" 2>/dev/null; then
      count=$((count + 1))
      if [ $((count % 25)) -eq 0 ] || [ "$count" -eq "$SROIE_COUNT" ]; then
        echo "  Downloaded $count/$SROIE_COUNT"
      fi
    else
      echo "  Failed to download ${src_idx}.jpg"
    fi

    curl -sfL "${SROIE_REPO}/data/key/${src_idx}.json" -o "$key_dir/${dst_idx}.json" 2>/dev/null || \
    curl -sfL "${SROIE_REPO}/data/key/${src_idx}.txt" -o "$key_dir/${dst_idx}.txt" 2>/dev/null || true
  done

  echo "[SROIE] Done. $count files downloaded."
}

# ---------- CORD ----------
download_cord() {
  local dir="$FIXTURES_DIR/cord"
  local img_dir="$dir/images"
  local ann_dir="$dir/annotations"

  if [ -d "$img_dir" ] && [ "$(ls "$img_dir"/*.jpg 2>/dev/null | wc -l)" -ge "$CORD_COUNT" ]; then
    echo "[CORD] Already downloaded ($CORD_COUNT+ files), skipping."
    return
  fi

  echo "[CORD] Downloading $CORD_COUNT docs from HuggingFace Datasets Server API..."
  mkdir -p "$img_dir" "$ann_dir"

  # HuggingFace API has a max length per request (~100), so we batch
  local batch_size=100
  local downloaded=0

  for offset in $(seq 0 $batch_size $((CORD_COUNT - 1))); do
    local remaining=$((CORD_COUNT - downloaded))
    local length=$batch_size
    if [ "$remaining" -lt "$length" ]; then
      length=$remaining
    fi

    # Try test split first, then dev split for overflow
    local split="test"
    local api_offset=$offset
    if [ "$offset" -ge 100 ]; then
      split="validation"
      api_offset=$((offset - 100))
    fi

    local API_URL="https://datasets-server.huggingface.co/filter?dataset=naver-clova-ix/cord-v2&config=default&split=${split}&offset=${api_offset}&length=${length}"
    local response
    response=$(curl -sfL "$API_URL") || {
      echo "[CORD] WARNING: API batch at offset $offset failed. Trying Python fallback..."
      download_cord_python
      return
    }

    python3 -c "
import json, sys, urllib.request, os

data = json.loads(sys.stdin.read())
rows = data.get('rows', [])
start = ${downloaded}

for i, row_data in enumerate(rows):
    row = row_data['row']
    idx = f'{start + i + 1:04d}'

    img_url = row['image']['src']
    img_path = os.path.join('${img_dir}', f'receipt_{idx}.jpg')
    try:
        urllib.request.urlretrieve(img_url, img_path)
    except Exception as e:
        print(f'  Failed to download receipt_{idx}.jpg: {e}', file=sys.stderr)
        continue

    gt_str = row['ground_truth']
    gt = json.loads(gt_str) if isinstance(gt_str, str) else gt_str
    ann_path = os.path.join('${ann_dir}', f'receipt_{idx}.json')
    with open(ann_path, 'w') as f:
        json.dump(gt, f, indent=2)

print(len(rows))
" <<< "$response"

    local batch_count
    batch_count=$(python3 -c "
import json, sys
data = json.loads(sys.stdin.read())
print(len(data.get('rows', [])))
" <<< "$response")
    downloaded=$((downloaded + batch_count))
    echo "  Downloaded $downloaded/$CORD_COUNT"

    if [ "$downloaded" -ge "$CORD_COUNT" ]; then
      break
    fi
  done

  echo "[CORD] Done. $downloaded files downloaded."
}

# Fallback: use Python datasets library for CORD
download_cord_python() {
  local img_dir="$FIXTURES_DIR/cord/images"
  local ann_dir="$FIXTURES_DIR/cord/annotations"

  python3 -c "
import json, os, sys

try:
    from datasets import load_dataset
except ImportError:
    print('Install: pip install datasets Pillow', file=sys.stderr)
    sys.exit(1)

# Combine test + validation splits for enough docs
ds_test = load_dataset('naver-clova-ix/cord-v2', split='test')
ds_val = load_dataset('naver-clova-ix/cord-v2', split='validation')

count = 0
target = ${CORD_COUNT}

for ds in [ds_test, ds_val]:
    for i in range(len(ds)):
        if count >= target:
            break
        row = ds[i]
        idx = f'{count + 1:04d}'
        img = row['image']
        img.save(os.path.join('${img_dir}', f'receipt_{idx}.jpg'))
        gt = json.loads(row['ground_truth'])
        with open(os.path.join('${ann_dir}', f'receipt_{idx}.json'), 'w') as f:
            json.dump(gt, f, indent=2)
        count += 1
        if count % 50 == 0:
            print(f'  Downloaded {count}/${CORD_COUNT}')

print(f'[CORD] Done. {count} files downloaded.')
" || echo "[CORD] WARNING: Could not download CORD data."
}

# ---------- Kleister-NDA ----------
download_kleister_nda() {
  local dir="$FIXTURES_DIR/kleister-nda"
  local text_dir="$dir/text"
  local expected_file="$dir/expected.tsv"

  if [ -d "$text_dir" ] && [ "$(ls "$text_dir"/*.txt 2>/dev/null | wc -l)" -ge "$KLEISTER_NDA_COUNT" ]; then
    echo "[Kleister-NDA] Already downloaded ($KLEISTER_NDA_COUNT+ files), skipping."
    return
  fi

  echo "[Kleister-NDA] Downloading $KLEISTER_NDA_COUNT docs from GitHub..."
  mkdir -p "$text_dir"

  local KLEISTER_REPO="https://raw.githubusercontent.com/applicaai/kleister-nda/master"
  local tmp_expected="$dir/expected_combined.tsv"
  local tmp_in="$dir/in_combined.tsv"

  # Download both train and dev-0 splits for enough docs
  echo "  Downloading dev-0 split..."
  curl -sfL "${KLEISTER_REPO}/dev-0/in.tsv.xz" -o "$dir/dev0_in.tsv.xz" || {
    echo "[Kleister-NDA] WARNING: Could not download dev-0 in.tsv.xz."
    return
  }
  curl -sfL "${KLEISTER_REPO}/dev-0/expected.tsv" -o "$dir/dev0_expected.tsv" || {
    echo "[Kleister-NDA] WARNING: Could not download dev-0 expected.tsv."
    return
  }

  echo "  Downloading train split..."
  curl -sfL "${KLEISTER_REPO}/train/in.tsv.xz" -o "$dir/train_in.tsv.xz" || {
    echo "[Kleister-NDA] WARNING: Could not download train in.tsv.xz. Using dev-0 only."
    cp "$dir/dev0_in.tsv.xz" "$dir/in.tsv.xz"
    cp "$dir/dev0_expected.tsv" "$expected_file"
    # Continue with just dev-0
  }
  curl -sfL "${KLEISTER_REPO}/train/expected.tsv" -o "$dir/train_expected.tsv" || true

  # Decompress
  echo "  Decompressing..."
  if command -v xz &>/dev/null; then
    xz -df "$dir/dev0_in.tsv.xz" 2>/dev/null || true
    xz -df "$dir/train_in.tsv.xz" 2>/dev/null || true
  elif command -v unxz &>/dev/null; then
    unxz -f "$dir/dev0_in.tsv.xz" 2>/dev/null || true
    unxz -f "$dir/train_in.tsv.xz" 2>/dev/null || true
  else
    echo "[Kleister-NDA] WARNING: xz not installed. Install with: sudo apt install xz-utils"
    return
  fi

  # Combine splits (dev-0 first, then train)
  > "$tmp_in"
  > "$tmp_expected"
  [ -f "$dir/dev0_in.tsv" ] && cat "$dir/dev0_in.tsv" >> "$tmp_in"
  [ -f "$dir/train_in.tsv" ] && cat "$dir/train_in.tsv" >> "$tmp_in"
  [ -f "$dir/dev0_expected.tsv" ] && cat "$dir/dev0_expected.tsv" >> "$tmp_expected"
  [ -f "$dir/train_expected.tsv" ] && cat "$dir/train_expected.tsv" >> "$tmp_expected"

  # Use combined files
  mv "$tmp_in" "$dir/in.tsv"
  mv "$tmp_expected" "$expected_file"

  # Cleanup temp files
  rm -f "$dir/dev0_in.tsv" "$dir/train_in.tsv" "$dir/dev0_expected.tsv" "$dir/train_expected.tsv"

  # Extract first N documents
  local count=0
  while IFS=$'\t' read -r _filename _keys ocr_text _rest; do
    count=$((count + 1))
    if [ "$count" -gt "$KLEISTER_NDA_COUNT" ]; then
      break
    fi

    local idx=$(printf "%04d" "$count")
    echo "$ocr_text" | sed 's/\\n/\n/g; s/\\f/\n---\n/g; s/\\t/\t/g' > "$text_dir/doc_${idx}.txt"
    if [ $((count % 25)) -eq 0 ] || [ "$count" -eq "$KLEISTER_NDA_COUNT" ]; then
      echo "  Extracted $count/$KLEISTER_NDA_COUNT"
    fi
  done < "$dir/in.tsv"

  echo "[Kleister-NDA] Done. $count documents extracted."
}

# ---------- FATURA ----------
download_fatura() {
  local dir="$FIXTURES_DIR/fatura"
  local img_dir="$dir/images"
  local ann_dir="$dir/annotations"

  if [ -d "$img_dir" ] && [ "$(ls "$img_dir"/*.jpg 2>/dev/null | wc -l)" -ge "$FATURA_COUNT" ]; then
    echo "[FATURA] Already downloaded ($FATURA_COUNT+ files), skipping."
    return
  fi

  echo "[FATURA] Downloading from Zenodo (synthetic invoices)..."
  mkdir -p "$img_dir" "$ann_dir"

  local ZENODO_URL="https://zenodo.org/records/8399453/files/FATURA.zip"
  local tmp_dir="/tmp/fatura-download"
  local zip_file="$tmp_dir/FATURA.zip"

  mkdir -p "$tmp_dir"

  if [ ! -f "$zip_file" ]; then
    echo "  Downloading ZIP (~690MB)... this may take a few minutes."
    curl -L "$ZENODO_URL" -o "$zip_file" || {
      echo "[FATURA] WARNING: Could not download from Zenodo."
      echo "  Manual download: $ZENODO_URL"
      return
    }
  else
    echo "  ZIP already cached at $zip_file"
  fi

  # Extract first N images + annotations using python3
  echo "  Extracting first $FATURA_COUNT documents..."
  python3 -c "
import zipfile, json, os, sys

zip_path = '${zip_file}'
img_dir = '${img_dir}'
ann_dir = '${ann_dir}'
target = ${FATURA_COUNT}

with zipfile.ZipFile(zip_path, 'r') as zf:
    # Find image and annotation files
    all_files = sorted(zf.namelist())
    img_files = [f for f in all_files if f.lower().endswith(('.jpg', '.jpeg', '.png'))]
    ann_files = [f for f in all_files if f.lower().endswith('.json') and 'annotation' in f.lower()]

    # If no separate annotation files, look for a single annotations file
    if not ann_files:
        ann_files = [f for f in all_files if f.lower().endswith('.json')]

    print(f'  Found {len(img_files)} images, {len(ann_files)} annotation files')

    # Try to load a master annotations file
    master_annotations = None
    for af in ann_files:
        if 'annotation' in af.lower() and not af.startswith('__'):
            try:
                with zf.open(af) as f:
                    data = json.loads(f.read())
                    if isinstance(data, dict) and 'images' in data:
                        master_annotations = data
                        print(f'  Using COCO-format annotations from {af}')
                        break
                    elif isinstance(data, list):
                        master_annotations = data
                        print(f'  Using list annotations from {af}')
                        break
            except:
                continue

    count = 0
    for i, img_path in enumerate(img_files[:target]):
        idx = f'{i + 1:04d}'
        basename = os.path.basename(img_path)

        # Extract image
        with zf.open(img_path) as src:
            with open(os.path.join(img_dir, f'{idx}.jpg'), 'wb') as dst:
                dst.write(src.read())

        # Try to find annotation for this image
        img_id = os.path.splitext(basename)[0]

        if master_annotations and isinstance(master_annotations, dict):
            # COCO format: match by image id
            img_entry = None
            for ie in master_annotations.get('images', []):
                if str(ie.get('id', '')) == img_id or ie.get('file_name', '') == basename:
                    img_entry = ie
                    break

            if img_entry:
                img_ann = [a for a in master_annotations.get('annotations', [])
                           if a.get('image_id') == img_entry.get('id')]
                with open(os.path.join(ann_dir, f'{idx}.json'), 'w') as f:
                    json.dump(img_ann, f, indent=2)
        else:
            # Look for individual annotation file
            possible = [img_path.replace('.jpg', '.json').replace('.jpeg', '.json').replace('.png', '.json')]
            for p in possible:
                if p in all_files:
                    with zf.open(p) as src:
                        with open(os.path.join(ann_dir, f'{idx}.json'), 'w') as dst:
                            dst.write(src.read().decode())
                    break

        count += 1
        if count % 50 == 0:
            print(f'  Extracted {count}/{target}')

    print(f'  Extracted {count} documents.')
" || {
    echo "[FATURA] WARNING: Extraction failed."
    return
  }

  echo "[FATURA] Done."
}

# ---------- VRDU ----------
download_vrdu() {
  local dir="$FIXTURES_DIR/vrdu"
  local text_dir="$dir/text"
  local ann_dir="$dir/annotations"

  if [ -d "$text_dir" ] && [ "$(ls "$text_dir"/*.txt 2>/dev/null | wc -l)" -ge "$VRDU_COUNT" ]; then
    echo "[VRDU] Already downloaded ($VRDU_COUNT+ files), skipping."
    return
  fi

  echo "[VRDU] Downloading $VRDU_COUNT docs from GitHub (google-research-datasets/vrdu)..."
  mkdir -p "$text_dir" "$ann_dir"

  local tmp_dir="/tmp/vrdu-download"
  mkdir -p "$tmp_dir"

  # Clone repo (shallow) if not already done
  if [ ! -d "$tmp_dir/vrdu" ]; then
    echo "  Cloning repository (shallow)..."
    git clone --depth 1 https://github.com/google-research-datasets/vrdu.git "$tmp_dir/vrdu" || {
      echo "[VRDU] WARNING: Could not clone repository."
      return
    }
  fi

  # Find the JSONL.gz file
  local jsonl_gz
  jsonl_gz=$(find "$tmp_dir/vrdu" -name "*.jsonl.gz" -o -name "*.jsonl" | head -1)

  if [ -z "$jsonl_gz" ]; then
    echo "[VRDU] WARNING: Could not find JSONL file in repo."
    echo "  Looking for dataset files..."
    find "$tmp_dir/vrdu" -type f -name "*.gz" -o -name "*.jsonl" | head -10
    return
  fi

  echo "  Found dataset: $jsonl_gz"

  # Decompress if needed
  local jsonl_file="${jsonl_gz%.gz}"
  if [[ "$jsonl_gz" == *.gz ]]; then
    echo "  Decompressing..."
    gunzip -kf "$jsonl_gz" 2>/dev/null || gzip -dk "$jsonl_gz" 2>/dev/null || {
      echo "[VRDU] WARNING: Could not decompress. Trying python..."
      python3 -c "
import gzip, shutil
with gzip.open('${jsonl_gz}', 'rb') as f_in:
    with open('${jsonl_file}', 'wb') as f_out:
        shutil.copyfileobj(f_in, f_out)
"
    }
  fi

  # Extract first N docs
  echo "  Extracting documents..."
  python3 -c "
import json, os, sys

jsonl_file = '${jsonl_file}'
text_dir = '${text_dir}'
ann_dir = '${ann_dir}'
target = ${VRDU_COUNT}

count = 0
with open(jsonl_file, 'r') as f:
    for line in f:
        if count >= target:
            break
        try:
            doc = json.loads(line.strip())
        except json.JSONDecodeError:
            continue

        idx = f'{count + 1:04d}'

        # Extract OCR text
        ocr_text = ''
        if 'ocr' in doc and isinstance(doc['ocr'], dict):
            ocr_text = doc['ocr'].get('text', '')
        elif 'text' in doc:
            ocr_text = doc['text']

        if not ocr_text:
            continue

        # Write text file
        with open(os.path.join(text_dir, f'doc_{idx}.txt'), 'w') as tf:
            tf.write(ocr_text)

        # Write annotation file
        annotations = doc.get('annotations', [])
        with open(os.path.join(ann_dir, f'doc_{idx}.json'), 'w') as af:
            json.dump(annotations, af, indent=2)

        count += 1
        if count % 25 == 0:
            print(f'  Extracted {count}/{target}')

print(f'  Extracted {count} documents.')
" || {
    echo "[VRDU] WARNING: Extraction failed."
    return
  }

  echo "[VRDU] Done."
}

# ---------- Kleister-Charity ----------
download_kleister_charity() {
  local dir="$FIXTURES_DIR/kleister-charity"
  local text_dir="$dir/text"
  local expected_file="$dir/expected.tsv"

  if [ -d "$text_dir" ] && [ "$(ls "$text_dir"/*.txt 2>/dev/null | wc -l)" -ge "$KLEISTER_CHARITY_COUNT" ]; then
    echo "[Kleister-Charity] Already downloaded ($KLEISTER_CHARITY_COUNT+ files), skipping."
    return
  fi

  echo "[Kleister-Charity] Downloading $KLEISTER_CHARITY_COUNT docs from GitHub..."
  mkdir -p "$text_dir"

  local KLEISTER_REPO="https://raw.githubusercontent.com/applicaai/kleister-charity/master"

  # Download dev-0 split
  echo "  Downloading dev-0 split..."
  curl -sfL "${KLEISTER_REPO}/dev-0/in.tsv.xz" -o "$dir/in.tsv.xz" || {
    echo "[Kleister-Charity] WARNING: Could not download in.tsv.xz from GitHub."
    echo "  Try: git clone https://github.com/applicaai/kleister-charity.git /tmp/kleister-charity"
    return
  }
  curl -sfL "${KLEISTER_REPO}/dev-0/expected.tsv" -o "$expected_file" || {
    echo "[Kleister-Charity] WARNING: Could not download expected.tsv."
    return
  }

  # Decompress
  echo "  Decompressing in.tsv.xz..."
  if command -v xz &>/dev/null; then
    xz -df "$dir/in.tsv.xz"
  elif command -v unxz &>/dev/null; then
    unxz -f "$dir/in.tsv.xz"
  else
    echo "[Kleister-Charity] WARNING: xz not installed. Install with: sudo apt install xz-utils"
    return
  fi

  # Extract first N documents (same TSV format as Kleister-NDA)
  local count=0
  while IFS=$'\t' read -r _filename _keys ocr_text _rest; do
    count=$((count + 1))
    if [ "$count" -gt "$KLEISTER_CHARITY_COUNT" ]; then
      break
    fi

    local idx=$(printf "%04d" "$count")
    echo "$ocr_text" | sed 's/\\n/\n/g; s/\\f/\n---\n/g; s/\\t/\t/g' > "$text_dir/doc_${idx}.txt"
    if [ $((count % 25)) -eq 0 ] || [ "$count" -eq "$KLEISTER_CHARITY_COUNT" ]; then
      echo "  Extracted $count/$KLEISTER_CHARITY_COUNT"
    fi
  done < "$dir/in.tsv"

  echo "[Kleister-Charity] Done. $count documents extracted."
}

# ---------- Main ----------
echo "--- Downloading SROIE ($SROIE_COUNT docs) ---"
download_sroie
echo ""

echo "--- Downloading CORD ($CORD_COUNT docs) ---"
download_cord
echo ""

echo "--- Downloading Kleister-NDA ($KLEISTER_NDA_COUNT docs) ---"
download_kleister_nda
echo ""

echo "--- Downloading FATURA ($FATURA_COUNT docs) ---"
download_fatura
echo ""

echo "--- Downloading VRDU ($VRDU_COUNT docs) ---"
download_vrdu
echo ""

echo "--- Downloading Kleister-Charity ($KLEISTER_CHARITY_COUNT docs) ---"
download_kleister_charity
echo ""

echo "=== Download complete ($TOTAL documents across 6 datasets) ==="
echo "Next: npm run benchmark:curate"
