# ARTÉLIA Mobile (Flutter)

Official iOS and Android client for **ARTÉLIA** — connected directly to the same Supabase PostgreSQL database, Authentication, Storage (`artelia-media`), and Realtime channels used by the ARTÉLIA web application.

## Architecture

- `/lib/config` — Environment configuration (`development` / `production`) via `--dart-define` / `--dart-define-from-file`.
- `/lib/core` — Constants, read-time estimation, URL/input validation helpers.
- `/lib/theme` — ARTÉLIA editorial light (`#F7EFE6`, `#FFFFFF`, `#F04432`, `#211816`) and dark (`#171412`, `#24201D`, `#FF624C`, `#F7EFE6`) themes using `Space Grotesk` and `Instrument Serif`.
- `/lib/models` — Strongly typed Dart models mapped 1:1 to Supabase tables (`profiles`, `profiles_with_relations`, `artworks`, `artwork_media`, `categories`, `artwork_categories`, `tags`, `artwork_tags`, `collections`, `collection_items`, `community_posts`, `community_comments`, `collaboration_requests`, `conversations`, `messages`, `notifications`, `user_feed_preferences`, `achievements`).
- `/lib/services` — Supabase client initialization (`SecureSessionStorage` with `flutter_secure_storage`), Auth, Profiles, Artworks & Storage uploads, Creative Exchange Community, Messaging + Realtime, Notifications + Realtime.
- `/lib/providers` — Riverpod `StateNotifier` and `StreamProvider` state management.
- `/lib/navigation` — `GoRouter` with 5-tab persistent shell (`Discover`, `Explore`, `Create`, `Messages`, `Profile`) plus Community, Notifications, Detail, Chat, and Edit screens.
- `/lib/widgets` & `/lib/screens` — Responsive editorial mobile views with infinite scrolling, cached network images, skeletons, and error/empty states.

## Prerequisites

1. Flutter SDK `>= 3.4.0` (`flutter doctor`)
2. Supabase project with migrations `001` through `005` applied from `../supabase/migrations/` (including `005_mobile_storage_notifications.sql` for the `artelia-media` storage bucket and `notifications` table).
3. Your Supabase Project URL and **anon/publishable** key (never the service-role key).

## Running Locally

```bash
cd mobile
flutter pub get
flutter run \
  --dart-define=APP_ENV=development \
  --dart-define=SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
  --dart-define=SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Or create `mobile/env.json` (git-ignored) and pass `--dart-define-from-file=env.json`.

## Running Tests & Static Analysis

```bash
cd mobile
flutter analyze
flutter test
```

## Building Android APK

```bash
cd mobile
flutter build apk --release \
  --dart-define=APP_ENV=production \
  --dart-define=SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
  --dart-define=SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Output APK will be generated at `build/app/outputs/flutter-apk/app-release.apk`.
