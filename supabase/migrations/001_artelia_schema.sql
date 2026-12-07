-- ARTÉLIA — The Living Atelier
-- PostgreSQL / Supabase Migration 001: Core Relational Schema & Row Level Security

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES (Unified creative identity: artists, enthusiasts, recruiters, curators)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL CHECK (char_length(username) >= 3 AND char_length(username) <= 32),
  display_name TEXT NOT NULL CHECK (char_length(display_name) >= 2),
  bio TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  availability_status TEXT NOT NULL DEFAULT 'open_to_commissions'
    CHECK (availability_status IN ('open_to_commissions', 'available_for_hire', 'curating_and_hiring', 'studio_focus')),
  is_emerging BOOLEAN NOT NULL DEFAULT FALSE,
  website_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. DISCIPLINES
CREATE TABLE IF NOT EXISTS public.disciplines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. ARTIST SKILLS & TOOLS
CREATE TABLE IF NOT EXISTS public.artist_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  discipline_id UUID REFERENCES public.disciplines(id) ON DELETE SET NULL,
  skill_name TEXT NOT NULL,
  tool_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, skill_name)
);

-- 4. ARTWORKS
CREATE TABLE IF NOT EXISTS public.artworks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  discipline_id UUID NOT NULL REFERENCES public.disciplines(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(title) >= 2 AND char_length(title) <= 140),
  description TEXT NOT NULL DEFAULT '',
  process_notes TEXT NOT NULL DEFAULT '',
  project_group TEXT NOT NULL DEFAULT '',
  medium_type TEXT NOT NULL DEFAULT 'image'
    CHECK (medium_type IN ('image', 'video', 'animation', '3d_render', 'audio', 'multimedia')),
  dimensions_or_spec TEXT NOT NULL DEFAULT '',
  year_created INT NOT NULL DEFAULT EXTRACT(YEAR FROM NOW())::INT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_curated BOOLEAN NOT NULL DEFAULT FALSE,
  ownership_declared BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ARTWORK MEDIA
CREATE TABLE IF NOT EXISTS public.artwork_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  media_url TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  aspect_ratio TEXT NOT NULL DEFAULT '4:3',
  caption TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ARTWORK LIKES
CREATE TABLE IF NOT EXISTS public.artwork_likes (
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (artwork_id, profile_id)
);

-- 7. COMMENTS
CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) >= 1 AND char_length(body) <= 1500),
  is_critique BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. FOLLOWS
CREATE TABLE IF NOT EXISTS public.follows (
  follower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

-- 9. COLLECTIONS & COLLECTION ITEMS
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  curator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) >= 2 AND char_length(title) <= 120),
  description TEXT NOT NULL DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.collection_items (
  collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  artwork_id UUID NOT NULL REFERENCES public.artworks(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (collection_id, artwork_id)
);

-- 10. CONVERSATIONS & PARTICIPANTS
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_b UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_request BOOLEAN NOT NULL DEFAULT FALSE,
  accepted_by_recipient BOOLEAN NOT NULL DEFAULT TRUE,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (participant_a <> participant_b),
  UNIQUE (participant_a, participant_b)
);

-- 11. MESSAGES
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) >= 1 AND char_length(body) <= 4000),
  shared_artwork_id UUID REFERENCES public.artworks(id) ON DELETE SET NULL,
  message_kind TEXT NOT NULL DEFAULT 'text' CHECK (message_kind IN ('text', 'artwork_share', 'commission_brief')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. COMMISSION REQUESTS
CREATE TABLE IF NOT EXISTS public.commission_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  artist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_title TEXT NOT NULL,
  project_brief TEXT NOT NULL,
  budget_range TEXT NOT NULL,
  timeline TEXT NOT NULL,
  requirements TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. OPPORTUNITIES
CREATE TABLE IF NOT EXISTS public.opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poster_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('job', 'commission', 'collaboration', 'competition')),
  title TEXT NOT NULL,
  organization TEXT NOT NULL,
  description TEXT NOT NULL,
  required_skills TEXT[] NOT NULL DEFAULT '{}',
  budget_label TEXT NOT NULL,
  location_label TEXT NOT NULL,
  is_remote BOOLEAN NOT NULL DEFAULT TRUE,
  deadline TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. APPLICATIONS
CREATE TABLE IF NOT EXISTS public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  portfolio_url TEXT NOT NULL,
  proposal TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'in_review', 'shortlisted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (opportunity_id, applicant_id)
);

-- 15. CHALLENGES
CREATE TABLE IF NOT EXISTS public.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  discipline_slug TEXT NOT NULL,
  week_label TEXT NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. ACHIEVEMENTS
CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  institution TEXT NOT NULL,
  year INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. REPORTS
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('artwork', 'profile', 'comment', 'message')),
  target_id UUID NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. BLOCKS
CREATE TABLE IF NOT EXISTS public.blocks (
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_artworks_artist ON public.artworks(artist_id);
CREATE INDEX IF NOT EXISTS idx_artworks_discipline ON public.artworks(discipline_id);
CREATE INDEX IF NOT EXISTS idx_artworks_created ON public.artworks(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_artwork_media_artwork ON public.artwork_media(artwork_id);
CREATE INDEX IF NOT EXISTS idx_comments_artwork ON public.comments(artwork_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_opportunities_deadline ON public.opportunities(deadline ASC);
CREATE INDEX IF NOT EXISTS idx_applications_applicant ON public.applications(applicant_id);

-- ROW LEVEL SECURITY (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disciplines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artist_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artworks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artwork_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artwork_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;

-- Public read policies for gallery discovery
CREATE POLICY "Public profiles readable" ON public.profiles FOR SELECT USING (TRUE);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Disciplines public" ON public.disciplines FOR SELECT USING (TRUE);
CREATE POLICY "Skills public" ON public.artist_skills FOR SELECT USING (TRUE);
CREATE POLICY "Skills owned by user" ON public.artist_skills FOR ALL USING (auth.uid() = profile_id);

CREATE POLICY "Artworks public" ON public.artworks FOR SELECT USING (TRUE);
CREATE POLICY "Artworks managed by artist" ON public.artworks FOR ALL USING (auth.uid() = artist_id);

CREATE POLICY "Media public" ON public.artwork_media FOR SELECT USING (TRUE);
CREATE POLICY "Media managed by owner" ON public.artwork_media FOR ALL USING (
  EXISTS (SELECT 1 FROM public.artworks a WHERE a.id = artwork_id AND a.artist_id = auth.uid())
);

CREATE POLICY "Likes public read" ON public.artwork_likes FOR SELECT USING (TRUE);
CREATE POLICY "Likes managed by self" ON public.artwork_likes FOR ALL USING (auth.uid() = profile_id);

CREATE POLICY "Comments public read" ON public.comments FOR SELECT USING (TRUE);
CREATE POLICY "Comments created by self" ON public.comments FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Comments deleted by author" ON public.comments FOR DELETE USING (auth.uid() = author_id);

CREATE POLICY "Follows public read" ON public.follows FOR SELECT USING (TRUE);
CREATE POLICY "Follows managed by follower" ON public.follows FOR ALL USING (auth.uid() = follower_id);

CREATE POLICY "Public collections readable" ON public.collections FOR SELECT USING (is_public OR auth.uid() = curator_id);
CREATE POLICY "Collections managed by curator" ON public.collections FOR ALL USING (auth.uid() = curator_id);

CREATE POLICY "Collection items readable" ON public.collection_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_id AND (c.is_public OR c.curator_id = auth.uid()))
);
CREATE POLICY "Collection items managed by curator" ON public.collection_items FOR ALL USING (
  EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_id AND c.curator_id = auth.uid())
);

-- Strict privacy for conversations, messages, commission requests, applications, blocks, reports
CREATE POLICY "Conversations participant select" ON public.conversations FOR SELECT
  USING (auth.uid() = participant_a OR auth.uid() = participant_b);

CREATE POLICY "Conversations participant update" ON public.conversations FOR UPDATE
  USING (auth.uid() = participant_a OR auth.uid() = participant_b);

CREATE POLICY "Conversations participant insert when unblocked" ON public.conversations FOR INSERT
  WITH CHECK (
    (auth.uid() = participant_a OR auth.uid() = participant_b)
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = participant_a AND b.blocked_id = participant_b)
         OR (b.blocker_id = participant_b AND b.blocked_id = participant_a)
    )
  );

CREATE POLICY "Messages participant only" ON public.messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())
    )
  );

CREATE POLICY "Messages sendable by participant when unblocked" ON public.messages FOR INSERT
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())
        AND NOT EXISTS (
          SELECT 1 FROM public.blocks b
          WHERE (b.blocker_id = c.participant_a AND b.blocked_id = c.participant_b)
             OR (b.blocker_id = c.participant_b AND b.blocked_id = c.participant_a)
        )
    )
  );

CREATE POLICY "Commission requests participant only" ON public.commission_requests FOR ALL
  USING (auth.uid() = requester_id OR auth.uid() = artist_id);

CREATE POLICY "Opportunities public read" ON public.opportunities FOR SELECT USING (TRUE);
CREATE POLICY "Opportunities managed by poster" ON public.opportunities FOR ALL USING (auth.uid() = poster_id);

CREATE POLICY "Applications visible to applicant and poster" ON public.applications FOR SELECT
  USING (
    auth.uid() = applicant_id
    OR EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND o.poster_id = auth.uid())
  );
CREATE POLICY "Applications submitted by self" ON public.applications FOR INSERT
  WITH CHECK (auth.uid() = applicant_id);
CREATE POLICY "Applications reviewed by poster" ON public.applications FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND o.poster_id = auth.uid())
  );

CREATE POLICY "Challenges public" ON public.challenges FOR SELECT USING (TRUE);
CREATE POLICY "Achievements public" ON public.achievements FOR SELECT USING (TRUE);
CREATE POLICY "Achievements owned by user" ON public.achievements FOR ALL USING (auth.uid() = profile_id);

CREATE POLICY "Reports visible to reporter" ON public.reports FOR SELECT USING (auth.uid() = reporter_id);
CREATE POLICY "Reports created by authenticated user" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "Blocks managed by blocker" ON public.blocks FOR ALL USING (auth.uid() = blocker_id);
