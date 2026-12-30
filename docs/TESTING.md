# Verification notes

The project was checked using Node.js, the Next.js production build, TypeScript, and a headless Chromium browser in a local-only preview.

- Desktop (1440 px) and mobile (390 px) dashboard layouts were rendered without horizontal overflow.
- Local album creation, image upload/pin, date planning, wishlist completion, letter sending and reading after switching preview identities, and fridge-note creation/selection were exercised.
- Photobooth frame editor and image imports were exercised. The initial headless browser did not emit its download event reliably; export was changed to an explicit PNG canvas encoding and a DOM-attached download link. A follow-up browser test verified the generated PNG dimensions (600 × 1320), the downloaded-link blob type and nonempty payload, and saving the finished strip to the archive. The actual file save dialog and camera permissions still need verification on the actual devices.
- Notebook creation and theme persistence were exercised. All nine app views were checked at 390 px without horizontal overflow.
- Preview data is not synchronised, authenticated, or automatically migrated into cloud mode.

**Not tested against live credentials:** Supabase RLS, cloud sign-in, cross-device sync, Drive OAuth/transfer/retrieval and Vercel deployment. The SQL and server routes are provided, but the site owner must configure and test them with a real project. Do not store private memories until the signed-out and non-member access tests described in the README pass.
