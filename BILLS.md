# Pharmacy bill recognition

Staff can open Library → Pharmacy bills, choose a fictional English printed bill and select Detect medicine lines. Inspect the full page, cropped lines and warnings. A catalogue lookup sends only the chosen reference word as the search query. Search may return unrelated products, multiple strengths and forms. No medicine or plan is saved.

## Development benchmark

[ClaimSense by devanxh](https://huggingface.co/datasets/devanxh/claimsense-health-claims), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Rendered synthetic text as JPEG images using Consolas. Odd pages were downscaled, rotated, blurred and compressed. The two groups have different bills. The sample JPEG is a fictional rendering of test_original, for software testing only.

104 English pharmacy bills, 326 pharmacy-labelled items. Four test examples and 100 from the train split selected with seed 8621. No training. Rules were adjusted after inspecting examples and false positives, so these are development results. No evaluation on real photos. The labels can include generic descriptions or supplies and lack unique product IDs.

| Input | Description anywhere | Description in flagged rows | Leading name hits | Suggested words |
|---|---:|---:|---:|---:|
| Original source text |310|282|241|268|
| Bundled best_int |210|188|241|267|
| tessdata_fast |219|194|239|262|

Description checks require a complete contiguous span within one line after normalising case, spaces and dots following letters. Even source text differs from 16 labels. Name scoring compares the first alphabetic word after common dosage forms against suggested catalogue tokens on the same bill, consuming each suggestion once. A correct word may still have wrong strength, formulation, ingredients or row. There are 85 missed labels and 26 unmatched suggestions with the bundled model. Check all lines manually.

## Reproduction on Windows

1. Place train.jsonl, test_original.jsonl and test_hard.jsonl from ClaimSense in .workflows. Use the existing private India catalogue export .workflows/products.json.gz. Its checksum and 215,687 rows are validated. The public brand list supplements it.
2. Install dependencies with pnpm install, run pnpm build and run python scripts/bill-images.py with Pillow and Consolas available.
3. Run node scripts/bill-ocr.mjs. For comparison gzip [English tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast/blob/main/eng.traineddata) as .workflows/bills/fast/eng.traineddata.gz and run node scripts/bill-ocr.mjs fast.
4. Run node --import tsx scripts/evaluate-bills.mjs for .workflows/bills/results.csv. Both runs use Tesseract.js single-block English OCR locally. Browser canvas decoding may differ slightly.
