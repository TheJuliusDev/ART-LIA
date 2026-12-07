-- ARTÉLIA — The Living Atelier
-- PostgreSQL / Supabase Migration 003:
-- Normalized Profile Relations Hardening, Junction Ordering, Canonical Catalog Sync & Backward-Compatible View

-- 1. ADD JUNCTION ORDERING COLUMNS FOR RELATIONAL PROFILE MAPPING
ALTER TABLE public.profile_disciplines
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

ALTER TABLE public.profile_skills
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

ALTER TABLE public.profile_materials
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

ALTER TABLE public.profile_tools
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

-- 2. HARDEN ACHIEVEMENTS NORMALIZED TABLE (DEFAULTS, UPDATED_AT & INDEXES)
ALTER TABLE public.achievements
  ALTER COLUMN institution SET DEFAULT '',
  ALTER COLUMN year SET DEFAULT EXTRACT(YEAR FROM NOW())::INT;

ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE public.achievements
SET year_or_date = year::TEXT
WHERE (year_or_date IS NULL OR trim(year_or_date) = '') AND year IS NOT NULL;

CREATE OR REPLACE FUNCTION public.set_achievements_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_achievements_updated_at ON public.achievements;
CREATE TRIGGER trg_achievements_updated_at
  BEFORE UPDATE ON public.achievements
  FOR EACH ROW
  EXECUTE FUNCTION public.set_achievements_updated_at();

CREATE INDEX IF NOT EXISTS idx_achievements_profile_order
  ON public.achievements(profile_id, year DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profile_disciplines_order
  ON public.profile_disciplines(profile_id, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_profile_skills_order
  ON public.profile_skills(profile_id, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_profile_materials_order
  ON public.profile_materials(profile_id, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_profile_tools_order
  ON public.profile_tools(profile_id, sort_order ASC);

-- 3. ENSURE PREDEFINED CATALOG OPTIONS ARE CANONICAL (NEVER MISMARKED AS CUSTOM)
INSERT INTO public.disciplines (slug, name, description, sort_order, is_custom, created_by) VALUES
  ('visual-art', 'Visual Art', 'Painting, mixed media, printmaking, and tactile canvas work.', 1, FALSE, NULL),
  ('illustration', 'Illustration', 'Editorial, narrative, botanical, and experimental drawing.', 2, FALSE, NULL),
  ('animation', 'Animation', 'Frame-by-frame motion, stop-motion, and generative kinetics.', 3, FALSE, NULL),
  ('photography', 'Photography', 'Fine art, architectural, documentary, and analog darkroom.', 4, FALSE, NULL),
  ('3d', '3D Art & Spatial', 'Sculptural CGI, WebGL installations, and digital materiality.', 5, FALSE, NULL),
  ('fashion', 'Fashion & Textile', 'Avant-garde draping, woven fibers, and wearable sculpture.', 6, FALSE, NULL),
  ('architecture', 'Architecture', 'Spatial pavilions, material studies, and urban form.', 7, FALSE, NULL),
  ('music', 'Sound & Music', 'Ambient composition, electroacoustic scores, and sound art.', 8, FALSE, NULL),
  ('design', 'Design & Type', 'Editorial typography, exhibition systems, and object design.', 9, FALSE, NULL),
  ('sculpture', 'Ceramics & Sculpture', 'Stoneware, cast bronze, limestone, and kinetic form.', 10, FALSE, NULL),
  ('painting', 'Painting', 'Oil, acrylic, mineral pigments, and experimental canvas practice.', 11, FALSE, NULL),
  ('digital-art', 'Digital Art', 'Generative systems, digital painting, and screen-based fine art.', 12, FALSE, NULL),
  ('graphic-design', 'Graphic Design', 'Visual identity, poster craft, publication systems, and layout.', 13, FALSE, NULL),
  ('film', 'Film & Moving Image', 'Cinema, experimental short film, cinematography, and color grading.', 14, FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;

INSERT INTO public.skills (slug, name, is_custom, created_by) VALUES
  ('character-design', 'Character Design', FALSE, NULL),
  ('typography', 'Typography', FALSE, NULL),
  ('motion-graphics', 'Motion Graphics', FALSE, NULL),
  ('digital-painting', 'Digital Painting', FALSE, NULL),
  ('3d-modelling', '3D Modelling', FALSE, NULL),
  ('editing', 'Editing', FALSE, NULL),
  ('art-direction', 'Art Direction', FALSE, NULL),
  ('architectural-photography', 'Architectural Photography', FALSE, NULL),
  ('editorial-systems', 'Editorial Systems', FALSE, NULL),
  ('exhibition-curation', 'Exhibition Curation', FALSE, NULL),
  ('spatial-audio', 'Spatial Audio', FALSE, NULL),
  ('zero-waste-draping', 'Zero-Waste Draping', FALSE, NULL),
  ('printmaking', 'Printmaking', FALSE, NULL),
  ('storyboarding', 'Storyboarding', FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;

INSERT INTO public.materials (slug, name, is_custom, created_by) VALUES
  ('canvas', 'Canvas', FALSE, NULL),
  ('acrylic-paint', 'Acrylic Paint', FALSE, NULL),
  ('oil-paint', 'Oil Paint', FALSE, NULL),
  ('watercolour', 'Watercolour', FALSE, NULL),
  ('clay', 'Clay', FALSE, NULL),
  ('stoneware', 'Stoneware', FALSE, NULL),
  ('wood', 'Wood', FALSE, NULL),
  ('ink', 'Ink', FALSE, NULL),
  ('fabric', 'Fabric', FALSE, NULL),
  ('raw-linen', 'Raw Linen', FALSE, NULL),
  ('raw-silk', 'Raw Silk', FALSE, NULL),
  ('charcoal', 'Charcoal', FALSE, NULL),
  ('limestone', 'Limestone', FALSE, NULL),
  ('bronze', 'Bronze', FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;

INSERT INTO public.tools (slug, name, is_custom, created_by) VALUES
  ('blender', 'Blender', FALSE, NULL),
  ('procreate', 'Procreate', FALSE, NULL),
  ('photoshop', 'Photoshop', FALSE, NULL),
  ('illustrator', 'Illustrator', FALSE, NULL),
  ('figma', 'Figma', FALSE, NULL),
  ('cinema-4d', 'Cinema 4D', FALSE, NULL),
  ('after-effects', 'After Effects', FALSE, NULL),
  ('touchdesigner', 'TouchDesigner', FALSE, NULL),
  ('houdini', 'Houdini', FALSE, NULL),
  ('zbrush', 'ZBrush', FALSE, NULL),
  ('ableton-live', 'Ableton Live', FALSE, NULL),
  ('max-msp', 'Max/MSP', FALSE, NULL),
  ('davinci-resolve', 'DaVinci Resolve', FALSE, NULL),
  ('glyphs-3', 'Glyphs 3', FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;

-- 4. BACKWARD-COMPATIBLE LEGACY DATA MIGRATION GUARD (IF artist_skills STILL EXISTS)
DO $$
BEGIN
  IF to_regclass('public.artist_skills') IS NOT NULL THEN
    INSERT INTO public.skills (slug, name, is_custom, created_by)
    SELECT DISTINCT
      trim(both '-' from regexp_replace(lower(trim(skill_name)), '[^a-z0-9]+', '-', 'g')) AS slug,
      trim(skill_name) AS name,
      TRUE,
      profile_id
    FROM public.artist_skills
    WHERE trim(skill_name) <> ''
      AND trim(both '-' from regexp_replace(lower(trim(skill_name)), '[^a-z0-9]+', '-', 'g')) <> ''
    ON CONFLICT (slug) DO NOTHING;

    INSERT INTO public.profile_skills (profile_id, skill_id)
    SELECT DISTINCT ask.profile_id, s.id
    FROM public.artist_skills ask
    JOIN public.skills s
      ON s.slug = trim(both '-' from regexp_replace(lower(trim(ask.skill_name)), '[^a-z0-9]+', '-', 'g'))
    WHERE trim(ask.skill_name) <> ''
    ON CONFLICT (profile_id, skill_id) DO NOTHING;

    INSERT INTO public.tools (slug, name, is_custom, created_by)
    SELECT DISTINCT
      trim(both '-' from regexp_replace(lower(trim(tool_name)), '[^a-z0-9]+', '-', 'g')) AS slug,
      trim(tool_name) AS name,
      TRUE,
      profile_id
    FROM public.artist_skills
    WHERE trim(tool_name) <> ''
      AND trim(both '-' from regexp_replace(lower(trim(tool_name)), '[^a-z0-9]+', '-', 'g')) <> ''
    ON CONFLICT (slug) DO NOTHING;

    INSERT INTO public.profile_tools (profile_id, tool_id)
    SELECT DISTINCT ask.profile_id, t.id
    FROM public.artist_skills ask
    JOIN public.tools t
      ON t.slug = trim(both '-' from regexp_replace(lower(trim(ask.tool_name)), '[^a-z0-9]+', '-', 'g'))
    WHERE trim(ask.tool_name) <> ''
    ON CONFLICT (profile_id, tool_id) DO NOTHING;

    INSERT INTO public.profile_disciplines (profile_id, discipline_id)
    SELECT DISTINCT ask.profile_id, ask.discipline_id
    FROM public.artist_skills ask
    WHERE ask.discipline_id IS NOT NULL
    ON CONFLICT (profile_id, discipline_id) DO NOTHING;

    DROP TABLE public.artist_skills;
  END IF;
END $$;

-- 5. SLUG NORMALIZER HELPER FUNCTION
CREATE OR REPLACE FUNCTION public.artelia_slugify(raw_text TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT left(
    trim(both '-' from regexp_replace(lower(coalesce(trim(raw_text), '')), '[^a-z0-9]+', '-', 'g')),
    48
  );
$$;

-- 6. TRANSACTIONAL RELATIONAL PROFILE ATTRIBUTE SYNC RPC (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.sync_profile_relations(
  p_profile_id UUID,
  p_disciplines TEXT[] DEFAULT NULL,
  p_skills TEXT[] DEFAULT NULL,
  p_materials TEXT[] DEFAULT NULL,
  p_tools TEXT[] DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_raw TEXT;
  v_slug TEXT;
  v_item_id UUID;
  v_idx INT;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_profile_id THEN
    RAISE EXCEPTION 'Unauthorized: cannot modify another user profile relations.';
  END IF;

  -- Sync disciplines
  IF p_disciplines IS NOT NULL THEN
    DELETE FROM public.profile_disciplines WHERE profile_id = p_profile_id;
    v_idx := 0;
    FOREACH v_raw IN ARRAY p_disciplines LOOP
      v_slug := public.artelia_slugify(v_raw);
      CONTINUE WHEN v_slug = '';
      SELECT id INTO v_item_id
      FROM public.disciplines
      WHERE slug = v_slug OR lower(name) = lower(trim(v_raw))
      LIMIT 1;
      IF v_item_id IS NULL THEN
        INSERT INTO public.disciplines (slug, name, description, is_custom, created_by)
        VALUES (v_slug, left(trim(v_raw), 56), 'Custom creative discipline.', TRUE, p_profile_id)
        ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
        RETURNING id INTO v_item_id;
      END IF;
      INSERT INTO public.profile_disciplines (profile_id, discipline_id, sort_order)
      VALUES (p_profile_id, v_item_id, v_idx)
      ON CONFLICT (profile_id, discipline_id) DO NOTHING;
      v_idx := v_idx + 1;
    END LOOP;
  END IF;

  -- Sync skills
  IF p_skills IS NOT NULL THEN
    DELETE FROM public.profile_skills WHERE profile_id = p_profile_id;
    v_idx := 0;
    FOREACH v_raw IN ARRAY p_skills LOOP
      v_slug := public.artelia_slugify(v_raw);
      CONTINUE WHEN v_slug = '';
      SELECT id INTO v_item_id
      FROM public.skills
      WHERE slug = v_slug OR lower(name) = lower(trim(v_raw))
      LIMIT 1;
      IF v_item_id IS NULL THEN
        INSERT INTO public.skills (slug, name, is_custom, created_by)
        VALUES (v_slug, left(trim(v_raw), 56), TRUE, p_profile_id)
        ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
        RETURNING id INTO v_item_id;
      END IF;
      INSERT INTO public.profile_skills (profile_id, skill_id, sort_order)
      VALUES (p_profile_id, v_item_id, v_idx)
      ON CONFLICT (profile_id, skill_id) DO NOTHING;
      v_idx := v_idx + 1;
    END LOOP;
  END IF;

  -- Sync materials
  IF p_materials IS NOT NULL THEN
    DELETE FROM public.profile_materials WHERE profile_id = p_profile_id;
    v_idx := 0;
    FOREACH v_raw IN ARRAY p_materials LOOP
      v_slug := public.artelia_slugify(v_raw);
      CONTINUE WHEN v_slug = '';
      SELECT id INTO v_item_id
      FROM public.materials
      WHERE slug = v_slug OR lower(name) = lower(trim(v_raw))
      LIMIT 1;
      IF v_item_id IS NULL THEN
        INSERT INTO public.materials (slug, name, is_custom, created_by)
        VALUES (v_slug, left(trim(v_raw), 56), TRUE, p_profile_id)
        ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
        RETURNING id INTO v_item_id;
      END IF;
      INSERT INTO public.profile_materials (profile_id, material_id, sort_order)
      VALUES (p_profile_id, v_item_id, v_idx)
      ON CONFLICT (profile_id, material_id) DO NOTHING;
      v_idx := v_idx + 1;
    END LOOP;
  END IF;

  -- Sync tools
  IF p_tools IS NOT NULL THEN
    DELETE FROM public.profile_tools WHERE profile_id = p_profile_id;
    v_idx := 0;
    FOREACH v_raw IN ARRAY p_tools LOOP
      v_slug := public.artelia_slugify(v_raw);
      CONTINUE WHEN v_slug = '';
      SELECT id INTO v_item_id
      FROM public.tools
      WHERE slug = v_slug OR lower(name) = lower(trim(v_raw))
      LIMIT 1;
      IF v_item_id IS NULL THEN
        INSERT INTO public.tools (slug, name, is_custom, created_by)
        VALUES (v_slug, left(trim(v_raw), 56), TRUE, p_profile_id)
        ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
        RETURNING id INTO v_item_id;
      END IF;
      INSERT INTO public.profile_tools (profile_id, tool_id, sort_order)
      VALUES (p_profile_id, v_item_id, v_idx)
      ON CONFLICT (profile_id, tool_id) DO NOTHING;
      v_idx := v_idx + 1;
    END LOOP;
  END IF;
END;
$$;

-- 7. BACKWARD-COMPATIBLE READ VIEW RESOLVING RELATIONAL PROFILE DATA + FLAT ARRAY PROJECTIONS
CREATE OR REPLACE VIEW public.profiles_with_relations
WITH (security_invoker = true) AS
SELECT
  p.*,
  COALESCE(
    (
      SELECT array_agg(d.slug ORDER BY pd.sort_order ASC, d.name ASC)
      FROM public.profile_disciplines pd
      JOIN public.disciplines d ON d.id = pd.discipline_id
      WHERE pd.profile_id = p.id
    ),
    ARRAY[]::TEXT[]
  ) AS disciplines,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'slug', d.slug,
          'name', d.name,
          'description', d.description,
          'isCustom', d.is_custom,
          'createdBy', d.created_by
        )
        ORDER BY pd.sort_order ASC, d.name ASC
      )
      FROM public.profile_disciplines pd
      JOIN public.disciplines d ON d.id = pd.discipline_id
      WHERE pd.profile_id = p.id
    ),
    '[]'::jsonb
  ) AS discipline_items,
  COALESCE(
    (
      SELECT array_agg(s.name ORDER BY ps.sort_order ASC, s.name ASC)
      FROM public.profile_skills ps
      JOIN public.skills s ON s.id = ps.skill_id
      WHERE ps.profile_id = p.id
    ),
    ARRAY[]::TEXT[]
  ) AS skills,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'slug', s.slug,
          'name', s.name,
          'isCustom', s.is_custom,
          'createdBy', s.created_by
        )
        ORDER BY ps.sort_order ASC, s.name ASC
      )
      FROM public.profile_skills ps
      JOIN public.skills s ON s.id = ps.skill_id
      WHERE ps.profile_id = p.id
    ),
    '[]'::jsonb
  ) AS skill_items,
  COALESCE(
    (
      SELECT array_agg(m.name ORDER BY pm.sort_order ASC, m.name ASC)
      FROM public.profile_materials pm
      JOIN public.materials m ON m.id = pm.material_id
      WHERE pm.profile_id = p.id
    ),
    ARRAY[]::TEXT[]
  ) AS materials,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'slug', m.slug,
          'name', m.name,
          'isCustom', m.is_custom,
          'createdBy', m.created_by
        )
        ORDER BY pm.sort_order ASC, m.name ASC
      )
      FROM public.profile_materials pm
      JOIN public.materials m ON m.id = pm.material_id
      WHERE pm.profile_id = p.id
    ),
    '[]'::jsonb
  ) AS material_items,
  COALESCE(
    (
      SELECT array_agg(t.name ORDER BY pt.sort_order ASC, t.name ASC)
      FROM public.profile_tools pt
      JOIN public.tools t ON t.id = pt.tool_id
      WHERE pt.profile_id = p.id
    ),
    ARRAY[]::TEXT[]
  ) AS tools,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'slug', t.slug,
          'name', t.name,
          'isCustom', t.is_custom,
          'createdBy', t.created_by
        )
        ORDER BY pt.sort_order ASC, t.name ASC
      )
      FROM public.profile_tools pt
      JOIN public.tools t ON t.id = pt.tool_id
      WHERE pt.profile_id = p.id
    ),
    '[]'::jsonb
  ) AS tool_items,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'profileId', a.profile_id,
          'title', a.title,
          'achievementType', a.achievement_type,
          'institution', a.institution,
          'year', a.year,
          'yearOrDate', a.year_or_date,
          'description', a.description,
          'evidenceUrl', a.evidence_url,
          'certificateUrl', a.certificate_url
        )
        ORDER BY a.year DESC, a.created_at DESC
      )
      FROM public.achievements a
      WHERE a.profile_id = p.id
    ),
    '[]'::jsonb
  ) AS achievements
FROM public.profiles p;
