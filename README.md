# Zero Words MedMate 4.0
Vercel release for fictional test data. No demo logins or prescription text recognition. The patient uploads a photo, a verified pharmacist manually checks the original, enters one schedule per medicine and publishes the group. Test only with fictional data. Hosted uploads are visible to verified pharmacists. A patient must not rely on this prototype for medical decisions.

## Setup
1. On the existing Supabase project with migrations 001 and 002, run only supabase/migrations/003_multiple_medicines.sql once in SQL Editor. For an entirely empty Supabase project run supabase/setup-fresh.sql instead. Keep the medical bucket private.
2. Import the contents of this directory as a private GitHub repository. In Vercel use Vite, Node 24, pnpm run build and dist. Keep api beside src at repository root. Use the Node serverless function in api/[action].ts. Plain static hosting will not run it.
3. Add VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY in Vercel settings. Only the last is secret. Replace exposed credentials before deployment. Never prefix a secret with VITE_.
4. Deploy. Set Supabase Authentication URL Configuration Site URL to the production HTTPS origin and allow the exact URLs ending in / and /reset. Google Cloud OAuth redirect URI stays the Supabase callback from Authentication > Providers > Google.
5. Check /api/config, Google login, refresh, upload and approve with separate accounts. The local catalogue and accounts do not migrate. Set up a pharmacist through the administrator portal and register and verify packages.
6. For local use install Node 24 and pnpm, copy .env.example to .env.local, fill in the three settings, then run pnpm install --frozen-lockfile and pnpm dev. Open http://127.0.0.1:5186/ and allow this URL and /reset in Supabase. On Windows, Start-MedMate.ps1 also supports the private MedMate staging.env in LocalAppData. The frontend and API run together on loopback.

## Features and boundaries
React + TypeScript + Vite, Express on Vercel, Zod input validation, Sharp image processing, Supabase Auth + PostgreSQL + private Storage. Pictorial guidance, local narration templates, device speech or eSpeak fallback and prerecorded ElevenLabs navigation and practice prompts. No external AI receives prescription images in this build. No trained clinical model or arbitrary handwriting recognition. No public health-data deployment without a separate privacy and security review.

## Shared catalogue
Use this same checkout and Start-MedMate.ps1 for the connected local app and Vercel for production. Both read the same Supabase project. Writes on either side affect the same records. The separate workshop is intentionally isolated. Never commit credentials or cache signed image URLs.

Administrators and pharmacists open Library. Packages are stored in medicines, medicine_images and dataset_sources with photos in the private medical bucket. An administrator can register another licensed package. Only a pharmacist can verify a package. Never approve based solely on search similarity or a reference photograph. Patients see the selected package on approved plans. Keep demo data fictional. Retired QA records are excluded.

Drug reference uses a public snapshot of US RxNorm clinical drug names and RxCUIs. This is a dictionary, not Indian brand coverage. Reference queries run in the browser and never send prescription information to RxNav. Refresh deliberately with pnpm reference:refresh, run pnpm test and review the diff before deploying. Source https://lhncbc.nlm.nih.gov/RxNav/APIs/api-RxNorm.getAllConceptsByTTY.html and terms https://lhncbc.nlm.nih.gov/RxNav/TermsofService.html.

For a new Supabase project with the schema installed, run node --env-file=.env.local scripts/packages.mjs PROJECT_REF from a trusted machine to load the seven reviewed source files as unverified packages. Then run node --env-file=.env.local scripts/check-storage.mjs. Import checks original file hashes and uses stable IDs. It never grants verification or modifies an existing record. No service credentials are sent to image providers. Source credits, licence URLs and resizing details are stored with each photograph. Do not reimport on every build.

* Welset-650, Dineshkumar Nallaveerappan, https://commons.wikimedia.org/wiki/File:Paracetamol_650.jpg (CC BY-SA 4.0, resized)
* Diabetmin, Abdsomod, https://commons.wikimedia.org/wiki/File:Diabetmin.jpg (CC0, rotated and resized)
* Panadol, JIP, https://commons.wikimedia.org/wiki/File:Panadol_500_mg.jpg (CC BY-SA 4.0, resized)

The two CC BY-SA image derivatives are available under https://creativecommons.org/licenses/by-sa/4.0/. CC0 dedication https://creativecommons.org/publicdomain/zero/1.0/. Manufacturer data for these imports has not been validated. Photographs are illustrative and may differ from current packaging.

## Indian brands and additional pack images
Library → Indian brands loads a public static snapshot from https://medicinenutri.com/data/ by Satya Babu (medicinenutri.com), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. The source is sorted, validated and reformatted. Refresh with node scripts/refresh-india.mjs and review diffs, unmatched fields and photo cross-references before deployment. Missing strengths or makers are displayed as warnings. Search runs locally. Reference rows never grant verification. Use the source and the actual pack for review. The snapshot is not a registry of market authorizations.

Additional Wikimedia Commons photos imported as pending records by scripts/packages.mjs. All files resized or re-encoded, metadata removed. Versions under CC BY-SA retain their respective licenses.
* Fincover, Kristoferb at English Wikipedia, https://commons.wikimedia.org/wiki/File:Generic_Propecia.jpg
* Asthalin, Kristoferb at English Wikipedia, https://commons.wikimedia.org/wiki/File:Cipla_inhaler.jpg
* Both use https://creativecommons.org/licenses/by-sa/3.0/
* Trancyp 10, Vack Xu, https://commons.wikimedia.org/wiki/File:Tranylcypromine_India.jpg CC0 https://creativecommons.org/publicdomain/zero/1.0/
* Electral, Shubjt, https://commons.wikimedia.org/wiki/File:Ors_sachet.jpg https://creativecommons.org/licenses/by-sa/4.0/

Images are historical examples. Neither matching a name nor reviewing an online image guarantees the current local package. New reference snapshots disable existing links until the new rows are checked. Do not attach a different strength, variant or formulation to a photo.

## Chennai blister pack collection
Staff can open Library → Chennai photos. The gallery has 105 selected photographs from 53 source classes, including used or torn packs. Source labels are not clinical identifications. For example, some Pan-D folder images read PAN 40 and were excluded. Each source category has one unverified draft linked to Photo 1. Other views are reference only. Filter Packages by Chennai packages or Incomplete references. Missing fields are stored as NULL and block verification. Drafts require independent pharmacist review. Do not rely on historical packaging, printed directions or batch information to make patient decisions.

Source: KAPILESH N, Tharaka P, EESHA C, Rekha D and Bhargavi R (2026), Pharmassist Dataset v1, Mendeley Data, https://doi.org/10.17632/zbnhmbbymd.1, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Images selected from the original set, resized, re-encoded, and rotated where indicated. Source IDs, hashes and rotations in src/chennai-data.ts. No endorsement implied.

To reproduce the import from the original ZIP use PowerShell 7. Run scripts/verify-chennai.ps1 -Archive PATH, then node scripts/rank-chennai.mjs. The latter checks the CSV and scores contrast for manual review, not clinical prediction. The curated selection is pinned in source. Run node --env-file=.env.local --import tsx scripts/import-chennai.mjs PROJECT_REF on a trusted machine only. This writes to the configured private medical bucket and database, never auto-verifies rows and refuses conflicting existing records. Keep raw files and .workflows out of version control. Storage prefix pharmassist-v1 is reserved for these reference images. Use only synthetic prescriptions with this prototype.
