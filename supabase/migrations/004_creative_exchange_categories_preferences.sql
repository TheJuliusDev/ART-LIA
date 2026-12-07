-- ARTÉLIA — The Living Atelier
-- PostgreSQL / Supabase Migration 004:
-- 1. Inclusive Creative Ecosystem Catalog Expansion (Fashion, Modelling, Beauty & Makeup, Interior Design, Dance & Performance, Crafts, etc.)
-- 2. Multi-Category Support for Published Works (categories + artwork_categories + backfill)
-- 3. The Creative Exchange (community_posts, community_comments, community_reactions, collaboration_requests)
-- 4. Persistent Feed Layout Preferences (user_feed_preferences)
-- 5. Extended Moderation Report Target Types & Security Policies

-- =========================================================================
-- 1. EXPAND CANONICAL DISCIPLINES, SKILLS, MATERIALS & TOOLS
-- =========================================================================
INSERT INTO public.disciplines (slug, name, description, sort_order, is_custom, created_by) VALUES
  ('visual-art', 'Visual Art', 'Painting, mixed media, printmaking, and tactile canvas work.', 1, FALSE, NULL),
  ('illustration', 'Illustration', 'Editorial, narrative, botanical, and experimental drawing.', 2, FALSE, NULL),
  ('animation', 'Animation', 'Frame-by-frame motion, stop-motion, and generative kinetics.', 3, FALSE, NULL),
  ('photography', 'Photography', 'Fine art, editorial portraiture, architectural, and analog darkroom.', 4, FALSE, NULL),
  ('3d', '3D Art & Spatial', 'Sculptural CGI, WebGL installations, and digital materiality.', 5, FALSE, NULL),
  ('fashion', 'Fashion', 'Avant-garde draping, garment architecture, textile design, and runway direction.', 6, FALSE, NULL),
  ('modelling', 'Modelling', 'Editorial, runway, movement, and visual campaign performance.', 7, FALSE, NULL),
  ('beauty-makeup', 'Beauty & Makeup', 'Editorial makeup artistry, prosthetics, hair sculpting, and look direction.', 8, FALSE, NULL),
  ('architecture', 'Architecture', 'Spatial pavilions, material studies, and urban form.', 9, FALSE, NULL),
  ('interior-design', 'Interior Design', 'Spatial curation, bespoke furniture, lighting, and tactile environments.', 10, FALSE, NULL),
  ('music', 'Music & Sound', 'Ambient composition, electroacoustic scores, and sound art.', 11, FALSE, NULL),
  ('dance-performance', 'Dance & Performance', 'Choreography, live movement studies, stagecraft, and performance art.', 12, FALSE, NULL),
  ('graphic-design', 'Graphic Design', 'Visual identity, poster craft, publication systems, and layout.', 13, FALSE, NULL),
  ('digital-art', 'Digital Art', 'Generative systems, digital painting, and screen-based fine art.', 14, FALSE, NULL),
  ('film', 'Film & Video', 'Cinema, experimental short film, cinematography, and color grading.', 15, FALSE, NULL),
  ('crafts', 'Crafts & Ceramics', 'Hand-thrown stoneware, woodworking, weaving, metalcraft, and object making.', 16, FALSE, NULL),
  ('design', 'Design & Type', 'Editorial typography, exhibition systems, and object design.', 17, FALSE, NULL),
  ('sculpture', 'Sculpture', 'Stoneware, cast bronze, limestone, and kinetic form.', 18, FALSE, NULL),
  ('painting', 'Painting', 'Oil, acrylic, mineral pigments, and experimental canvas practice.', 19, FALSE, NULL),
  ('other', 'Other', 'Cross-disciplinary, hybrid, and emerging creative practices.', 20, FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      is_custom = FALSE,
      created_by = NULL;

INSERT INTO public.skills (slug, name, is_custom, created_by) VALUES
  ('character-design', 'Character Design', FALSE, NULL),
  ('typography', 'Typography', FALSE, NULL),
  ('motion-graphics', 'Motion Graphics', FALSE, NULL),
  ('digital-painting', 'Digital Painting', FALSE, NULL),
  ('3d-modelling', '3D Modelling', FALSE, NULL),
  ('editing', 'Editing', FALSE, NULL),
  ('video-editing', 'Video Editing', FALSE, NULL),
  ('art-direction', 'Art Direction', FALSE, NULL),
  ('styling', 'Styling', FALSE, NULL),
  ('makeup-artistry', 'Makeup Artistry', FALSE, NULL),
  ('modelling', 'Modelling', FALSE, NULL),
  ('sewing', 'Sewing', FALSE, NULL),
  ('pattern-cutting', 'Pattern Cutting', FALSE, NULL),
  ('choreography', 'Choreography', FALSE, NULL),
  ('set-design', 'Set Design', FALSE, NULL),
  ('spatial-design', 'Spatial Design', FALSE, NULL),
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
  ('metal', 'Metal', FALSE, NULL),
  ('stone', 'Stone', FALSE, NULL),
  ('paper', 'Paper', FALSE, NULL),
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
  ('premiere-pro', 'Premiere Pro', FALSE, NULL),
  ('lightroom', 'Lightroom', FALSE, NULL),
  ('clo-3d', 'CLO 3D', FALSE, NULL),
  ('rhino-3d', 'Rhino 3D', FALSE, NULL),
  ('autocad', 'AutoCAD', FALSE, NULL),
  ('touchdesigner', 'TouchDesigner', FALSE, NULL),
  ('houdini', 'Houdini', FALSE, NULL),
  ('zbrush', 'ZBrush', FALSE, NULL),
  ('ableton-live', 'Ableton Live', FALSE, NULL),
  ('logic-pro', 'Logic Pro', FALSE, NULL),
  ('max-msp', 'Max/MSP', FALSE, NULL),
  ('davinci-resolve', 'DaVinci Resolve', FALSE, NULL),
  ('glyphs-3', 'Glyphs 3', FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;

-- =========================================================================
-- 2. MULTI-CATEGORY WORK CLASSIFICATION (CATEGORIES + ARTWORK_CATEGORIES)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 100,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.categories (slug, name, description, sort_order, is_custom, created_by)
SELECT d.slug, d.name, d.description, d.sort_order, d.is_custom, d.created_by
FROM public.disciplines d
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description;

CREATE TABLE IF NOT EXISTS public.artwork_categories (
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (artwork_id, category_id)
);

-- Backfill existing single-discipline artworks into artwork_categories without losing data
INSERT INTO public.artwork_categories (artwork_id, category_id, sort_order)
SELECT a.id, c.id, 0
FROM public.artworks a
JOIN public.disciplines d ON d.id = a.discipline_id
JOIN public.categories c ON c.slug = d.slug
ON CONFLICT (artwork_id, category_id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_categories_slug ON public.categories(slug);
CREATE INDEX IF NOT EXISTS idx_artwork_categories_cat ON public.artwork_categories(category_id);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artwork_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Categories public read" ON public.categories;
CREATE POLICY "Categories public read" ON public.categories FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "Categories custom insert by owner" ON public.categories;
CREATE POLICY "Categories custom insert by owner" ON public.categories
  FOR INSERT WITH CHECK (auth.uid() = created_by AND is_custom = TRUE);

DROP POLICY IF EXISTS "Artwork categories readable by visibility" ON public.artwork_categories;
CREATE POLICY "Artwork categories readable by visibility" ON public.artwork_categories
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.artworks a
      WHERE a.id = artwork_id
        AND (a.visibility IN ('public', 'unlisted') OR a.artist_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS "Artwork categories managed by artist" ON public.artwork_categories;
CREATE POLICY "Artwork categories managed by artist" ON public.artwork_categories
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
  );

-- =========================================================================
-- 3. THE CREATIVE EXCHANGE (DISCUSSIONS, QUESTIONS, EXPERIENCES, COLLABS)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_type TEXT NOT NULL DEFAULT 'discussion'
    CHECK (post_type IN ('discussion', 'question', 'experience')),
  title TEXT NOT NULL CHECK (char_length(title) >= 3 AND char_length(title) <= 160),
  body TEXT NOT NULL CHECK (char_length(body) >= 4 AND char_length(body) <= 5000),
  image_url TEXT NOT NULL DEFAULT '',
  discipline_slug TEXT NOT NULL DEFAULT 'other',
  topic TEXT NOT NULL DEFAULT 'Process & Practice',
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  reaction_count INT NOT NULL DEFAULT 0,
  comment_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_comment_id UUID REFERENCES public.community_comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) >= 1 AND char_length(body) <= 2500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.community_reactions (
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.collaboration_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) >= 3 AND char_length(title) <= 160),
  description TEXT NOT NULL CHECK (char_length(description) >= 8 AND char_length(description) <= 4000),
  required_disciplines TEXT[] NOT NULL DEFAULT '{}',
  required_skills TEXT[] NOT NULL DEFAULT '{}',
  location TEXT NOT NULL DEFAULT 'Remote / Flexible',
  is_remote BOOLEAN NOT NULL DEFAULT TRUE,
  deadline TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_posts_type_created
  ON public.community_posts(post_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_posts_discipline
  ON public.community_posts(discipline_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_comments_post
  ON public.community_comments(post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_collab_requests_status_created
  ON public.collaboration_requests(status, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_generic_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_community_posts_updated_at ON public.community_posts;
CREATE TRIGGER trg_community_posts_updated_at
  BEFORE UPDATE ON public.community_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_generic_updated_at();

DROP TRIGGER IF EXISTS trg_collab_requests_updated_at ON public.collaboration_requests;
CREATE TRIGGER trg_collab_requests_updated_at
  BEFORE UPDATE ON public.collaboration_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_generic_updated_at();

ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collaboration_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Community posts readable unless blocked" ON public.community_posts;
CREATE POLICY "Community posts readable unless blocked" ON public.community_posts
  FOR SELECT USING (
    auth.uid() IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = auth.uid() AND b.blocked_id = author_id)
         OR (b.blocker_id = author_id AND b.blocked_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS "Community posts managed by author" ON public.community_posts;
CREATE POLICY "Community posts managed by author" ON public.community_posts
  FOR ALL USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Community comments readable unless blocked" ON public.community_comments;
CREATE POLICY "Community comments readable unless blocked" ON public.community_comments
  FOR SELECT USING (
    auth.uid() IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = auth.uid() AND b.blocked_id = author_id)
         OR (b.blocker_id = author_id AND b.blocked_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS "Community comments created by self" ON public.community_comments;
CREATE POLICY "Community comments created by self" ON public.community_comments
  FOR INSERT WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS "Community comments deleted by author" ON public.community_comments;
CREATE POLICY "Community comments deleted by author" ON public.community_comments
  FOR DELETE USING (auth.uid() = author_id);

DROP POLICY IF EXISTS "Community reactions public read" ON public.community_reactions;
CREATE POLICY "Community reactions public read" ON public.community_reactions
  FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "Community reactions managed by self" ON public.community_reactions;
CREATE POLICY "Community reactions managed by self" ON public.community_reactions
  FOR ALL USING (auth.uid() = profile_id) WITH CHECK (auth.uid() = profile_id);

DROP POLICY IF EXISTS "Collaborations readable unless blocked" ON public.collaboration_requests;
CREATE POLICY "Collaborations readable unless blocked" ON public.collaboration_requests
  FOR SELECT USING (
    auth.uid() IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = auth.uid() AND b.blocked_id = author_id)
         OR (b.blocker_id = author_id AND b.blocked_id = auth.uid())
    )
  );
DROP POLICY IF EXISTS "Collaborations managed by author" ON public.collaboration_requests;
CREATE POLICY "Collaborations managed by author" ON public.collaboration_requests
  FOR ALL USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);

-- =========================================================================
-- 4. PERSISTENT FEED LAYOUT PREFERENCES
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.user_feed_preferences (
  profile_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  discover_layout TEXT NOT NULL DEFAULT 'masonry'
    CHECK (discover_layout IN ('masonry', 'grid', 'list')),
  community_layout TEXT NOT NULL DEFAULT 'list'
    CHECK (community_layout IN ('list', 'grid')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_user_feed_prefs_updated_at ON public.user_feed_preferences;
CREATE TRIGGER trg_user_feed_prefs_updated_at
  BEFORE UPDATE ON public.user_feed_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_generic_updated_at();

ALTER TABLE public.user_feed_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Feed preferences managed by owner" ON public.user_feed_preferences;
CREATE POLICY "Feed preferences managed by owner" ON public.user_feed_preferences
  FOR ALL USING (auth.uid() = profile_id) WITH CHECK (auth.uid() = profile_id);

-- =========================================================================
-- 5. EXTEND MODERATION REPORTS TARGET TYPES SAFELY
-- =========================================================================
ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS reports_target_type_check;

ALTER TABLE public.reports
  ADD CONSTRAINT reports_target_type_check
  CHECK (
    target_type IN (
      'artwork',
      'profile',
      'comment',
      'message',
      'community_post',
      'community_comment',
      'collaboration_request'
    )
  );
