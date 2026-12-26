# Security Summary

This document summarizes the security audit and hardening applied across ARTÉLIA's Express backend, local persistence layer, React frontend, and Supabase schema migration.

## Implemented Safeguards

1. **Demo Account Switcher Isolation (`server/store.ts`, `server/app.ts`, `src/components/AuthModal.tsx`)**
   - Restricted `/api/auth/switch-demo` (`switchDemoProfile`) to a fixed allowlist of seeded demonstration profile IDs (`prof-soraia`, `prof-kenji`, `prof-amara`, `prof-elena`, `prof-mateo`), preventing demo switching from being used to impersonate newly registered user accounts.
   - Disabled `/api/auth/switch-demo` when `NODE_ENV === 'production'` unless explicitly enabled via `ALLOW_DEMO_SWITCH=true`.
   - Filtered the client quick-switch profile list in `AuthModal` using the same fixed allowlist.

2. **Upload Content Validation & Safe Serving (`server/app.ts`)**
   - Added binary magic-byte signature validation (`matchesMimeSignature`) on `POST /api/upload` for supported image, video, audio, and `.glb` asset formats so extension/content-type spoofing is rejected with HTTP `400`.
   - Added `X-Content-Type-Options: nosniff` and explicit `Cache-Control` headers on `/uploads/:filename`, along with baseline response security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`).

3. **Authentication & WebSocket Session Verification (`server/app.ts`)**
   - Updated `requireAuth` and WebSocket connection authentication (`/ws`) to verify both the signed HMAC token and that the referenced user profile still exists in the active store before allowing access or broadcasting updates.

4. **Store Input Validation & Relationship Integrity (`server/store.ts`)**
   - Added server-side enum/allowlist checks for availability statuses, disciplines, medium types, aspect ratios, generative variants, message kinds, commission statuses, opportunity categories, and moderation report target types.
   - Enforced target existence checks in `toggleBlock`, `createArtwork` challenge references, `createCollection`, `toggleCollectionArtwork`, and `sendMessage` shared artwork references, plus deadline date validation in `createOpportunity`.

5. **Safe External URL Handling (`src/lib/api.ts`, `src/components/ArtistProfileView.tsx`)**
   - Added `sanitizeClientUrl()` to permit only `http:`, `https:`, and local `/uploads/` or `/src/assets/` paths before rendering external portfolio links (`href`) or calling `window.location`.

6. **Database Row-Level Security Hardening (`supabase/migrations/001_artelia_schema.sql`)**
   - Split the broad `conversations` policy into explicit `SELECT`, `UPDATE`, and `INSERT` policies so blocked users cannot initiate new conversations (`NOT EXISTS` check against `public.blocks`).
   - Added an explicit `UPDATE` RLS policy allowing opportunity posters to review application statuses.

## PoC Verification

- **Demo Account Takeover Prevention**: Verified against the running server (`POST /api/auth/register` -> `201`, followed by `POST /api/auth/switch-demo` with the newly created `profileId`) that demo switching rejects non-seeded accounts with HTTP `404` (`{"error":"Demo profile not found."}`).
- **Spoofed Upload Rejection**: Verified via `POST /api/upload` using a registered bearer token that uploading plain text bytes labeled as `image/png` (`spoof.png`) fails `matchesMimeSignature` and returns HTTP `400` (`{"error":"File contents do not match the declared media type."}`).
- **Invalid Enum Guard & Security Headers**: Verified via `PATCH /api/profiles/me` that invalid `availabilityStatus` values are rejected by allowlist checks without overwriting the stored status (`open_to_commissions`), and confirmed `GET /api/health` (`200`) returns `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and `Referrer-Policy: strict-origin-when-cross-origin`.
- **Dependency Audit**: Executed `bun audit` across 327 installed packages with 0 reported vulnerabilities.
