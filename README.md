# adiosciaociao ♡

A private little world for two, designed like a vintage romantic diary. Built with Next.js App Router, React, TypeScript, custom CSS, Lucide, local fonts, Supabase and browser Canvas. The original still-life artwork in public/images/keepsake.png was generated for this project; the supplied references were not copied into the interface.

Preview screenshots: [Desktop](docs/preview-desktop.png) and [mobile](docs/preview-mobile.png) (sample data).

## Start here — VS Code

1. Install current Node.js LTS (Node 22 or 24 recommended) from https://nodejs.org/.
2. Extract the ZIP, then open the **adiosciaociao** folder in VS Code.
3. Choose Terminal → New Terminal. Make sure you are in the folder containing package.json.
4. Run:

   npm install
   npm run dev

5. Open **http://localhost:3000**. Nothing else is needed for the local preview.
6. To stop the server, press Ctrl+C. Run npm run dev to start again.

If PowerShell blocks npm.ps1, use the Command Prompt terminal profile in VS Code, or use npm.cmd install and npm.cmd run dev. Never disable system security just to run npm.

### Working features

- Dashboard with relationship counter (set your own anniversary), album shortcuts, upcoming date and unread letters.
- Memories: create/edit albums, import photos, caption/view/download, search, email-share and pin pictures to the fridge.
- Photobooth: camera, countdown, import/retake, 3/4 frames, filters, draggable text and stickers, sizing/rotation/position, PNG export and archive save.
- Dynamic monthly calendar with artwork accents, proposed/confirmed/completed events, budgets, notes, date ideas, linked album and email sharing.
- Letters: inbox/sent/drafts, select stationery, envelope opening, mark read and date-locked delivery.
- Wishlist and bucket list; shared/private notebook entries; movable fridge; soundtrack links; personal settings and themes.
- Responsive phone/desktop design, home-screen manifest and icons. No private data caching or push notifications.
- Metadata export in Settings. All preview data lives on the current browser/device; photo blobs are in IndexedDB. Preview identity switching is NOT secure auth. Clear sample content in Settings when ready.

Archive videos (MP4, MOV, WebM) are stored in their original format up to 50 MiB each. Browser playback depends on codec support. Use Download for unsupported clips. Videos require the private couple-media bucket settings in supabase/schema.sql and the server-only Supabase key. The server signs direct uploads and verifies stored file metadata before adding each shared archive entry.

Photo uploads are converted to smaller JPEGs, not stored as original full-size files. Photobooth PNG export is available before saving. Camera permissions require localhost or HTTPS.

## Step 1 — private shared Supabase accounts

The preview works without external services. For true cross-device sync and privacy, create your own Supabase project and configure the following. Do not deploy the unconfigured preview as though it were private. Cloud mode starts with an empty real database, not your local sample records.

1.  Sign in at https://supabase.com/ and create a free project.
2.  Open SQL Editor → New query and run the entire file supabase/schema.sql. This sets up database tables, row-level security (RLS), private photo staging, realtime publication, and a recipient-only read receipt function.
3.  Under Authentication settings, ensure email/password is enabled; turn off public new-user registration and anonymous login. Under Authentication → Users, create or invite both email accounts and confirm email as appropriate. Use strong separate passwords. Only these invited members can use the app.
4.  Find the two auth user UUIDs. Run the following query ONCE, replacing the two UUIDs and nicknames with yours:

        with new_couple as (
          insert into public.couples (title) values ('adiosciaociao') returning id
        )
        insert into public.couple_members (couple_id, user_id, display_name)
        select id, 'YOUR-USER-UUID'::uuid, 'Your nickname' from new_couple
        union all
        select id, 'PARTNER-USER-UUID'::uuid, 'Partner nickname' from new_couple;

    The backend limits a couple to two members. The app has no public sign-up. Other accounts cannot access your rows; private drafts/journals are owner-only and future letters remain restricted until the unlock time.

5.  Create a new file named .env.local in your project root; use .env.example as the template. In Supabase settings / Connect, copy your project URL and anon/public key, then fill these values:

        NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
        NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-ANON-KEY

    These are browser-safe only with RLS. Never prefix a secret or service-role key with NEXT_PUBLIC.

6.  Stop and restart npm run dev. A sign-in screen appears instead of local preview. Log in with an invited account and test a second invited account in another browser. Data updates through realtime, focus refresh and a 30-second polling fallback (including scheduled unlocks).

## Step 2 — connect Google Drive

The initial release deliberately uses manual transfer. Photos first go into a private Supabase staging bucket (JPEG up to 3 MiB or video up to 50 MiB each). Choose Transfer archive to Drive, open a folder and choose Transfer album to Drive, or transfer one photo. Bulk transfers include photos hidden by search and skip photos already in Drive. Keep the tab open until completion. The backend uses a designated owner account, creates a private adiosciaociao / YEAR / ALBUM hierarchy, records a protected Drive ID, then removes the staging photo after the durable reference is created. Removing the photo record from the app does not delete the Drive original. If staging cleanup fails, the owner can inspect the bucket. Both invited users can transfer photos to this single Drive account.

1.  At https://console.cloud.google.com/, create a Google Cloud project, enable Google Drive API and configure the OAuth consent screen. Create a **Desktop app** OAuth client for the supplied loopback token script. Add the designated Drive owner's account as a test user if required.
2.  In Supabase find the service_role key or supported server secret. Add these server-only values to .env.local:

    SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVER-ONLY-KEY

3.  Download the Desktop OAuth client JSON outside the repository. Run the following with its actual path.

        npm run drive:token -- "C:\path\to\client_secret.json"

    Open the printed Google authorization URL and approve drive.file for the designated account. The local callback at 127.0.0.1:53682 saves the Google credentials directly to .env.local. For deployment, configure the same values in the hosting provider's server environment.

    Never send these values in chat, screenshots, or GitHub.

4.  Restart the app. Check Settings → Storage & privacy → Check. Upload a test photo, open it, and choose Transfer to Drive. Confirm the file exists in the owner's Google Drive and is still viewable in the app.
5.  Optionally configure GOOGLE_DRIVE_ROOT_ID for an app-authorised root folder, or leave it empty to let the app create its own root. Drive links remain private and protected photo downloads use the signed-in user's authorisation.
6.  Google external OAuth apps in Testing can issue Drive refresh tokens expiring after seven days. Check Google's production publishing/consent requirements and reconnect with the script if necessary. App-created/selected files only are requested, not unrestricted Drive access.

Separate individual Drive connections, immediate automatic Drive upload, resumable original-file uploads and duplicate permanent storage are not implemented. The transfer design avoids sending large binary uploads through Vercel functions.

## Step 3 — send via email

Click Email on a photo, date or letter. The native composer opens with a private link and neutral message; review and send it yourself. A recipient must have an invited account to see private content. For an image attachment, download the picture and attach it manually. No automatic emails or purchased email provider are included. Links shared in localhost preview won't resolve on your boyfriend's phone; use the real HTTPS deployment.

## Step 4 — publish on Vercel

1.  Create a PRIVATE GitHub repository. At the project's terminal:

        git init
        git add .
        git commit -m "Create adiosciaociao"
        git branch -M main
        git remote add origin https://github.com/YOUR-NAME/adiosciaociao.git
        git push -u origin main

    Check git status before pushing; .env.local must NOT be committed. .gitignore is included.

2.  Go to https://vercel.com/ and import your private GitHub repository. It will detect Next.js. Vercel Hobby is intended for personal non-commercial projects.
3.  Add the .env.local variables in Project → Settings → Environment Variables. Mark server-only secrets sensitive where available. Make sure preview environments do not expose test secrets. Deploy/redeploy after adding variables.
4.  Set the actual HTTPS site URL in the Supabase Authentication URL Configuration. Test sign-in from both devices. On iPhone, open the website in Safari → Share → Add to Home Screen.
5.  Test using a signed-out browser and a non-member account: private content should not be visible; test future letters and upload/transfer/restore flows using test data before using personal photos.

## Development and budget

Aim for RM0/month using free Vercel/Supabase tiers, available Google storage, open-source packages and the default Vercel subdomain. Quotas and policies can change; Supabase may pause when inactive, and Google Drive quota is shared with Gmail and Photos. Avoid upgrades or paid domains unless you choose them.

Commands:

    npm run typecheck   # TypeScript checks
    npm run build       # production compile
    npm start           # run the built application

Main files:

- app/page.tsx and components/studio.tsx: app shell and navigation.
- components/screens.tsx: core feature screens.
- components/photobooth.tsx: in-browser camera and Canvas editor.
- app/globals.css: original handcrafted visual design.
- lib/use-world.ts: local and cloud persistence, auth, realtime.
- lib/backend.ts: photo compression, IndexedDB and authenticated media.
- lib/drive-server.ts and app/api/drive: private photo transfer/status/retrieval.
- supabase/schema.sql: database/roles/RLS/private bucket.
- scripts/drive-token.mjs: local Drive credential setup.

## Scope and limitations

This is a functional first release, not a deployed or fully configured two-account website. The cloud routes and database setup are supplied but cannot be tested end-to-end without your own credentials/project. Test these with non-sensitive test data first. The code is a Next.js + TypeScript app with custom CSS and Canvas (rather than all of the initially suggested libraries).

Deliberately deferred: automatic emails and push reminders, advanced custom widgets/profile pictures, original-size photo upload, cloud editable photobooth project history, full undo/redo, conflict-resilient realtime collaboration, unique artwork for each calendar month, letter photo attachments, private time capsules, mood tracking, expense tracker and original couple games. Monthly palettes are distinct, with shared original artwork. Personal themes are per user/device. Songs are links to the original service, not music playback. See the master blueprint for the broader vision.

## Useful official links

- https://nextjs.org/docs
- https://supabase.com/docs
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- https://developers.google.com/identity/protocols/oauth2
- https://vercel.com/docs
