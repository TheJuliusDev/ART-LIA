import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_staggered_grid_view/flutter_staggered_grid_view.dart';
import 'package:go_router/go_router.dart';
import '../models/community.dart';
import '../providers/auth_provider.dart';
import '../providers/feed_provider.dart';
import '../providers/notifications_provider.dart';
import '../providers/theme_provider.dart';
import '../services/artwork_service.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/artelia_brand_mark.dart';
import '../widgets/artwork_card.dart';
import '../widgets/feed_layout_switcher.dart';
import '../widgets/skeleton_loaders.dart';
import '../widgets/state_views.dart';

class DiscoverScreen extends ConsumerStatefulWidget {
  const DiscoverScreen({super.key});

  @override
  ConsumerState<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends ConsumerState<DiscoverScreen> {
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
  }

  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final pos = _scrollController.position;
    if (pos.pixels >= pos.maxScrollExtent - 320) {
      ref.read(discoverFeedProvider.notifier).loadMore();
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _handleActionWithAuth(Future<void> Function() action) async {
    final isAuth = ref.read(authControllerProvider).isAuthenticated;
    if (!isAuth) {
      context.push('/auth');
      return;
    }
    try {
      await action();
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(err.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final feed = ref.watch(discoverFeedProvider);
    final catalogsAsync = ref.watch(catalogsProvider);
    final unreadNotifs = ref.watch(unreadNotificationsCountProvider);
    final themeMode = ref.watch(themeModeProvider);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: const ArteliaBrandMark(),
        actions: [
          TextButton.icon(
            onPressed: () => context.push('/community'),
            icon: Icon(Icons.forum_outlined, size: 17, color: scheme.primary),
            label: Text(
              'Exchange',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: scheme.onSurface,
              ),
            ),
          ),
          Stack(
            children: [
              IconButton(
                tooltip: 'Notifications',
                icon: const Icon(Icons.notifications_none_rounded),
                onPressed: () => context.push('/notifications'),
              ),
              if (unreadNotifs > 0)
                Positioned(
                  right: 8,
                  top: 8,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                    decoration: BoxDecoration(
                      color: scheme.primary,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      unreadNotifs > 9 ? '9+' : '$unreadNotifs',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: scheme.onPrimary,
                      ),
                    ),
                  ),
                ),
            ],
          ),
          IconButton(
            tooltip: 'Toggle theme',
            icon: Icon(
              themeMode == ThemeMode.dark
                  ? Icons.light_mode_outlined
                  : Icons.dark_mode_outlined,
            ),
            onPressed: () => ref.read(themeModeProvider.notifier).toggle(),
          ),
        ],
      ),
      body: !SupabaseService.isConfigured
          ? const SupabaseSetupNotice()
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          'Discover',
                          style: ArteliaTheme.editorialHeading(
                            context,
                            fontSize: 32,
                          ),
                        ),
                      ),
                      PopupMenuButton<ArtworkSortMode>(
                        initialValue: feed.sortMode,
                        onSelected: (mode) => ref
                            .read(discoverFeedProvider.notifier)
                            .setSortMode(mode),
                        itemBuilder: (_) => const [
                          PopupMenuItem(
                            value: ArtworkSortMode.newest,
                            child: Text('Newest First'),
                          ),
                          PopupMenuItem(
                            value: ArtworkSortMode.appreciated,
                            child: Text('Most Appreciated'),
                          ),
                          PopupMenuItem(
                            value: ArtworkSortMode.title,
                            child: Text('Title A–Z'),
                          ),
                        ],
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 7,
                          ),
                          decoration: BoxDecoration(
                            color: scheme.surface,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: scheme.outline),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.tune_rounded, size: 15),
                              const SizedBox(width: 4),
                              Text(
                                feed.sortMode == ArtworkSortMode.appreciated
                                    ? 'Top'
                                    : feed.sortMode == ArtworkSortMode.title
                                        ? 'A–Z'
                                        : 'Newest',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FeedLayoutSwitcher<DiscoverLayout>(
                        value: feed.layout,
                        options: const [
                          FeedLayoutOption(
                            value: DiscoverLayout.masonry,
                            label: 'Masonry',
                            icon: Icons.view_quilt_outlined,
                          ),
                          FeedLayoutOption(
                            value: DiscoverLayout.grid,
                            label: 'Grid',
                            icon: Icons.grid_view_rounded,
                          ),
                          FeedLayoutOption(
                            value: DiscoverLayout.list,
                            label: 'List',
                            icon: Icons.view_agenda_outlined,
                          ),
                        ],
                        onChanged: (next) => ref
                            .read(discoverFeedProvider.notifier)
                            .setLayout(next),
                      ),
                    ],
                  ),
                ),
                // Discipline Filter Rail
                SizedBox(
                  height: 40,
                  child: catalogsAsync.when(
                    data: (catalog) {
                      final discs = catalog?.disciplines ?? const [];
                      return ListView.separated(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        scrollDirection: Axis.horizontal,
                        itemCount: discs.length + 1,
                        separatorBuilder: (_, __) => const SizedBox(width: 8),
                        itemBuilder: (_, index) {
                          final isAll = index == 0;
                          final slug = isAll ? 'all' : discs[index - 1].slug;
                          final name =
                              isAll ? 'All Fields' : discs[index - 1].name;
                          final selected = feed.disciplineSlug == slug;
                          return ChoiceChip(
                            label: Text(name),
                            selected: selected,
                            showCheckmark: false,
                            labelStyle: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: selected
                                  ? scheme.onPrimary
                                  : scheme.onSurface,
                            ),
                            onSelected: (_) => ref
                                .read(discoverFeedProvider.notifier)
                                .setDiscipline(slug),
                          );
                        },
                      );
                    },
                    loading: () => const SizedBox.shrink(),
                    error: (_, __) => const SizedBox.shrink(),
                  ),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: _buildFeedBody(feed),
                ),
              ],
            ),
    );
  }

  Widget _buildFeedBody(DiscoverFeedState feed) {
    if (feed.isLoading && feed.items.isEmpty) {
      return ArtworkFeedSkeleton(layout: feed.layout);
    }

    if (feed.errorMessage != null && feed.items.isEmpty) {
      return ArteliaErrorState(
        message: feed.errorMessage!,
        onRetry: () => ref.read(discoverFeedProvider.notifier).loadInitial(),
      );
    }

    if (feed.items.isEmpty) {
      return ArteliaEmptyState(
        icon: Icons.palette_outlined,
        title: 'No works in this view yet',
        subtitle:
            'Be the first to share a piece or switch discipline filters above.',
        actionLabel: 'Clear filter',
        onAction: () =>
            ref.read(discoverFeedProvider.notifier).setDiscipline('all'),
      );
    }

    return RefreshIndicator(
      onRefresh: () => ref.read(discoverFeedProvider.notifier).loadInitial(),
      child: CustomScrollView(
        controller: _scrollController,
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
            sliver: _buildSliverLayout(feed),
          ),
          if (feed.isLoadingMore)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 16),
                child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildSliverLayout(DiscoverFeedState feed) {
    if (feed.layout == DiscoverLayout.list) {
      return SliverList.separated(
        itemCount: feed.items.length,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (_, index) => _cardFor(feed.items[index], feed.layout),
      );
    }

    if (feed.layout == DiscoverLayout.grid) {
      return SliverGrid.builder(
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 0.9,
        ),
        itemCount: feed.items.length,
        itemBuilder: (_, index) => _cardFor(feed.items[index], feed.layout),
      );
    }

    return SliverMasonryGrid.count(
      crossAxisCount: 2,
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      childCount: feed.items.length,
      itemBuilder: (_, index) => _cardFor(feed.items[index], feed.layout),
    );
  }

  Widget _cardFor(dynamic artwork, DiscoverLayout layout) {
    return ArtworkCard(
      artwork: artwork,
      layout: layout,
      onTap: () => context.push('/artwork/${artwork.id}'),
      onTapCreator: () => context.push('/creator/${artwork.artistId}'),
      onToggleLike: () => _handleActionWithAuth(
        () => ref.read(discoverFeedProvider.notifier).toggleLike(artwork.id),
      ),
      onToggleBookmark: () => _handleActionWithAuth(() async {
        final saved = await ref
            .read(discoverFeedProvider.notifier)
            .toggleBookmark(artwork.id);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                saved ? 'Saved to your Saved Works collection.' : 'Removed from Saved Works.',
              ),
            ),
          );
        }
      }),
    );
  }
}
