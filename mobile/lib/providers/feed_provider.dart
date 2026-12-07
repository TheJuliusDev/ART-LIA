import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/constants.dart';
import '../core/result.dart';
import '../models/artwork.dart';
import '../models/community.dart';
import '../services/artwork_service.dart';
import '../services/community_service.dart';
import '../services/supabase_service.dart';
import 'auth_provider.dart';

class DiscoverFeedState {
  const DiscoverFeedState({
    this.items = const [],
    this.isLoading = false,
    this.isLoadingMore = false,
    this.hasMore = true,
    this.page = 0,
    this.disciplineSlug = 'all',
    this.sortMode = ArtworkSortMode.newest,
    this.layout = DiscoverLayout.masonry,
    this.searchQuery = '',
    this.errorMessage,
  });

  final List<Artwork> items;
  final bool isLoading;
  final bool isLoadingMore;
  final bool hasMore;
  final int page;
  final String disciplineSlug;
  final ArtworkSortMode sortMode;
  final DiscoverLayout layout;
  final String searchQuery;
  final String? errorMessage;

  DiscoverFeedState copyWith({
    List<Artwork>? items,
    bool? isLoading,
    bool? isLoadingMore,
    bool? hasMore,
    int? page,
    String? disciplineSlug,
    ArtworkSortMode? sortMode,
    DiscoverLayout? layout,
    String? searchQuery,
    String? errorMessage,
    bool clearError = false,
  }) {
    return DiscoverFeedState(
      items: items ?? this.items,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      hasMore: hasMore ?? this.hasMore,
      page: page ?? this.page,
      disciplineSlug: disciplineSlug ?? this.disciplineSlug,
      sortMode: sortMode ?? this.sortMode,
      layout: layout ?? this.layout,
      searchQuery: searchQuery ?? this.searchQuery,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class DiscoverFeedNotifier extends StateNotifier<DiscoverFeedState> {
  DiscoverFeedNotifier(
    this._artworkService,
    this._communityService,
    this._ref,
  ) : super(const DiscoverFeedState()) {
    if (SupabaseService.isConfigured) {
      _syncLayoutPreference();
      loadInitial();
    }
  }

  final ArtworkService _artworkService;
  final CommunityService _communityService;
  final Ref _ref;

  String? get _userId => _ref.read(authControllerProvider).user?.id;

  Future<void> _syncLayoutPreference() async {
    final uid = _userId;
    if (uid == null) return;
    try {
      final prefs = await _communityService.fetchFeedPreferences(uid);
      state = state.copyWith(layout: prefs.discoverLayout);
    } catch (_) {
      // Keep default layout if preference row does not exist yet
    }
  }

  Future<void> loadInitial() async {
    if (!SupabaseService.isConfigured) return;
    state = state.copyWith(isLoading: true, clearError: true, page: 0);
    try {
      final items = await _artworkService.fetchDiscoverFeed(
        page: 0,
        pageSize: ArteliaConstants.pageSize,
        disciplineSlug: state.disciplineSlug,
        sortMode: state.sortMode,
        searchQuery: state.searchQuery,
        currentUserId: _userId,
      );
      state = state.copyWith(
        items: items,
        isLoading: false,
        page: 0,
        hasMore: items.length >= ArteliaConstants.pageSize,
      );
    } catch (err) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: friendlyErrorMessage(err),
      );
    }
  }

  Future<void> loadMore() async {
    if (state.isLoading || state.isLoadingMore || !state.hasMore) return;
    state = state.copyWith(isLoadingMore: true);
    final nextPage = state.page + 1;
    try {
      final more = await _artworkService.fetchDiscoverFeed(
        page: nextPage,
        pageSize: ArteliaConstants.pageSize,
        disciplineSlug: state.disciplineSlug,
        sortMode: state.sortMode,
        searchQuery: state.searchQuery,
        currentUserId: _userId,
      );
      state = state.copyWith(
        items: [...state.items, ...more],
        isLoadingMore: false,
        page: nextPage,
        hasMore: more.length >= ArteliaConstants.pageSize,
      );
    } catch (err) {
      state = state.copyWith(
        isLoadingMore: false,
        errorMessage: friendlyErrorMessage(err),
      );
    }
  }

  Future<void> setDiscipline(String slug) async {
    if (state.disciplineSlug == slug) return;
    state = state.copyWith(disciplineSlug: slug);
    await loadInitial();
  }

  Future<void> setSortMode(ArtworkSortMode mode) async {
    if (state.sortMode == mode) return;
    state = state.copyWith(sortMode: mode);
    await loadInitial();
  }

  Future<void> setLayout(DiscoverLayout layout) async {
    if (state.layout == layout) return;
    state = state.copyWith(layout: layout);
    final uid = _userId;
    if (uid != null && SupabaseService.isConfigured) {
      try {
        final current = await _communityService.fetchFeedPreferences(uid);
        await _communityService.upsertFeedPreferences(
          uid,
          current.copyWith(discoverLayout: layout),
        );
      } catch (_) {
        // Non-fatal; layout remains active locally for this session
      }
    }
  }

  Future<void> toggleLike(String artworkId) async {
    final uid = _userId;
    if (uid == null) throw Exception('Sign in to appreciate works.');
    final idx = state.items.indexWhere((a) => a.id == artworkId);
    if (idx != -1) {
      final item = state.items[idx];
      final nextLiked = !item.viewerLiked;
      final nextCount =
          (item.likeCount + (nextLiked ? 1 : -1)).clamp(0, 999999);
      final updated = [...state.items];
      updated[idx] = item.copyWith(
        viewerLiked: nextLiked,
        likeCount: nextCount,
      );
      state = state.copyWith(items: updated);
    }
    try {
      await _artworkService.toggleLike(artworkId, uid);
    } catch (err) {
      await loadInitial();
      rethrow;
    }
  }

  Future<bool> toggleBookmark(String artworkId) async {
    final uid = _userId;
    if (uid == null) throw Exception('Sign in to save works.');
    final saved = await _artworkService.toggleQuickBookmark(uid, artworkId);
    final idx = state.items.indexWhere((a) => a.id == artworkId);
    if (idx != -1) {
      final updated = [...state.items];
      updated[idx] = updated[idx].copyWith(viewerSaved: saved);
      state = state.copyWith(items: updated);
    }
    return saved;
  }

  void prependArtwork(Artwork artwork) {
    if (artwork.visibility != 'public') return;
    state = state.copyWith(items: [artwork, ...state.items]);
  }

  void removeArtwork(String artworkId) {
    state = state.copyWith(
      items: state.items.where((a) => a.id != artworkId).toList(),
    );
  }
}

final discoverFeedProvider =
    StateNotifierProvider<DiscoverFeedNotifier, DiscoverFeedState>((ref) {
  ref.watch(authControllerProvider.select((s) => s.user?.id));
  return DiscoverFeedNotifier(
    ref.read(artworkServiceProvider),
    ref.read(communityServiceProvider),
    ref,
  );
});
