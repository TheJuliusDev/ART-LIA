import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/community.dart';
import 'supabase_service.dart';

class CommunityService {
  SupabaseClient get _client => SupabaseService.client;

  Future<UserFeedPreferences> fetchFeedPreferences(String profileId) async {
    final row = await _client
        .from('user_feed_preferences')
        .select('*')
        .eq('profile_id', profileId)
        .maybeSingle();
    if (row == null) return const UserFeedPreferences();
    return UserFeedPreferences.fromJson(row);
  }

  Future<void> upsertFeedPreferences(
    String profileId,
    UserFeedPreferences prefs,
  ) async {
    await _client.from('user_feed_preferences').upsert({
      'profile_id': profileId,
      'discover_layout': prefs.discoverLayout.name,
      'community_layout': prefs.communityLayout.name,
    }, onConflict: 'profile_id');
  }

  Future<List<CommunityPost>> fetchPosts({
    String? currentUserId,
    String postType = 'all',
    String disciplineSlug = 'all',
    int offset = 0,
    int limit = 20,
  }) async {
    Set<String> reactedIds = const {};
    if (currentUserId != null) {
      final reactionRows = await _client
          .from('community_reactions')
          .select('post_id')
          .eq('profile_id', currentUserId);
      reactedIds = (reactionRows as List)
          .whereType<Map<String, dynamic>>()
          .map((r) => r['post_id'].toString())
          .toSet();
    }

    var query = _client
        .from('community_posts')
        .select('*, author:profiles(*)');

    if (postType != 'all') {
      query = query.eq('post_type', postType);
    }
    if (disciplineSlug != 'all') {
      query = query.eq('discipline_slug', disciplineSlug);
    }

    final rows = await query
        .order('created_at', ascending: false)
        .range(offset, offset + limit - 1);

    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map((r) => CommunityPost.fromJson(r, reactedPostIds: reactedIds))
        .toList();
  }

  Future<CommunityPost> createPost({
    required String authorId,
    required String postType,
    required String title,
    required String body,
    required String disciplineSlug,
    required String topic,
    String imageUrl = '',
  }) async {
    final inserted = await _client
        .from('community_posts')
        .insert({
          'author_id': authorId,
          'post_type': postType,
          'title': title.trim(),
          'body': body.trim(),
          'image_url': imageUrl.trim(),
          'discipline_slug': disciplineSlug,
          'topic': topic.trim().isEmpty ? 'Studio Practice' : topic.trim(),
        })
        .select('*, author:profiles(*)')
        .single();
    return CommunityPost.fromJson(inserted);
  }

  Future<CommunityPost> toggleQuestionResolved(
    String postId,
    bool isResolved,
  ) async {
    final updated = await _client
        .from('community_posts')
        .update({'is_resolved': isResolved})
        .eq('id', postId)
        .select('*, author:profiles(*)')
        .single();
    return CommunityPost.fromJson(updated);
  }

  Future<void> deletePost(String postId, String authorId) async {
    await _client
        .from('community_posts')
        .delete()
        .eq('id', postId)
        .eq('author_id', authorId);
  }

  Future<bool> toggleReaction(String postId, String profileId) async {
    final existing = await _client
        .from('community_reactions')
        .select('post_id')
        .eq('post_id', postId)
        .eq('profile_id', profileId)
        .maybeSingle();

    final postRow = await _client
        .from('community_posts')
        .select('reaction_count')
        .eq('id', postId)
        .single();
    final currentCount = (postRow['reaction_count'] as num?)?.toInt() ?? 0;

    if (existing != null) {
      await _client
          .from('community_reactions')
          .delete()
          .eq('post_id', postId)
          .eq('profile_id', profileId);
      await _client.from('community_posts').update({
        'reaction_count': (currentCount - 1).clamp(0, 999999),
      }).eq('id', postId);
      return false;
    } else {
      await _client.from('community_reactions').insert({
        'post_id': postId,
        'profile_id': profileId,
      });
      await _client.from('community_posts').update({
        'reaction_count': currentCount + 1,
      }).eq('id', postId);
      return true;
    }
  }

  Future<List<CommunityComment>> fetchComments(String postId) async {
    final rows = await _client
        .from('community_comments')
        .select('*, author:profiles(*)')
        .eq('post_id', postId)
        .order('created_at', ascending: true);

    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map(CommunityComment.fromJson)
        .toList();
  }

  Future<CommunityComment> addComment({
    required String postId,
    required String authorId,
    required String body,
    String? parentCommentId,
  }) async {
    final inserted = await _client
        .from('community_comments')
        .insert({
          'post_id': postId,
          'author_id': authorId,
          'parent_comment_id': parentCommentId,
          'body': body.trim(),
        })
        .select('*, author:profiles(*)')
        .single();

    final countRows = await _client
        .from('community_comments')
        .select('id')
        .eq('post_id', postId);
    await _client.from('community_posts').update({
      'comment_count': (countRows as List).length,
    }).eq('id', postId);

    return CommunityComment.fromJson(inserted);
  }

  Future<void> deleteComment(
    String commentId,
    String postId,
    String authorId,
  ) async {
    await _client
        .from('community_comments')
        .delete()
        .eq('id', commentId)
        .eq('author_id', authorId);

    final countRows = await _client
        .from('community_comments')
        .select('id')
        .eq('post_id', postId);
    await _client.from('community_posts').update({
      'comment_count': (countRows as List).length,
    }).eq('id', postId);
  }

  Future<List<CollaborationRequest>> fetchCollaborations({
    String disciplineSlug = 'all',
  }) async {
    final rows = await _client
        .from('collaboration_requests')
        .select('*, author:profiles(*)')
        .order('created_at', ascending: false);

    var collabs = (rows as List)
        .whereType<Map<String, dynamic>>()
        .map(CollaborationRequest.fromJson)
        .toList();

    if (disciplineSlug != 'all') {
      collabs = collabs
          .where(
            (c) => c.requiredDisciplines.any(
              (d) => d.toLowerCase().replaceAll(' ', '-') == disciplineSlug,
            ),
          )
          .toList();
    }
    return collabs;
  }

  Future<CollaborationRequest> createCollaboration({
    required String authorId,
    required String title,
    required String description,
    required List<String> requiredDisciplines,
    required List<String> requiredSkills,
    required String location,
    required bool isRemote,
  }) async {
    final inserted = await _client
        .from('collaboration_requests')
        .insert({
          'author_id': authorId,
          'title': title.trim(),
          'description': description.trim(),
          'required_disciplines': requiredDisciplines,
          'required_skills': requiredSkills,
          'location': location.trim().isEmpty ? 'Remote / Flexible' : location.trim(),
          'is_remote': isRemote,
          'status': 'open',
        })
        .select('*, author:profiles(*)')
        .single();
    return CollaborationRequest.fromJson(inserted);
  }

  Future<CollaborationRequest> toggleCollaborationStatus(
    String collabId,
    String nextStatus,
  ) async {
    final updated = await _client
        .from('collaboration_requests')
        .update({'status': nextStatus})
        .eq('id', collabId)
        .select('*, author:profiles(*)')
        .single();
    return CollaborationRequest.fromJson(updated);
  }

  Future<void> deleteCollaboration(String collabId, String authorId) async {
    await _client
        .from('collaboration_requests')
        .delete()
        .eq('id', collabId)
        .eq('author_id', authorId);
  }
}
