# ARTÉLIA — The Living Atelier

ARTÉLIA is a global creative ecosystem combining a curated digital gallery, unified creator & recruiter profiles, multi-media publishing, real-time messaging, commission workflows, opportunities, and community challenges.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Motion, Three.js / React Three Fiber / Drei (`The ARTÉLIA Form` interactive 3D hero sculpture with reduced-motion and software-WebGL fallback).
- **Backend & Real-Time**: Express (`server.ts`) + WebSockets (`ws`) serving the REST API (`/api/*`) and live conversation synchronization on port 3000.
- **Database & Supabase Readiness**:
  - Full PostgreSQL relational schema with Row Level Security (RLS) policies in `supabase/migrations/001_artelia_schema.sql` and `supabase/seed.sql`.
  - Optional Supabase client initialization in `src/lib/supabase.ts` when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.
  - Built-in persistent Atelier server store (`data/artelia-db.json`) so all gallery, profile, collection, opportunity, commission, moderation, and real-time messaging workflows operate out of the box when Supabase credentials are not yet provided.

## Installation & Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template and configure optional Supabase variables:
   ```bash
   cp .env.example .env
   ```
3. Start the full-stack development server (Express + Vite + WebSocket on port 3000):
   ```bash
   npm run dev
   ```
4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## Supabase Setup (Optional Live Cloud Backend)

1. Create a Supabase project and run `supabase/migrations/001_artelia_schema.sql` followed by `supabase/seed.sql` in the SQL Editor.
2. Create a public Storage bucket named `artworks` for media uploads.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your environment secrets.

## Security Model

- Passwords are salted and hashed server-side using `crypto.scryptSync`.
- Session tokens are HMAC-SHA256 signed `Authorization: Bearer` tokens stored in client memory (never `localStorage`).
- Private conversations, message requests, and commission briefs verify participant authorization and mutual block status server-side.
- File uploads enforce MIME allowlists, 10 MB size limits, and path-confined storage under `/uploads`.
