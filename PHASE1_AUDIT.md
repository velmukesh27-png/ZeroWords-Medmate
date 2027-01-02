# MedMate Phase 1 audit

The release targets a fictional portfolio demonstration. Review covers the hosted Vite client, Vercel API, storage access and three Supabase migrations. It is an engineering review, with no clinical or regulatory validation.

## Changes and checks

- Picture mode has a camera shortcut and spoken help in English, Tamil, Hindi, Telugu, Kannada and Malayalam. Cabinet buttons still use English labels. Device audio quality and permission prompts depend on the phone.
- Patient photos and prescriptions go to a private folder separate from catalogue assets. Only the patient can list, delete or send a prescription copy for review. Images are decoded and re-encoded as JPEG without original metadata. Signed viewing URLs last five minutes. Keep them private. Deleting a Cabinet photo does not remove a separately submitted prescription.
- A trusted helper signs in with a different account and a single-use QR link valid for ten minutes. Anyone signed in who obtains that link can send one image. The permission grants no read, edit or prescribing access. The helper can already have a caregiver relationship, which remains separate. A failed transfer after consuming the link requires a new invitation.
- Active-profile checks now cover catalogue search, scan names, verification and Cabinet requests. Role changes through the API guard against stranding Cabinet photos or live invitations. Expired links are refused on use and cleaned on the next list or invite.
- Cancelled caregiver codes clear from the screen. The same open app suppresses repeat reminder chimes during state refreshes within a minute. Background delivery and cross-device suppression are outside this release.
- Run `pnpm test` for catalogue and bill-matching regression cases, simulated storage tests and four-role SQL tests in PGlite. These cover rejection of invalid images and invitations, isolation, multi-item approvals, consent, alerts and revocation. They do not measure real-world OCR accuracy.
- Run `pnpm build` to type-check, build and version the service worker. Production dependency audit reported no known vulnerabilities. A tracked-file scan for selected credential formats returned no matches. Rotate previously shared secrets privately.

## Remaining work

1. Use only fictional records. Verify camera access, low-vision navigation, all six voices and sign-in redirects on real phones. The offline snapshot excludes Cabinet photos. The hosted app uses device and offline speech. Hosted dataset monitoring currently returns an empty list.
2. Cabinet photos are unverified references. There is no automatic identity, dose, stock count or schedule inferred from them. Approvals remain a separate pharmacist action. Caregiver access is read-only and revocable. Accepting a full caregiver invitation can change the account role.
3. Before scaling, add transactional quotas and retention cleanup for abandoned uploads, rate limits, upload audit history, duplicate submission protection, and recovery for interrupted transfers. Limits of 30 photos and three invitations are best-effort under concurrent writes. Include private storage in account deletion and retention procedures.
4. Before real patient use, review consent, accessibility, medical validation, device data protection and service-key management. Perform independent security testing and backup recovery drills.
