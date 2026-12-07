import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/result.dart';
import '../models/artwork.dart';
import '../models/profile.dart';
import '../services/artwork_service.dart';
import '../services/profile_service.dart';
import '../services/supabase_service.dart';
import 'auth_provider.dart';

class ExploreState {
  const ExploreState({
    this.query = '',
    this.creators = const [],
    this.artworks = const [],
    this.trendingArtworks = const [],
    this.isLoading = false,
    this.errorMessage,
  });

  final String query;
  final List<Profile> creators;
  final List<Artwork> artworks;
  final List<Artwork> trendingArtworks;
  final bool isLoading;
  final String? errorMessage;

  ExploreState copyWith({
    String? query,
    List<Profile>? creators,
    List<Artwork>? artworks,
    List<Artwork>? trendingArtworks,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ExploreState(
      query: query ?? this.query,
      creators: creators ?? this.creators,
      artworks: artworks ?? this.artworks,
      trendingArtworks: trendingArtworks ?? this.trendingArtworks,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ExploreNotifier extends StateNotifier<ExploreState> {
  ExploreNotifier(this._profileService, this._artworkService, this._ref)
      : super(const ExploreState()) {
    if (SupabaseService.isConfigured) {
      load();
    }
  }

  final ProfileService _profileService;
  final ArtworkService _artworkService;
  final Ref _ref;

  Future<void> load([String? nextQuery]) async {
    if (!SupabaseService.isConfigured) return;
    final q = nextQuery ?? state.query;
    state = state.copyWith(query: q, isLoading: true, clearError: true);
    final uid = _ref.read(authControllerProvider).user?.id;
    try {
      final results = await Future.wait([
        _profileService.fetchProfiles(searchQuery: q, limit: 30),
        _artworkService.fetchDiscoverFeed(
          page: 0,
          pageSize: 20,
          searchQuery: q,
          currentUserId: uid,
        ),
        _artworkService.fetchDiscoverFeed(
          page: 0,
          pageSize: 10,
          sortMode: ArtworkSortMode.appreciated,
          currentUserId: uid,
        ),
      ]);

      var creators = results[0] as List<Profile>;
      var works = results[1] as List<Artwork>;
      final trending = results[2] as List<Artwork>;

      if (q.trim().isNotEmpty) {
        final ql = q.trim().toLowerCase();
        creators = creators.where((p) {
          return p.displayName.toLowerCase().contains(ql) ||
              p.username.toLowerCase().contains(ql) ||
              p.location.toLowerCase().contains(ql) ||
              p.displayDisciplines.any((d) => d.toLowerCase().contains(ql)) ||
              p.displaySkills.any((s) => s.toLowerCase().contains(ql));
        }).toList();

        works = works.where((a) {
          return a.title.toLowerCase().contains(ql) ||
              a.description.toLowerCase().contains(ql) ||
              a.categoryDisplayLabel.toLowerCase().contains(ql) ||
              a.tags.any((t) => t.toLowerCase().contains(ql));
        }).toList();
      }

      state = state.copyWith(
        creators: creators,
        artworks: works,
        trendingArtworks: trending,
        isLoading: false,
      );
    } catch (err) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: friendlyErrorMessage(err),
      );
    }
  }
}

final exploreProvider =
    StateNotifierProvider<ExploreNotifier, ExploreState>((ref) {
  return ExploreNotifier(
    ref.read(profileServiceProvider),
    ref.read(artworkServiceProvider),
    ref,
  );
});
