-- ARTÉLIA — Vercel Serverless Persistence
-- PostgreSQL / Supabase Migration 006:
-- A single private JSONB document used by the Vercel Function to persist the
-- atelier store (profiles, artworks, conversations, commissions, community...).
-- Only the service-role key may read/write it; it is never exposed to clients.

CREATE TABLE IF NOT EXISTS public.artelia_state (
  id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 4,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.artelia_state ENABLE ROW LEVEL SECURITY;

-- RLS with no policies blocks anon/authenticated access. The service role used
-- by the Vercel Function bypasses RLS.
REVOKE ALL ON TABLE public.artelia_state FROM anon, authenticated;
GRANT ALL ON TABLE public.artelia_state TO service_role;

COMMENT ON TABLE public.artelia_state IS
  'Server-side ARTÉLIA atelier document. Accessible only with the service-role key.';
