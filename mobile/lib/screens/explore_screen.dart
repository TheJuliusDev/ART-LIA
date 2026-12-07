import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/result.dart';
import '../models/community.dart';
import '../providers/auth_provider.dart';
import '../providers/explore_provider.dart';
import '../providers/feed_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/artwork_card.dart';
import '../widgets/state_views.dart';

class ExploreScreen extends ConsumerStatefulWidget {
  const ExploreScreen({super.key});

  @override
  ConsumerState<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends ConsumerState<ExploreScreen> {
  final TextEditingController _searchCtrl = TextEditingController();

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final explore = ref.watch(exploreProvider);
    final catalogsAsync = ref.watch(catalogsProvider);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Explore',
          style: ArteliaTheme.editorialHeading(context, fontSize: 28),
        ),
      ),
      body: !SupabaseService.isConfigured
          ? const SupabaseSetupNotice()
          : RefreshIndicator(
              onRefresh: () => ref.read(exploreProvider.notifier).load(),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  TextField(
                    controller: _searchCtrl,
                    textInputAction: TextInputAction.search,
                    onSubmitted: (val) =>
                        ref.read(exploreProvider.notifier).load(val),
                    onChanged: (val) {
                      if (val.isEmpty) {
                        ref.read(exploreProvider.notifier).load('');
                      }
                    },
                    decoration: InputDecoration(
                      prefixIcon: const Icon(Icons.search_rounded),
                      hintText:
                          'Search creators, works, categories, or #tags...',
                      suffixIcon: _searchCtrl.text.isNotEmpty
                          ? IconButton(
                              icon: const Icon(Icons.clear_rounded),
                              onPressed: () {
                                _searchCtrl.clear();
                                ref.read(exploreProvider.notifier).load('');
                              },
                            )
                          : null,
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (explore.isLoading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 32),
                      child: Center(
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    )
                  else if (explore.errorMessage != null)
                    ArteliaErrorState(
                      message: explore.errorMessage!,
                      onRetry: () => ref.read(exploreProvider.notifier).load(),
                    )
                  else ...[
                    // Disciplines & Categories
                    Text(
                      'Creative Disciplines',
                      style:
                          ArteliaTheme.editorialHeading(context, fontSize: 24),
                    ),
                    const SizedBox(height: 10),
                    catalogsAsync.when(
                      data: (cat) {
                        final list = cat?.disciplines ?? const [];
                        return Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: list
                              .map(
                                (d) => ActionChip(
                                  label: Text(d.name),
                                  onPressed: () {
                                    ref
                                        .read(discoverFeedProvider.notifier)
                                        .setDiscipline(d.slug);
                                    context.go('/discover');
                                  },
                                ),
                              )
                              .toList(),
                        );
                      },
                      loading: () => const SizedBox.shrink(),
                      error: (_, __) => const SizedBox.shrink(),
                    ),
                    const SizedBox(height: 24),
                    // Creators
                    Text(
                      explore.query.isEmpty
                          ? 'Creators & Studios'
                          : 'Matching Creators (${explore.creators.length})',
                      style:
                          ArteliaTheme.editorialHeading(context, fontSize: 24),
                    ),
                    const SizedBox(height: 10),
                    if (explore.creators.isEmpty)
                      Text(
                        'No creators matched your search.',
                        style: TextStyle(color: scheme.onSurfaceVariant),
                      )
                    else
                      SizedBox(
                        height: 164,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: explore.creators.length,
                          separatorBuilder: (_, __) => const SizedBox(width: 12),
                          itemBuilder: (_, index) {
                            final person = explore.creators[index];
                            final avatar = sanitizeHttpUrl(person.avatarUrl);
                            return SizedBox(
                              width: 210,
                              child: Card(
                                margin: EdgeInsets.zero,
                                elevation: 0,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(14),
                                  side: BorderSide(color: scheme.outline),
                                ),
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(14),
                                  onTap: () =>
                                      context.push('/creator/${person.id}'),
                                  child: Padding(
                                    padding: const EdgeInsets.all(14),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            CircleAvatar(
                                              radius: 20,
                                              backgroundColor: scheme.onSurface,
                                              backgroundImage: avatar.isNotEmpty
                                                  ? CachedNetworkImageProvider(
                                                      avatar,
                                                    )
                                                  : null,
                                              child: avatar.isEmpty
                                                  ? Text(
                                                      person.displayName
                                                          .substring(0, 2)
                                                          .toUpperCase(),
                                                      style: TextStyle(
                                                        fontSize: 12,
                                                        fontWeight:
                                                            FontWeight.w700,
                                                        color: scheme.surface,
                                                      ),
                                                    )
                                                  : null,
                                            ),
                                            const SizedBox(width: 10),
                                            Expanded(
                                              child: Column(
                                                crossAxisAlignment:
                                                    CrossAxisAlignment.start,
                                                children: [
                                                  Text(
                                                    person.displayName,
                                                    maxLines: 1,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                    style: const TextStyle(
                                                      fontSize: 13,
                                                      fontWeight:
                                                          FontWeight.w600,
                                                    ),
                                                  ),
                                                  Text(
                                                    '@${person.username}',
                                                    maxLines: 1,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                    style: TextStyle(
                                                      fontSize: 11,
                                                      color: scheme
                                                          .onSurfaceVariant,
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            ),
                                          ],
                                        ),
                                        const SizedBox(height: 10),
                                        Text(
                                          person.displayDisciplines.isNotEmpty
                                              ? person.displayDisciplines
                                                  .take(2)
                                                  .join(' · ')
                                              : person.bio.isNotEmpty
                                                  ? person.bio
                                                  : 'Creative practitioner',
                                          maxLines: 2,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 12,
                                            color: scheme.onSurfaceVariant,
                                          ),
                                        ),
                                        const Spacer(),
                                        Text(
                                          '${person.followerCount} followers',
                                          style: TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w600,
                                            color: scheme.primary,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      ),
                    const SizedBox(height: 24),
                    Text(
                      explore.query.isEmpty
                          ? 'Trending Works'
                          : 'Matching Works (${explore.artworks.length})',
                      style:
                          ArteliaTheme.editorialHeading(context, fontSize: 24),
                    ),
                    const SizedBox(height: 10),
                    ...((explore.query.isEmpty
                            ? explore.trendingArtworks
                            : explore.artworks)
                        .map(
                      (art) => Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: ArtworkCard(
                          artwork: art,
                          layout: DiscoverLayout.list,
                          onTap: () => context.push('/artwork/${art.id}'),
                          onTapCreator: () =>
                              context.push('/creator/${art.artistId}'),
                          onToggleLike: () {
                            if (!ref
                                .read(authControllerProvider)
                                .isAuthenticated) {
                              context.push('/auth');
                              return;
                            }
                            ref
                                .read(discoverFeedProvider.notifier)
                                .toggleLike(art.id);
                          },
                          onToggleBookmark: () {
                            if (!ref
                                .read(authControllerProvider)
                                .isAuthenticated) {
                              context.push('/auth');
                              return;
                            }
                            ref
                                .read(discoverFeedProvider.notifier)
                                .toggleBookmark(art.id);
                          },
                        ),
                      ),
                    )),
                  ],
                ],
              ),
            ),
    );
  }
}
