-- ARTÉLIA — The Living Atelier
-- PostgreSQL / Supabase Migration 002:
-- Flexible Relational Profiles, Custom Options, Artwork Metadata/Tags, RLS Hardening & Weekly Prompt Removal

-- 1. EXTEND PROFILES WITH OPTIONAL CREATIVE FIELDS
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS social_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS experiences JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS creative_notes TEXT NOT NULL DEFAULT '';

-- 2. EXTEND DISCIPLINES FOR CUSTOM USER-CREATED DISCIPLINES & ADD CREATIVE CATEGORIES
ALTER TABLE public.disciplines
  ADD COLUMN IF NOT EXISTS is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

INSERT INTO public.disciplines (slug, name, description, sort_order, is_custom) VALUES
  ('painting', 'Painting', 'Oil, acrylic, mineral pigments, and experimental canvas practice.', 11, FALSE),
  ('digital-art', 'Digital Art', 'Generative systems, digital painting, and screen-based fine art.', 12, FALSE),
  ('graphic-design', 'Graphic Design', 'Visual identity, poster craft, publication systems, and layout.', 13, FALSE),
  ('film', 'Film & Moving Image', 'Cinema, experimental short film, cinematography, and color grading.', 14, FALSE)
ON CONFLICT (slug) DO NOTHING;

-- 3. PROFILE <-> DISCIPLINES JUNCTION TABLE
CREATE TABLE IF NOT EXISTS public.profile_disciplines (
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  discipline_id UUID NOT NULL REFERENCES public.disciplines(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, discipline_id)
);

-- 4. SKILLS CATALOG & PROFILE_SKILLS JUNCTION TABLE
CREATE TABLE IF NOT EXISTS public.skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profile_skills (
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, skill_id)
);

-- 5. MATERIALS CATALOG & PROFILE_MATERIALS JUNCTION TABLE
CREATE TABLE IF NOT EXISTS public.materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profile_materials (
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, material_id)
);

-- 6. TOOLS CATALOG & PROFILE_TOOLS JUNCTION TABLE
CREATE TABLE IF NOT EXISTS public.tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profile_tools (
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tool_id UUID NOT NULL REFERENCES public.tools(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, tool_id)
);

-- 7. TAGS CATALOG & ARTWORK JUNCTION TABLES
CREATE TABLE IF NOT EXISTS public.tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.artwork_tags (
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (artwork_id, tag_id)
);

CREATE TABLE IF NOT EXISTS public.artwork_materials (
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (artwork_id, material_id)
);

CREATE TABLE IF NOT EXISTS public.artwork_tools (
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  tool_id UUID NOT NULL REFERENCES public.tools(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (artwork_id, tool_id)
);

-- 8. EXPAND ACHIEVEMENTS FOR EXHIBITIONS, AWARDS, CERTIFICATIONS, COMPETITIONS, PUBLICATIONS & MILESTONES
ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS achievement_type TEXT NOT NULL DEFAULT 'award'
    CHECK (achievement_type IN ('exhibition', 'award', 'certification', 'competition', 'publication', 'residency', 'milestone', 'other')),
  ADD COLUMN IF NOT EXISTS year_or_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS evidence_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS certificate_url TEXT NOT NULL DEFAULT '';

UPDATE public.achievements
SET year_or_date = year::TEXT
WHERE year_or_date = '' AND year IS NOT NULL;

-- 9. EXPAND ARTWORKS & ARTWORK_MEDIA WITH VISIBILITY & AUTO-DETECTED METADATA
ALTER TABLE public.artworks
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'unlisted', 'private'));

ALTER TABLE public.artwork_media
  ADD COLUMN IF NOT EXISTS file_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT,
  ADD COLUMN IF NOT EXISTS width INT,
  ADD COLUMN IF NOT EXISTS height INT,
  ADD COLUMN IF NOT EXISTS duration_seconds NUMERIC(10, 2);

-- 10. DATA MIGRATION: PRESERVE EXISTING SKILLS, TOOLS, DISCIPLINES & ARTWORK TAGS
INSERT INTO public.skills (slug, name, is_custom, created_by)
SELECT DISTINCT
  regexp_replace(lower(trim(skill_name)), '[^a-z0-9]+', '-', 'g') AS slug,
  trim(skill_name) AS name,
  TRUE,
  profile_id
FROM public.artist_skills
WHERE trim(skill_name) <> ''
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.profile_skills (profile_id, skill_id)
SELECT DISTINCT
  ask.profile_id,
  s.id
FROM public.artist_skills ask
JOIN public.skills s
  ON s.slug = regexp_replace(lower(trim(ask.skill_name)), '[^a-z0-9]+', '-', 'g')
ON CONFLICT (profile_id, skill_id) DO NOTHING;

INSERT INTO public.tools (slug, name, is_custom, created_by)
SELECT DISTINCT
  regexp_replace(lower(trim(tool_name)), '[^a-z0-9]+', '-', 'g') AS slug,
  trim(tool_name) AS name,
  TRUE,
  profile_id
FROM public.artist_skills
WHERE trim(tool_name) <> ''
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.profile_tools (profile_id, tool_id)
SELECT DISTINCT
  ask.profile_id,
  t.id
FROM public.artist_skills ask
JOIN public.tools t
  ON t.slug = regexp_replace(lower(trim(ask.tool_name)), '[^a-z0-9]+', '-', 'g')
WHERE trim(ask.tool_name) <> ''
ON CONFLICT (profile_id, tool_id) DO NOTHING;

INSERT INTO public.profile_disciplines (profile_id, discipline_id)
SELECT DISTINCT
  ask.profile_id,
  ask.discipline_id
FROM public.artist_skills ask
WHERE ask.discipline_id IS NOT NULL
ON CONFLICT (profile_id, discipline_id) DO NOTHING;

-- Migrate existing artworks.tags TEXT[] into normalized tags + artwork_tags
INSERT INTO public.tags (slug, name, is_custom, created_by)
SELECT DISTINCT
  regexp_replace(lower(trim(tag_val)), '[^a-z0-9]+', '-', 'g') AS slug,
  lower(trim(tag_val)) AS name,
  TRUE,
  a.artist_id
FROM public.artworks a,
LATERAL unnest(a.tags) AS tag_val
WHERE trim(tag_val) <> ''
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.artwork_tags (artwork_id, tag_id)
SELECT DISTINCT
  a.id,
  tg.id
FROM public.artworks a,
LATERAL unnest(a.tags) AS tag_val
JOIN public.tags tg
  ON tg.slug = regexp_replace(lower(trim(tag_val)), '[^a-z0-9]+', '-', 'g')
WHERE trim(tag_val) <> ''
ON CONFLICT (artwork_id, tag_id) DO NOTHING;

-- Remove legacy combined artist_skills table after migrating data cleanly
DROP TABLE IF EXISTS public.artist_skills;

-- 11. REMOVE WEEKLY PROMPT (CHALLENGES) FEATURE
DROP POLICY IF EXISTS "Challenges public" ON public.challenges;
DROP TABLE IF EXISTS public.challenges CASCADE;

-- 12. INDEXES FOR SEARCHING & FILTERING
CREATE INDEX IF NOT EXISTS idx_disciplines_slug ON public.disciplines(slug);
CREATE INDEX IF NOT EXISTS idx_skills_slug ON public.skills(slug);
CREATE INDEX IF NOT EXISTS idx_materials_slug ON public.materials(slug);
CREATE INDEX IF NOT EXISTS idx_tools_slug ON public.tools(slug);
CREATE INDEX IF NOT EXISTS idx_tags_slug ON public.tags(slug);
CREATE INDEX IF NOT EXISTS idx_profile_disciplines_disc ON public.profile_disciplines(discipline_id);
CREATE INDEX IF NOT EXISTS idx_profile_skills_skill ON public.profile_skills(skill_id);
CREATE INDEX IF NOT EXISTS idx_profile_materials_mat ON public.profile_materials(material_id);
CREATE INDEX IF NOT EXISTS idx_profile_tools_tool ON public.profile_tools(tool_id);
CREATE INDEX IF NOT EXISTS idx_artwork_tags_tag ON public.artwork_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_achievements_profile ON public.achievements(profile_id);
CREATE INDEX IF NOT EXISTS idx_artworks_visibility ON public.artworks(visibility, created_at DESC);

-- 13. ROW LEVEL SECURITY (RLS) FOR NEW TABLES & VISIBILITY ENFORCEMENT
ALTER TABLE public.profile_disciplines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artwork_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artwork_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artwork_tools ENABLE ROW LEVEL SECURITY;

-- Catalogs: public read; authenticated users may insert custom options attributed to themselves
CREATE POLICY "Disciplines custom insert by owner" ON public.disciplines
  FOR INSERT WITH CHECK (auth.uid() = created_by AND is_custom = TRUE);
CREATE POLICY "Disciplines custom delete by owner" ON public.disciplines
  FOR DELETE USING (auth.uid() = created_by AND is_custom = TRUE);

CREATE POLICY "Skills public read" ON public.skills FOR SELECT USING (TRUE);
CREATE POLICY "Skills custom insert by owner" ON public.skills
  FOR INSERT WITH CHECK (auth.uid() = created_by AND is_custom = TRUE);

CREATE POLICY "Materials public read" ON public.materials FOR SELECT USING (TRUE);
CREATE POLICY "Materials custom insert by owner" ON public.materials
  FOR INSERT WITH CHECK (auth.uid() = created_by AND is_custom = TRUE);

CREATE POLICY "Tools public read" ON public.tools FOR SELECT USING (TRUE);
CREATE POLICY "Tools custom insert by owner" ON public.tools
  FOR INSERT WITH CHECK (auth.uid() = created_by AND is_custom = TRUE);

CREATE POLICY "Tags public read" ON public.tags FOR SELECT USING (TRUE);
CREATE POLICY "Tags custom insert by owner" ON public.tags
  FOR INSERT WITH CHECK (auth.uid() = created_by AND is_custom = TRUE);

-- Profile attributes: public read; strictly managed by profile owner
CREATE POLICY "Profile disciplines public read" ON public.profile_disciplines FOR SELECT USING (TRUE);
CREATE POLICY "Profile disciplines owned by user" ON public.profile_disciplines
  FOR ALL USING (auth.uid() = profile_id) WITH CHECK (auth.uid() = profile_id);

CREATE POLICY "Profile skills public read" ON public.profile_skills FOR SELECT USING (TRUE);
CREATE POLICY "Profile skills owned by user" ON public.profile_skills
  FOR ALL USING (auth.uid() = profile_id) WITH CHECK (auth.uid() = profile_id);

CREATE POLICY "Profile materials public read" ON public.profile_materials FOR SELECT USING (TRUE);
CREATE POLICY "Profile materials owned by user" ON public.profile_materials
  FOR ALL USING (auth.uid() = profile_id) WITH CHECK (auth.uid() = profile_id);

CREATE POLICY "Profile tools public read" ON public.profile_tools FOR SELECT USING (TRUE);
CREATE POLICY "Profile tools owned by user" ON public.profile_tools
  FOR ALL USING (auth.uid() = profile_id) WITH CHECK (auth.uid() = profile_id);

-- Artwork visibility & junction RLS
DROP POLICY IF EXISTS "Artworks public" ON public.artworks;
CREATE POLICY "Artworks readable by visibility" ON public.artworks
  FOR SELECT USING (visibility IN ('public', 'unlisted') OR auth.uid() = artist_id);

DROP POLICY IF EXISTS "Media public" ON public.artwork_media;
CREATE POLICY "Media readable by artwork visibility" ON public.artwork_media
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.artworks a
      WHERE a.id = artwork_id
        AND (a.visibility IN ('public', 'unlisted') OR a.artist_id = auth.uid())
    )
  );

CREATE POLICY "Artwork tags readable by visibility" ON public.artwork_tags
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.artworks a
      WHERE a.id = artwork_id
        AND (a.visibility IN ('public', 'unlisted') OR a.artist_id = auth.uid())
    )
  );
CREATE POLICY "Artwork tags managed by artist" ON public.artwork_tags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  );

CREATE POLICY "Artwork materials readable by visibility" ON public.artwork_materials
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.artworks a
      WHERE a.id = artwork_id
        AND (a.visibility IN ('public', 'unlisted') OR a.artist_id = auth.uid())
    )
  );
CREATE POLICY "Artwork materials managed by artist" ON public.artwork_materials
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  );

CREATE POLICY "Artwork tools readable by visibility" ON public.artwork_tools
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.artworks a
      WHERE a.id = artwork_id
        AND (a.visibility IN ('public', 'unlisted') OR a.artist_id = auth.uid())
    )
  );
CREATE POLICY "Artwork tools managed by artist" ON public.artwork_tools
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  );
