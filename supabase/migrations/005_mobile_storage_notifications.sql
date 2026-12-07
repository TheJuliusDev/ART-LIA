-- ARTÉLIA — Shared Web & Mobile Backend
-- PostgreSQL / Supabase Migration 005:
-- 1. Shared Supabase Storage Bucket ('artelia-media') for artworks, avatars, covers & community images
-- 2. Realtime Notifications Table & Triggers (followers, likes, comments, replies, messages, collaborations)
-- 3. Safely register shared tables on supabase_realtime publication

-- =========================================================================
-- 1. SHARED SUPABASE STORAGE BUCKET ('artelia-media')
-- =========================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'artelia-media',
  'artelia-media',
  TRUE,
  10485760,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'audio/mpeg',
    'audio/wav',
    'model/gltf-binary',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Artelia media public read" ON storage.objects;
CREATE POLICY "Artelia media public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'artelia-media');

DROP POLICY IF EXISTS "Artelia media authenticated owner upload" ON storage.objects;
CREATE POLICY "Artelia media authenticated owner upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'artelia-media'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Artelia media owner update" ON storage.objects;
CREATE POLICY "Artelia media owner update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'artelia-media'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Artelia media owner delete" ON storage.objects;
CREATE POLICY "Artelia media owner delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'artelia-media'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- =========================================================================
-- 2. NOTIFICATIONS TABLE & RLS
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  kind TEXT NOT NULL
    CHECK (kind IN ('follow', 'like', 'comment', 'reply', 'message', 'collaboration')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  entity_id UUID,
  entity_type TEXT NOT NULL DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications(recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON public.notifications(recipient_id, is_read)
  WHERE is_read = FALSE;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Notifications readable by recipient" ON public.notifications;
CREATE POLICY "Notifications readable by recipient" ON public.notifications
  FOR SELECT USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Notifications updatable by recipient" ON public.notifications;
CREATE POLICY "Notifications updatable by recipient" ON public.notifications
  FOR UPDATE USING (auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Notifications deletable by recipient" ON public.notifications;
CREATE POLICY "Notifications deletable by recipient" ON public.notifications
  FOR DELETE USING (auth.uid() = recipient_id);

-- =========================================================================
-- 3. AUTOMATIC NOTIFICATION TRIGGERS (SECURITY DEFINER)
-- =========================================================================
CREATE OR REPLACE FUNCTION public.notify_on_follow()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_name TEXT;
BEGIN
  IF NEW.follower_id = NEW.following_id THEN
    RETURN NEW;
  END IF;
  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.follower_id;
  INSERT INTO public.notifications (recipient_id, actor_id, kind, title, body, entity_id, entity_type)
  VALUES (
    NEW.following_id,
    NEW.follower_id,
    'follow',
    COALESCE(v_actor_name, 'A creator') || ' started following you',
    'View their creative profile and recent works.',
    NEW.follower_id,
    'profile'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_follow ON public.follows;
CREATE TRIGGER trg_notify_follow
  AFTER INSERT ON public.follows
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_follow();

CREATE OR REPLACE FUNCTION public.notify_on_artwork_like()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_artist_id UUID;
  v_art_title TEXT;
  v_actor_name TEXT;
BEGIN
  SELECT artist_id, title INTO v_artist_id, v_art_title FROM public.artworks WHERE id = NEW.artwork_id;
  IF v_artist_id IS NULL OR v_artist_id = NEW.profile_id THEN
    RETURN NEW;
  END IF;
  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.profile_id;
  INSERT INTO public.notifications (recipient_id, actor_id, kind, title, body, entity_id, entity_type)
  VALUES (
    v_artist_id,
    NEW.profile_id,
    'like',
    COALESCE(v_actor_name, 'Someone') || ' appreciated your work',
    COALESCE(v_art_title, ''),
    NEW.artwork_id,
    'artwork'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_artwork_like ON public.artwork_likes;
CREATE TRIGGER trg_notify_artwork_like
  AFTER INSERT ON public.artwork_likes
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_artwork_like();

CREATE OR REPLACE FUNCTION public.notify_on_artwork_comment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_artist_id UUID;
  v_art_title TEXT;
  v_actor_name TEXT;
BEGIN
  SELECT artist_id, title INTO v_artist_id, v_art_title FROM public.artworks WHERE id = NEW.artwork_id;
  IF v_artist_id IS NULL OR v_artist_id = NEW.author_id THEN
    RETURN NEW;
  END IF;
  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.author_id;
  INSERT INTO public.notifications (recipient_id, actor_id, kind, title, body, entity_id, entity_type)
  VALUES (
    v_artist_id,
    NEW.author_id,
    'comment',
    COALESCE(v_actor_name, 'Someone') || CASE WHEN NEW.is_critique THEN ' left a critique on ' ELSE ' commented on ' END || COALESCE(v_art_title, 'your work'),
    left(NEW.body, 140),
    NEW.artwork_id,
    'artwork'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_artwork_comment ON public.comments;
CREATE TRIGGER trg_notify_artwork_comment
  AFTER INSERT ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_artwork_comment();

CREATE OR REPLACE FUNCTION public.notify_on_community_comment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_post_author UUID;
  v_parent_author UUID;
  v_post_title TEXT;
  v_actor_name TEXT;
BEGIN
  SELECT author_id, title INTO v_post_author, v_post_title FROM public.community_posts WHERE id = NEW.post_id;
  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.author_id;

  IF NEW.parent_comment_id IS NOT NULL THEN
    SELECT author_id INTO v_parent_author FROM public.community_comments WHERE id = NEW.parent_comment_id;
    IF v_parent_author IS NOT NULL AND v_parent_author <> NEW.author_id THEN
      INSERT INTO public.notifications (recipient_id, actor_id, kind, title, body, entity_id, entity_type)
      VALUES (
        v_parent_author,
        NEW.author_id,
        'reply',
        COALESCE(v_actor_name, 'Someone') || ' replied to your comment',
        left(NEW.body, 140),
        NEW.post_id,
        'community_post'
      );
    END IF;
  END IF;

  IF v_post_author IS NOT NULL AND v_post_author <> NEW.author_id AND v_post_author IS DISTINCT FROM v_parent_author THEN
    INSERT INTO public.notifications (recipient_id, actor_id, kind, title, body, entity_id, entity_type)
    VALUES (
      v_post_author,
      NEW.author_id,
      'reply',
      COALESCE(v_actor_name, 'Someone') || ' replied in "' || left(COALESCE(v_post_title, 'The Creative Exchange'), 60) || '"',
      left(NEW.body, 140),
      NEW.post_id,
      'community_post'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_community_comment ON public.community_comments;
CREATE TRIGGER trg_notify_community_comment
  AFTER INSERT ON public.community_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_community_comment();

CREATE OR REPLACE FUNCTION public.notify_on_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part_a UUID;
  v_part_b UUID;
  v_recipient UUID;
  v_actor_name TEXT;
BEGIN
  SELECT participant_a, participant_b INTO v_part_a, v_part_b
  FROM public.conversations WHERE id = NEW.conversation_id;

  IF v_part_a IS NULL THEN
    RETURN NEW;
  END IF;

  v_recipient := CASE WHEN NEW.sender_id = v_part_a THEN v_part_b ELSE v_part_a END;
  IF v_recipient IS NULL OR v_recipient = NEW.sender_id THEN
    RETURN NEW;
  END IF;

  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.sender_id;
  INSERT INTO public.notifications (recipient_id, actor_id, kind, title, body, entity_id, entity_type)
  VALUES (
    v_recipient,
    NEW.sender_id,
    'message',
    'New message from ' || COALESCE(v_actor_name, 'a creator'),
    left(NEW.body, 140),
    NEW.conversation_id,
    'conversation'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_message ON public.messages;
CREATE TRIGGER trg_notify_message
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_message();

-- =========================================================================
-- 4. ENABLE SUPABASE REALTIME FOR SHARED LIVE TABLES
-- =========================================================================
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.community_posts;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.community_comments;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;
