# Pharmacy bill recognition

Staff can open Library → Pharmacy bills, choose a fictional English printed bill and select Fill bill list. Inspect the full page, cropped lines and warnings. A catalogue lookup sends the displayed name and any manually entered strength as the search query. Search may return unrelated products, multiple strengths and forms. No medicine or plan is saved.

## Previous development benchmark (9006315)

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


## Editable bill lists

Staff can correct, move, remove or add draft items. The image stays in the browser and drafts clear on leaving or rescanning. Strength is deliberately blank. Do not infer treatment from a purchase.

Using the same bundled OCR, the original 104 pages improved from 241/326 to 253/326 leading word matches, with 279 suggestions. The new rules also identified 9/9 labelled glucometer strip entries as supplies.

For a second test, append --fresh to the Python rendering and evaluation commands and use node scripts/bill-ocr.mjs default --fresh. This selects 104 additional unique English records from ClaimSense excluding exact original documents. Templates may overlap. Compare against the detector in commit 9006315 on identical OCR output.

| Fresh set | Previous | Updated |
|---|---:|---:|
| Leading catalogue word hits out of 308 labels | 214 | 237 |
| Suggested words | 249 | 272 |
| Full descriptions present on retained medicine lines | 170 | 189 |
| Glucometer strips routed to supplies | 0/8 | 8/8 |

The editable list recovered the first name word for 258 of 308 labels, including entries without a catalogue hit. There were 309 draft medicine rows. The strip metric counts matching supply rows on the same page across all categories, including items labelled pharmacy. In a separate offline extraction test, only 51 of 173 labels with explicit units had both the leading name and correct unit value recovered. Do not use the experimental numeric extraction for automatic entry. No product ID, dosage or clinical accuracy has been established.

## Numerical review and exact matching

Re-run rendering, default OCR and scoring with --fresh or --mixed. The latter uses 104 additional distinct documents in Tahoma, Segoe UI, Georgia and Calibri Bold. For example, run python scripts/bill-images.py --mixed, node scripts/bill-ocr.mjs default --mixed and node --import tsx scripts/evaluate-bills.mjs --mixed. OCR caches must include word coordinates. scripts/digit-templates.py generates digit masks with Pillow. The digit reader compares isolated integer glyphs with six font families. The UI shows a tentative number or falls back to a single parsed OCR value. Strength still requires explicit entry.

| Synthetic set | Original leading word and value | Updated | Same leading word with any suggested value |
|---|---:|---:|---:|
| Fresh, Consolas, 104 bills |51/173|126/173|131|
| Mixed fonts, 104 bills |129/193|159/193|159|

Denominators include only pharmacy-labelled lines with an explicit supported unit. This scores the first name word and value with unit once per label on the same page. Wrong rows, brands and extra predictions are possible. These are development measurements, with repeated layouts and one font shared with the digit features in the first set. The second set was used to check changes, so it is not an independent clinical evaluation.

Run node --import tsx scripts/test-bill-identity.mjs with the local catalogue and Chennai images. Ten synthetic pages of ten items sampled at fixed intervals from simple alphabetic brands with integer mg tablet or capsule presentations. The first broad lookup result identified 96/100 product IDs. With the correct manufacturer provided, the new four-field matcher identified 100/100. This compares workflows with different information. It is not measured manufacturer extraction. The app requires review, does not populate a treatment plan and never sends the image for recognition.

Local photo tests simulated approved records using complete metadata from 22 Pharmassist entries. 18 linked to their expected JPEG, checked by hash and decoder. These tests change no database flags. In production a unique verified library record is required. Only published tablet images display. A package picture is not a loose tablet photo.
