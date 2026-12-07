import 'package:artelia_mobile/config/app_config.dart';
import 'package:artelia_mobile/core/constants.dart';
import 'package:artelia_mobile/core/read_time.dart';
import 'package:artelia_mobile/core/result.dart';
import 'package:artelia_mobile/models/artwork.dart';
import 'package:artelia_mobile/models/community.dart';
import 'package:artelia_mobile/models/notification_item.dart';
import 'package:artelia_mobile/models/profile.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('AppConfig & Security Helpers', () {
    test('rejects insecure or malformed URLs in sanitizeHttpUrl', () {
      expect(sanitizeHttpUrl('javascript:alert(1)'), isEmpty);
      expect(sanitizeHttpUrl('ftp://example.com/file'), isEmpty);
      expect(sanitizeHttpUrl('not a url'), isEmpty);
      expect(
        sanitizeHttpUrl('https://artelia.example/studio'),
        equals('https://artelia.example/studio'),
      );
    });

    test('validates HTTPS requirement in production AppConfig', () {
      const devHttp = AppConfig(
        environment: 'development',
        supabaseUrl: 'http://localhost:54321',
        supabaseAnonKey: 'anon-key',
        storageBucket: 'artelia-media',
      );
      const prodHttp = AppConfig(
        environment: 'production',
        supabaseUrl: 'http://insecure.supabase.co',
        supabaseAnonKey: 'anon-key',
        storageBucket: 'artelia-media',
      );
      const prodHttps = AppConfig(
        environment: 'production',
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKey: 'anon-key',
        storageBucket: 'artelia-media',
      );

      expect(devHttp.isSupabaseConfigured, isTrue);
      expect(prodHttp.isSupabaseConfigured, isFalse);
      expect(prodHttps.isSupabaseConfigured, isTrue);
    });

    test('slugify normalizes custom discipline and tag names', () {
      expect(
        ArteliaConstants.slugify('  Editorial Fashion & Styling! '),
        equals('editorial-fashion-styling'),
      );
    });
  });

  group('Domain Models', () {
    test('Profile parses normalized relational joins and achievements', () {
      final profile = Profile.fromJson({
        'id': 'u1',
        'username': 'elena_vance',
        'display_name': 'Elena Vance',
        'availability_status': 'open_to_commissions',
        'is_emerging': true,
        'profile_disciplines': [
          {
            'sort_order': 0,
            'discipline': {'id': 'd1', 'slug': 'painting', 'name': 'Painting'},
          },
        ],
        'profile_skills': [
          {
            'sort_order': 0,
            'skill': {'id': 's1', 'slug': 'color-theory', 'name': 'Color Theory'},
          },
        ],
        'achievements': [
          {
            'id': 'a1',
            'title': 'Venice Showcase',
            'achievement_type': 'exhibition',
            'institution': 'Fondazione Atelier',
            'year': 2025,
          },
        ],
      });

      expect(profile.displayDisciplines, equals(['Painting']));
      expect(profile.displaySkills, equals(['Color Theory']));
      expect(profile.achievements.length, equals(1));
      expect(profile.achievements.first.title, equals('Venice Showcase'));
      expect(profile.isEmerging, isTrue);
    });

    test('Artwork parses categories, likes, saved state, and calculates read time', () {
      final artwork = Artwork.fromJson(
        {
          'id': 'art-1',
          'artist_id': 'u1',
          'title': 'Vermilion Study IV',
          'description': List.filled(190, 'texture').join(' '),
          'discipline': {'id': 'd1', 'slug': 'painting', 'name': 'Painting'},
          'artwork_categories': [
            {
              'sort_order': 0,
              'category': {'id': 'c1', 'slug': 'painting', 'name': 'Painting'},
            },
            {
              'sort_order': 1,
              'category': {'id': 'c2', 'slug': 'fashion', 'name': 'Fashion'},
            },
          ],
          'artwork_likes': [
            {'profile_id': 'u2'},
            {'profile_id': 'u3'},
          ],
          'comments': [
            {'count': 4},
          ],
          'created_at': '2026-01-12T10:00:00Z',
        },
        likedArtworkIds: const {'art-1'},
        savedArtworkIds: const {'art-1'},
      );

      expect(artwork.categoryDisplayLabel, equals('Painting · Fashion'));
      expect(artwork.likeCount, equals(2));
      expect(artwork.commentCount, equals(4));
      expect(artwork.viewerLiked, isTrue);
      expect(artwork.viewerSaved, isTrue);
      expect(getArtworkReadTime(artwork).minutes, greaterThanOrEqualTo(2));
    });

    test('CommunityPost, CollaborationRequest, and AppNotification parse safely', () {
      final post = CommunityPost.fromJson(
        {
          'id': 'p1',
          'author_id': 'u1',
          'post_type': 'question',
          'title': 'Archiving oil glazes',
          'body': 'How do you seal layered glazes before scanning?',
          'reaction_count': 7,
          'comment_count': 3,
          'created_at': '2026-02-01T12:00:00Z',
        },
        reactedPostIds: const {'p1'},
      );

      final collab = CollaborationRequest.fromJson({
        'id': 'col1',
        'author_id': 'u1',
        'title': 'Lookbook Direction',
        'description': 'Seeking stylist and film photographer.',
        'required_disciplines': ['fashion', 'photography'],
        'required_skills': ['Art Direction'],
        'is_remote': false,
        'location': 'Milan',
        'created_at': '2026-02-02T12:00:00Z',
      });

      final notif = AppNotification.fromJson({
        'id': 'n1',
        'recipient_id': 'u1',
        'kind': 'like',
        'title': 'New appreciation',
        'entity_type': 'artwork',
        'entity_id': 'art-1',
        'is_read': false,
        'created_at': '2026-02-03T12:00:00Z',
      });

      expect(post.viewerReacted, isTrue);
      expect(getCommunityPostReadTime(post).label, equals('1 min read'));
      expect(collab.requiredDisciplines, contains('fashion'));
      expect(collab.isRemote, isFalse);
      expect(notif.entityType, equals('artwork'));
      expect(notif.isRead, isFalse);
    });
  });
}
