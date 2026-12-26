# ARTÉLIA — The Living Atelier

ARTÉLIA is a global creative ecosystem combining a curated digital gallery, unified creator & recruiter profiles, multi-media publishing, real-time messaging, commission workflows, opportunities, and community challenges.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Motion, Three.js / React Three Fiber / Drei (`The ARTÉLIA Form` interactive 3D hero sculpture with reduced-motion and software-WebGL fallback).
- **API**: Express (`server/app.ts`) exported as a single Vercel Function (`api/[...route].ts`). All `/api/*` routes, authentication, authorisation, validation, and business logic live here.
- **Local development server**: `server/dev.ts` runs Express + Vite middleware + WebSocket on port 3000.
- **Database**: Supabase Postgres. The atelier document is stored in the private `public.artelia_state` table (service-role only). Authentication uses real Supabase Auth users.
- **Media**: Cloudinary. Uploads are signed server-side and sent directly from the browser to Cloudinary; only `secure_url` and `public_id` are stored in the atelier document.
- **Realtime**: WebSockets on the standalone Node server; on Vercel the client polls the snapshot every 6 seconds because serverless functions cannot accept WebSocket upgrades.
- **Flutter mobile client** (`mobile/`): separate client that talks to Supabase directly and requires the full relational schema (`001`–`005`). It is not part of the Vercel web deployment, and its media still uses Supabase Storage.

## Installation & Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the environment template and fill in your keys:
   ```bash
   cp .env.example .env
   ```
3. Start the full-stack development server (Express + Vite + WebSocket on port 3000):
   ```bash
   npm run dev
   ```
   Local development intentionally uses the JSON store (`data/artelia-db.json`) unless you set `ARTELIA_STORAGE=supabase`. The file starts empty (catalogue only); there is no demo content.
4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## Deploying (Vercel + Supabase + Cloudinary)

The whole web app runs on Vercel + Supabase + Cloudinary. No Render/Railway/Heroku is required.

### 1. Prepare Supabase (web app)

1. Create/choose a Supabase project.
2. In **SQL Editor**, run **only** `supabase/migrations/006_artelia_server_state.sql`. This creates the private `public.artelia_state` JSONB table used by the web app. RLS is enabled and only `service_role` can read/write it.
3. In **Authentication → Providers → Email**, keep the Email provider enabled. Accounts are created by the server with `email_confirm: true`, so no confirmation email is required.
4. Collect:
   - Project URL → `SUPABASE_URL` **and** `VITE_SUPABASE_URL`
   - `anon` public key → `VITE_SUPABASE_ANON_KEY`
   - `service_role` secret → `SUPABASE_SERVICE_ROLE_KEY` (server-only)

If you also deploy the Flutter mobile client, additionally run `001`–`005` and `supabase/seed.sql`, and create the `artelia-media` Storage bucket.

### 2. Prepare Cloudinary

1. Create a Cloudinary account and copy **Cloud Name**, **API Key**, and **API Secret** from **Settings → API Keys**.
2. Add them to Vercel as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (server-only).
3. Media is stored under `artelia/<user-id>/`. Optional `CLOUDINARY_UPLOAD_FOLDER` changes the root folder.

### 3. Configure Vercel

Import the repository into Vercel. `vercel.json` sets:

- Build command: `npm run build`
- Output directory: `dist`
- Function: `api/[...route].ts` (the catch-all API function)
- Rewrites: every path except `/api/*` → the SPA.

Add these **Environment Variables** for Production and Preview:

| Name | Value | Scope |
| --- | --- | --- |
| `SUPABASE_URL` (or `VITE_SUPABASE_URL`) | `https://<project>.supabase.co` | Server |
| `VITE_SUPABASE_URL` | `https://<project>.supabase.co` | Client (build time) |
| `VITE_SUPABASE_ANON_KEY` | anon public key | Client (build time) |
| `SUPABASE_SERVICE_ROLE_KEY` | service-role secret | Server (secret) |
| `SESSION_SECRET` | 32+ random characters | Server (secret) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name | Server |
| `CLOUDINARY_API_KEY` | Cloudinary API key | Server |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Server (secret) |
| `APP_URL` | `https://<project>.vercel.app` | Server |

Optional:
- `CORS_ORIGINS` — only if the API is on a different origin.
- `CLOUDINARY_UPLOAD_FOLDER` — override the Cloudinary root folder.
- `ARTELIA_STATE_TABLE` — override the Supabase state table name.

Do **not** set `VITE_API_BASE_URL` for the unified deployment; the client calls the same origin. Do **not** prefix secrets with `VITE_`; anything prefixed is bundled into the browser.

### 4. Redeploy

Vite inlines `VITE_*` variables at build time, so after adding/changing any `VITE_*` variable:

1. Vercel → **Deployments** → latest → **Redeploy** (uncheck "Use existing build cache").
2. Or push a commit to trigger a new build.

### 5. Verify production

- `https://<project>.vercel.app/api/health` → `{"ok":true,"...","storage":"supabase","auth":"supabase","cloudinary":true}`
- `https://<project>.vercel.app/api/atelier` → JSON snapshot (empty profile/artwork arrays on a new project).
- Register, sign out, sign back in; publish an artwork with an image; edit the profile avatar.
- Confirm the `artelia_state` row exists in Supabase and media objects exist in Cloudinary.
- Open the browser console and check for failed requests.

## How Persistence Works in Production

- Every serverless request hydrates the in-memory store from `public.artelia_state` (service-role key), runs the existing Express logic, and flushes mutations back to the same JSONB row before responding.
- This preserves the existing normalised atelier model and every feature without rewriting the store into SQL.
- Media uploads use a short-lived Cloudinary signature (`POST /api/uploads/sign`). The browser uploads directly to Cloudinary, avoiding the Vercel Function 4.5 MB body limit. Replaced/deleted media is destroyed server-side.
- The local file store is used only when Supabase persistence is not active (plain `npm run dev`).

## Security Model

- Credentials are owned by Supabase Auth in production. The server never stores raw passwords; `SUPABASE_SERVICE_ROLE_KEY` is used only to create confirmed users and to read/write the private state row.
- Session tokens are HMAC-SHA256 signed `Authorization: Bearer` tokens stored in client memory (never `localStorage`). Set `SESSION_SECRET` in production so tokens stay valid across cold starts.
- `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDINARY_API_SECRET`, and `SESSION_SECRET` are server-only and never prefixed with `VITE_`.
- `public.artelia_state` has RLS enabled with no client policies, so only the service role can read/write it.
- Private conversations, message requests, and commission briefs verify participant authorisation and mutual block status server-side.
- Cookie-authenticated mutations require a same-origin request or the `X-Requested-With: XMLHttpRequest` header.
- File uploads enforce MIME allowlists, 10 MB limits, content-signature checks, and Cloudinary public-ID ownership scoping.
