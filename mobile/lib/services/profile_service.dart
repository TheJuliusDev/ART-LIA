import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/constants.dart';
import '../models/catalog_option.dart';
import '../models/profile.dart';
import 'supabase_service.dart';

class ArteliaCatalogBundle {
  const ArteliaCatalogBundle({
    required this.disciplines,
    required this.categories,
    required this.skills,
    required this.materials,
    required this.tools,
    required this.tags,
  });

  final List<Discipline> disciplines;
  final List<CatalogOption> categories;
  final List<CatalogOption> skills;
  final List<CatalogOption> materials;
  final List<CatalogOption> tools;
  final List<CatalogOption> tags;
}

class ProfileService {
  SupabaseClient get _client => SupabaseService.client;

  static const String _relationalJoinSelect = '''
    *,
    profile_disciplines(sort_order, discipline:disciplines(*)),
    profile_skills(sort_order, skill:skills(*)),
    profile_materials(sort_order, material:materials(*)),
    profile_tools(sort_order, tool:tools(*)),
    achievements(*)
  ''';

  Future<ArteliaCatalogBundle> fetchCatalogs() async {
    final results = await Future.wait([
      _client.from('disciplines').select('*').order('sort_order', ascending: true),
      _client.from('categories').select('*').order('sort_order', ascending: true),
      _client.from('skills').select('*').order('name', ascending: true),
      _client.from('materials').select('*').order('name', ascending: true),
      _client.from('tools').select('*').order('name', ascending: true),
      _client.from('tags').select('*').order('name', ascending: true),
    ]);

    return ArteliaCatalogBundle(
      disciplines: (results[0] as List)
          .whereType<Map<String, dynamic>>()
          .map(Discipline.fromJson)
          .toList(),
      categories: (results[1] as List)
          .whereType<Map<String, dynamic>>()
          .map(CatalogOption.fromJson)
          .toList(),
      skills: (results[2] as List)
          .whereType<Map<String, dynamic>>()
          .map(CatalogOption.fromJson)
          .toList(),
      materials: (results[3] as List)
          .whereType<Map<String, dynamic>>()
          .map(CatalogOption.fromJson)
          .toList(),
      tools: (results[4] as List)
          .whereType<Map<String, dynamic>>()
          .map(CatalogOption.fromJson)
          .toList(),
      tags: (results[5] as List)
          .whereType<Map<String, dynamic>>()
          .map(CatalogOption.fromJson)
          .toList(),
    );
  }

  Future<List<Profile>> fetchProfiles({
    String searchQuery = '',
    int offset = 0,
    int limit = 24,
  }) async {
    List<dynamic> rows;
    try {
      var query = _client.from('profiles_with_relations').select('*');
      if (searchQuery.trim().isNotEmpty) {
        final q = searchQuery.trim();
        query = query.or(
          'display_name.ilike.%$q%,username.ilike.%$q%,location.ilike.%$q%,bio.ilike.%$q%',
        );
      }
      rows = await query
          .order('created_at', ascending: false)
          .range(offset, offset + limit - 1);
    } catch (_) {
      var fallback = _client.from('profiles').select(_relationalJoinSelect);
      if (searchQuery.trim().isNotEmpty) {
        final q = searchQuery.trim();
        fallback = fallback.or(
          'display_name.ilike.%$q%,username.ilike.%$q%,location.ilike.%$q%,bio.ilike.%$q%',
        );
      }
      rows = await fallback
          .order('created_at', ascending: false)
          .range(offset, offset + limit - 1);
    }

    final profiles = rows
        .whereType<Map<String, dynamic>>()
        .map(Profile.fromJson)
        .toList();

    return _enrichFollowCounts(profiles);
  }

  Future<Profile?> fetchProfileById(String profileId) async {
    Map<String, dynamic>? row;
    try {
      row = await _client
          .from('profiles_with_relations')
          .select('*')
          .eq('id', profileId)
          .maybeSingle();
    } catch (_) {
      row = await _client
          .from('profiles')
          .select(_relationalJoinSelect)
          .eq('id', profileId)
          .maybeSingle();
    }
    if (row == null) return null;
    final enriched = await _enrichFollowCounts([Profile.fromJson(row)]);
    return enriched.first;
  }

  Future<List<Profile>> _enrichFollowCounts(List<Profile> profiles) async {
    if (profiles.isEmpty) return profiles;
    final ids = profiles.map((p) => p.id).toList();
    try {
      final followRows = await _client
          .from('follows')
          .select('follower_id, following_id')
          .or('follower_id.in.(${ids.join(',')}),following_id.in.(${ids.join(',')})');

      final followerCounts = <String, int>{};
      final followingCounts = <String, int>{};
      for (final row in (followRows as List).whereType<Map<String, dynamic>>()) {
        final follower = row['follower_id']?.toString() ?? '';
        final following = row['following_id']?.toString() ?? '';
        if (following.isNotEmpty) {
          followerCounts[following] = (followerCounts[following] ?? 0) + 1;
        }
        if (follower.isNotEmpty) {
          followingCounts[follower] = (followingCounts[follower] ?? 0) + 1;
        }
      }

      return profiles
          .map(
            (p) => p.copyWith(
              followerCount: followerCounts[p.id] ?? p.followerCount,
              followingCount: followingCounts[p.id] ?? p.followingCount,
            ),
          )
          .toList();
    } catch (_) {
      return profiles;
    }
  }

  Future<Profile> updateProfile({
    required String profileId,
    required String displayName,
    required String username,
    required String bio,
    required String location,
    required String websiteUrl,
    required String avatarUrl,
    required String coverUrl,
    required String availabilityStatus,
    required bool isEmerging,
    required List<SocialLink> socialLinks,
    required String creativeNotes,
    required List<String> disciplines,
    required List<String> skills,
    required List<String> materials,
    required List<String> tools,
  }) async {
    final cleanUsername = ArteliaConstants.slugify(username).replaceAll('-', '_');
    await _client.from('profiles').update({
      'display_name': displayName.trim(),
      if (cleanUsername.length >= 3) 'username': cleanUsername,
      'bio': bio.trim(),
      'location': location.trim(),
      'website_url': websiteUrl.trim(),
      'avatar_url': avatarUrl.trim(),
      'cover_url': coverUrl.trim(),
      'availability_status': availabilityStatus,
      'is_emerging': isEmerging,
      'social_links': socialLinks.map((e) => e.toJson()).toList(),
      'creative_notes': creativeNotes.trim(),
      'updated_at': DateTime.now().toUtc().toIso8601String(),
    }).eq('id', profileId);

    await _client.rpc('sync_profile_relations', params: {
      'p_profile_id': profileId,
      'p_disciplines': disciplines,
      'p_skills': skills,
      'p_materials': materials,
      'p_tools': tools,
    });

    final updated = await fetchProfileById(profileId);
    if (updated == null) {
      throw Exception('Updated profile could not be reloaded.');
    }
    return updated;
  }

  Future<Achievement> upsertAchievement(Achievement achievement) async {
    final payload = achievement.toUpsertJson();
    final res = achievement.id.isEmpty
        ? await _client.from('achievements').insert(payload).select('*').single()
        : await _client
            .from('achievements')
            .upsert(payload, onConflict: 'id')
            .select('*')
            .single();
    return Achievement.fromJson(res, fallbackProfileId: achievement.profileId);
  }

  Future<void> deleteAchievement(String profileId, String achievementId) async {
    await _client
        .from('achievements')
        .delete()
        .eq('id', achievementId)
        .eq('profile_id', profileId);
  }

  Future<Set<String>> fetchFollowingIds(String currentUserId) async {
    final rows = await _client
        .from('follows')
        .select('following_id')
        .eq('follower_id', currentUserId);
    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map((r) => r['following_id'].toString())
        .toSet();
  }

  Future<bool> toggleFollow(String currentUserId, String targetId) async {
    final existing = await _client
        .from('follows')
        .select('follower_id')
        .eq('follower_id', currentUserId)
        .eq('following_id', targetId)
        .maybeSingle();

    if (existing != null) {
      await _client
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId)
          .eq('following_id', targetId);
      return false;
    } else {
      await _client.from('follows').insert({
        'follower_id': currentUserId,
        'following_id': targetId,
      });
      return true;
    }
  }

  Future<Set<String>> fetchBlockedIds(String currentUserId) async {
    final rows = await _client
        .from('blocks')
        .select('blocked_id')
        .eq('blocker_id', currentUserId);
    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map((r) => r['blocked_id'].toString())
        .toSet();
  }

  Future<bool> toggleBlock(String currentUserId, String targetId) async {
    final existing = await _client
        .from('blocks')
        .select('blocker_id')
        .eq('blocker_id', currentUserId)
        .eq('blocked_id', targetId)
        .maybeSingle();

    if (existing != null) {
      await _client
          .from('blocks')
          .delete()
          .eq('blocker_id', currentUserId)
          .eq('blocked_id', targetId);
      return false;
    } else {
      await _client.from('blocks').insert({
        'blocker_id': currentUserId,
        'blocked_id': targetId,
      });
      return true;
    }
  }

  Future<void> submitReport({
    required String reporterId,
    required String targetType,
    required String targetId,
    required String reason,
  }) async {
    await _client.from('reports').insert({
      'reporter_id': reporterId,
      'target_type': targetType,
      'target_id': targetId,
      'reason': reason.trim(),
    });
  }
}
