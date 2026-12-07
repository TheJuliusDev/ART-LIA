import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/result.dart';
import '../models/community.dart';
import '../services/community_service.dart';
import '../services/supabase_service.dart';
import 'auth_provider.dart';

class CommunityState {
  const CommunityState({
    this.posts = const [],
    this.collaborations = const [],
    this.postTypeFilter = 'all',
    this.disciplineFilter = 'all',
    this.layout = CommunityLayout.list,
    this.isLoading = false,
    this.errorMessage,
  });

  final List<CommunityPost> posts;
  final List<CollaborationRequest> collaborations;
  final String postTypeFilter; // all, discussion, question, experience, collaborations
  final String disciplineFilter;
  final CommunityLayout layout;
  final bool isLoading;
  final String? errorMessage;

  CommunityState copyWith({
    List<CommunityPost>? posts,
    List<CollaborationRequest>? collaborations,
    String? postTypeFilter,
    String? disciplineFilter,
    CommunityLayout? layout,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return CommunityState(
      posts: posts ?? this.posts,
      collaborations: collaborations ?? this.collaborations,
      postTypeFilter: postTypeFilter ?? this.postTypeFilter,
      disciplineFilter: disciplineFilter ?? this.disciplineFilter,
      layout: layout ?? this.layout,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class CommunityNotifier extends StateNotifier<CommunityState> {
  CommunityNotifier(this._service, this._ref)
      : super(const CommunityState()) {
    if (SupabaseService.isConfigured) {
      _syncLayout();
      load();
    }
  }

  final CommunityService _service;
  final Ref _ref;

  String? get _userId => _ref.read(authControllerProvider).user?.id;

  Future<void> _syncLayout() async {
    final uid = _userId;
    if (uid == null) return;
    try {
      final prefs = await _service.fetchFeedPreferences(uid);
      state = state.copyWith(layout: prefs.communityLayout);
    } catch (_) {}
  }

  Future<void> load() async {
    if (!SupabaseService.isConfigured) return;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final results = await Future.wait([
        _service.fetchPosts(
          currentUserId: _userId,
          postType: state.postTypeFilter == 'collaborations'
              ? 'all'
              : state.postTypeFilter,
          disciplineSlug: state.disciplineFilter,
        ),
        _service.fetchCollaborations(disciplineSlug: state.disciplineFilter),
      ]);
      state = state.copyWith(
        posts: results[0] as List<CommunityPost>,
        collaborations: results[1] as List<CollaborationRequest>,
        isLoading: false,
      );
    } catch (err) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: friendlyErrorMessage(err),
      );
    }
  }

  Future<void> setPostTypeFilter(String filter) async {
    if (state.postTypeFilter == filter) return;
    state = state.copyWith(postTypeFilter: filter);
    await load();
  }

  Future<void> setDisciplineFilter(String slug) async {
    if (state.disciplineFilter == slug) return;
    state = state.copyWith(disciplineFilter: slug);
    await load();
  }

  Future<void> setLayout(CommunityLayout layout) async {
    if (state.layout == layout) return;
    state = state.copyWith(layout: layout);
    final uid = _userId;
    if (uid != null && SupabaseService.isConfigured) {
      try {
        final current = await _service.fetchFeedPreferences(uid);
        await _service.upsertFeedPreferences(
          uid,
          current.copyWith(communityLayout: layout),
        );
      } catch (_) {}
    }
  }

  Future<void> createPost({
    required String postType,
    required String title,
    required String body,
    required String disciplineSlug,
    required String topic,
    String imageUrl = '',
  }) async {
    final uid = _userId;
    if (uid == null) throw Exception('Sign in to publish in The Creative Exchange.');
    final post = await _service.createPost(
      authorId: uid,
      postType: postType,
      title: title,
      body: body,
      disciplineSlug: disciplineSlug,
      topic: topic,
      imageUrl: imageUrl,
    );
    state = state.copyWith(posts: [post, ...state.posts]);
  }

  Future<void> toggleReaction(String postId) async {
    final uid = _userId;
    if (uid == null) throw Exception('Sign in to react to posts.');
    final reacted = await _service.toggleReaction(postId, uid);
    state = state.copyWith(
      posts: state.posts.map((p) {
        if (p.id != postId) return p;
        return p.copyWith(
          viewerReacted: reacted,
          reactionCount:
              (p.reactionCount + (reacted ? 1 : -1)).clamp(0, 999999),
        );
      }).toList(),
    );
  }

  Future<void> toggleResolved(String postId, bool nextResolved) async {
    final updated = await _service.toggleQuestionResolved(postId, nextResolved);
    state = state.copyWith(
      posts: state.posts.map((p) => p.id == postId ? updated : p).toList(),
    );
  }

  Future<void> deletePost(String postId) async {
    final uid = _userId;
    if (uid == null) return;
    await _service.deletePost(postId, uid);
    state = state.copyWith(
      posts: state.posts.where((p) => p.id != postId).toList(),
    );
  }

  Future<void> createCollaboration({
    required String title,
    required String description,
    required List<String> requiredDisciplines,
    required List<String> requiredSkills,
    required String location,
    required bool isRemote,
  }) async {
    final uid = _userId;
    if (uid == null) throw Exception('Sign in to post a collaboration request.');
    final collab = await _service.createCollaboration(
      authorId: uid,
      title: title,
      description: description,
      requiredDisciplines: requiredDisciplines,
      requiredSkills: requiredSkills,
      location: location,
      isRemote: isRemote,
    );
    state = state.copyWith(collaborations: [collab, ...state.collaborations]);
  }

  Future<void> toggleCollaborationStatus(
    String collabId,
    String nextStatus,
  ) async {
    final updated =
        await _service.toggleCollaborationStatus(collabId, nextStatus);
    state = state.copyWith(
      collaborations: state.collaborations
          .map((c) => c.id == collabId ? updated : c)
          .toList(),
    );
  }

  Future<void> deleteCollaboration(String collabId) async {
    final uid = _userId;
    if (uid == null) return;
    await _service.deleteCollaboration(collabId, uid);
    state = state.copyWith(
      collaborations:
          state.collaborations.where((c) => c.id != collabId).toList(),
    );
  }
}

final communityProvider =
    StateNotifierProvider<CommunityNotifier, CommunityState>((ref) {
  ref.watch(authControllerProvider.select((s) => s.user?.id));
  return CommunityNotifier(ref.read(communityServiceProvider), ref);
});
