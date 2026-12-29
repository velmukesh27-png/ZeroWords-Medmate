# Handwriting reference and tablet photographs

Staff can search Library → Handwriting or use Review handwriting → Compare handwriting while entering a word. Search runs locally against the authorised index. No prescription or typed search is sent to a model. Search results are publisher labels, including spelling variations and non-medicines. They cannot select or approve medicines.

[RxHandBD V3, Md Masudul Islam (2026), Mendeley Data](https://doi.org/10.17632/dsb5r6vskg.3) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). MedMate trimmed labels, sorted records and made 160 px WebP thumbnails. The archive contains 4,463 training and 1,115 test crops. Exact case-sensitive trimmed labels total 1,769. Both splits are visible for reference. Keep test data out of training and tuning.

## Reproduce

Use Node with project dependencies installed, Python 3 and a server-only environment file containing VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Keep keys and original archives out of Git. Run from repository root.

    python scripts/rxhand.py path/to/RxHandBD-ML.zip
    node scripts/rxhand-eval.mjs
    node --env-file=.env scripts/rxhand.mjs

The extractor checks the V3 SHA-256 before writing approved file names. The uploader checks private storage and compares downloaded bytes before publishing the index. The English Tesseract single-word baseline gave 4 exact matches after trimming and lowercasing on 1,115 test crops, including 5 blank outputs in the denominator. This measures isolated words only. No new model was trained.

## Storage and review

Run before deploying to an existing project with legacy medical storage.

    node --env-file=.env scripts/split-media.mjs

This copies indexed package photos and Chennai reference photos to private medicine-packages. It leaves originals in medical for rollback. Future package uploads use medicine-packages. Prescriptions stay in medical. The separate rxhandbd bucket holds only V3 reference material.

Under Library → Packages an administrator opens Tablet photos on a verified package, provides licensed front and back images with credit and submits them. A different pharmacist compares the product and markings and approves or rejects the pair. A rejection removes the pending pointer. The immutable files stay private. An approved pair requires operator intervention for replacement or withdrawal. Remove its approved and pending JSON markers from medicine-tablets to withdraw it. Existing signed URLs can last ten minutes. Never reuse a package path for a different product.

Approved plans use only matching approved tablet photos. Offline copies omit photos. Package-specific practice prompts are skipped for tablet photos. The storage smoke test writes temporary synthetic objects under a unique test key and removes them on completion.

    node --env-file=.env --import tsx scripts/check-tablets.mjs
