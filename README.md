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
