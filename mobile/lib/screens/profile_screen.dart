import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/constants.dart';
import '../core/result.dart';
import '../models/artwork.dart';
import '../models/community.dart';
import '../models/profile.dart';
import '../providers/auth_provider.dart';
import '../providers/feed_provider.dart';
import '../providers/notifications_provider.dart';
import '../providers/profile_provider.dart';
import '../providers/theme_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/artwork_card.dart';
import '../widgets/state_views.dart';

final _savedWorksProvider =
    FutureProvider.family<List<Artwork>, String>((ref, userId) async {
  if (!SupabaseService.isConfigured) return const [];
  final service = ref.read(artworkServiceProvider);
  final savedIds = await service.fetchSavedArtworkIds(userId);
  if (savedIds.isEmpty) return const [];
  final fetched = await Future.wait(
    savedIds.take(24).map(
          (id) => service.fetchArtworkById(id, currentUserId: userId),
        ),
  );
  return fetched.whereType<Artwork>().toList();
});

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key, this.profileId});

  final String? profileId;

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  int _tabIndex = 0; // 0 = Works, 1 = Saved (own profile)

  Future<void> _launchExternal(String rawUrl) async {
    final safe = sanitizeHttpUrl(rawUrl);
    if (safe.isEmpty) return;
    final uri = Uri.tryParse(safe);
    if (uri != null) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final themeMode = ref.watch(themeModeProvider);
    final unreadNotifs = ref.watch(unreadNotificationsCountProvider);
    final scheme = Theme.of(context).colorScheme;

    final targetId = widget.profileId ?? authState.user?.id;
    final isOwnTab = widget.profileId == null;

    if (!SupabaseService.isConfigured) {
      return Scaffold(
        appBar: AppBar(title: const Text('Profile')),
        body: const SupabaseSetupNotice(),
      );
    }

    if (targetId == null) {
      return Scaffold(
        appBar: AppBar(
          title: Text(
            'Studio Profile',
            style: ArteliaTheme.editorialHeading(context, fontSize: 28),
          ),
          actions: [
            IconButton(
              icon: Icon(
                themeMode == ThemeMode.dark
                    ? Icons.light_mode_outlined
                    : Icons.dark_mode_outlined,
              ),
              onPressed: () => ref.read(themeModeProvider.notifier).toggle(),
            ),
          ],
        ),
        body: ArteliaEmptyState(
          icon: Icons.person_outline_rounded,
          title: 'Your creative identity',
          subtitle:
              'Sign in to manage your disciplines, skills, achievements, portfolio works, and saved collections.',
          actionLabel: 'Sign in or create account',
          onAction: () => context.push('/auth'),
        ),
      );
    }

    final bundleAsync = ref.watch(profileBundleProvider(targetId));
    final isOwner = authState.user?.id == targetId;
    final isFollowing = authState.followingIds.contains(targetId);
    final isBlocked = authState.blockedIds.contains(targetId);

    return Scaffold(
      appBar: AppBar(
        title: Text(
          isOwnTab ? 'Studio Profile' : 'Creator',
          style: ArteliaTheme.editorialHeading(context, fontSize: 26),
        ),
        actions: [
          if (isOwnTab) ...[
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
                      padding: const EdgeInsets.symmetric(
                        horizontal: 5,
                        vertical: 1,
                      ),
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
            PopupMenuButton<String>(
              onSelected: (val) async {
                if (val == 'edit') {
                  context.push('/edit-profile');
                } else if (val == 'community') {
                  context.push('/community');
                } else if (val == 'signout') {
                  await ref.read(authControllerProvider.notifier).signOut();
                }
              },
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'edit', child: Text('Edit Profile')),
                PopupMenuItem(
                  value: 'community',
                  child: Text('Creative Exchange'),
                ),
                PopupMenuItem(value: 'signout', child: Text('Sign Out')),
              ],
            ),
          ] else if (authState.isAuthenticated)
            PopupMenuButton<String>(
              onSelected: (val) async {
                if (val == 'block') {
                  final blocked = await ref
                      .read(authControllerProvider.notifier)
                      .toggleBlock(targetId);
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          blocked ? 'Creator blocked.' : 'Creator unblocked.',
                        ),
                      ),
                    );
                  }
                } else if (val == 'report') {
                  await ref.read(profileServiceProvider).submitReport(
                        reporterId: authState.user!.id,
                        targetType: 'profile',
                        targetId: targetId,
                        reason: 'Reported from mobile profile screen',
                      );
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Report submitted for review.'),
                      ),
                    );
                  }
                }
              },
              itemBuilder: (_) => [
                PopupMenuItem(
                  value: 'block',
                  child: Text(isBlocked ? 'Unblock creator' : 'Block creator'),
                ),
                const PopupMenuItem(
                  value: 'report',
                  child: Text('Report profile'),
                ),
              ],
            ),
        ],
      ),
      body: bundleAsync.when(
        loading: () => const Center(
          child: CircularProgressIndicator(strokeWidth: 2),
        ),
        error: (err, _) => ArteliaErrorState(
          message: friendlyErrorMessage(err),
          onRetry: () => ref.invalidate(profileBundleProvider(targetId)),
        ),
        data: (bundle) {
          if (bundle == null) {
            return const ArteliaEmptyState(
              icon: Icons.person_off_outlined,
              title: 'Profile unavailable',
              subtitle: 'This creator profile could not be loaded.',
            );
          }
          return _buildProfileBody(
            context,
            bundle.profile,
            bundle.artworks,
            isOwner: isOwner,
            isFollowing: isFollowing,
            scheme: scheme,
          );
        },
      ),
    );
  }

  Widget _buildProfileBody(
    BuildContext context,
    Profile profile,
    List<Artwork> artworks, {
    required bool isOwner,
    required bool isFollowing,
    required ColorScheme scheme,
  }) {
    final cover = sanitizeHttpUrl(profile.coverUrl);
    final avatar = sanitizeHttpUrl(profile.avatarUrl);
    final availability =
        ArteliaConstants.availabilityLabels[profile.availabilityStatus] ??
            profile.availabilityStatus;
    final savedAsync =
        isOwner ? ref.watch(_savedWorksProvider(profile.id)) : null;

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(profileBundleProvider(profile.id));
        if (isOwner) {
          ref.invalidate(_savedWorksProvider(profile.id));
          await ref.read(authControllerProvider.notifier).refreshProfile();
        }
      },
      child: ListView(
        padding: const EdgeInsets.only(bottom: 36),
        children: [
          // Clean cover header + overlapping avatar
          SizedBox(
            height: 156,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Container(
                  height: 120,
                  width: double.infinity,
                  color: scheme.surfaceContainerHighest,
                  child: cover.isNotEmpty
                      ? CachedNetworkImage(
                          imageUrl: cover,
                          fit: BoxFit.cover,
                          errorWidget: (_, __, ___) => const SizedBox.shrink(),
                        )
                      : null,
                ),
                Positioned(
                  left: 16,
                  bottom: 0,
                  child: Container(
                    padding: const EdgeInsets.all(3),
                    decoration: BoxDecoration(
                      color: Theme.of(context).scaffoldBackgroundColor,
                      shape: BoxShape.circle,
                    ),
                    child: CircleAvatar(
                      radius: 36,
                      backgroundColor: scheme.onSurface,
                      backgroundImage: avatar.isNotEmpty
                          ? CachedNetworkImageProvider(avatar)
                          : null,
                      child: avatar.isEmpty
                          ? Text(
                              profile.displayName
                                  .substring(
                                    0,
                                    profile.displayName.length >= 2 ? 2 : 1,
                                  )
                                  .toUpperCase(),
                              style: TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w700,
                                color: scheme.surface,
                              ),
                            )
                          : null,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  profile.displayName,
                  style: ArteliaTheme.editorialHeading(context, fontSize: 34),
                ),
                const SizedBox(height: 2),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      '@${profile.username}',
                      style: TextStyle(
                        fontSize: 13,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                    if (profile.location.isNotEmpty)
                      Text(
                        '· ${profile.location}',
                        style: TextStyle(
                          fontSize: 13,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: scheme.primary.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(7),
                      ),
                      child: Text(
                        availability,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: scheme.primary,
                        ),
                      ),
                    ),
                    if (profile.isEmerging)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: ArteliaColors.accent.withValues(alpha: 0.45),
                          borderRadius: BorderRadius.circular(7),
                        ),
                        child: const Text(
                          'Emerging Talent',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    _StatPair(
                      value: '${artworks.length}',
                      label: 'Works',
                    ),
                    const SizedBox(width: 20),
                    _StatPair(
                      value: '${profile.followerCount}',
                      label: 'Followers',
                    ),
                    const SizedBox(width: 20),
                    _StatPair(
                      value: '${profile.followingCount}',
                      label: 'Following',
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    if (isOwner) ...[
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => context.push('/edit-profile'),
                          icon: const Icon(Icons.edit_outlined, size: 16),
                          label: const Text('Edit Profile'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: () => context.go('/create'),
                          icon: const Icon(Icons.add_rounded, size: 18),
                          label: const Text('Share Work'),
                        ),
                      ),
                    ] else ...[
                      Expanded(
                        child: ElevatedButton(
                          onPressed: () async {
                            final auth = ref.read(authControllerProvider);
                            if (!auth.isAuthenticated) {
                              context.push('/auth');
                              return;
                            }
                            await ref
                                .read(authControllerProvider.notifier)
                                .toggleFollow(profile.id);
                            ref.invalidate(profileBundleProvider(profile.id));
                          },
                          child: Text(isFollowing ? 'Following' : 'Follow'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () async {
                            final user = ref.read(authControllerProvider).user;
                            if (user == null) {
                              context.push('/auth');
                              return;
                            }
                            final conv = await ref
                                .read(messagingServiceProvider)
                                .openOrCreateConversation(
                                  currentUserId: user.id,
                                  recipientId: profile.id,
                                );
                            if (context.mounted) {
                              context.push('/chat/${conv.id}');
                            }
                          },
                          icon: const Icon(
                            Icons.chat_bubble_outline_rounded,
                            size: 16,
                          ),
                          label: const Text('Message'),
                        ),
                      ),
                    ],
                  ],
                ),
                if (profile.bio.trim().isNotEmpty) ...[
                  const SizedBox(height: 16),
                  Text(
                    profile.bio,
                    style: const TextStyle(fontSize: 14, height: 1.5),
                  ),
                ],
                if (profile.creativeNotes.trim().isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(
                    profile.creativeNotes,
                    style: TextStyle(
                      fontSize: 13,
                      height: 1.45,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ],
                if (sanitizeHttpUrl(profile.websiteUrl).isNotEmpty ||
                    profile.socialLinks.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      if (sanitizeHttpUrl(profile.websiteUrl).isNotEmpty)
                        ActionChip(
                          avatar: const Icon(Icons.language_rounded, size: 15),
                          label: const Text('Website', style: TextStyle(fontSize: 12)),
                          onPressed: () => _launchExternal(profile.websiteUrl),
                        ),
                      ...profile.socialLinks
                          .where((s) => sanitizeHttpUrl(s.url).isNotEmpty)
                          .map(
                            (link) => ActionChip(
                              avatar: const Icon(Icons.north_east_rounded, size: 14),
                              label: Text(
                                link.platform,
                                style: const TextStyle(fontSize: 12),
                              ),
                              onPressed: () => _launchExternal(link.url),
                            ),
                          ),
                    ],
                  ),
                ],
                if (profile.displayDisciplines.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  _ChipSection(
                    title: 'Disciplines',
                    items: profile.displayDisciplines,
                  ),
                ],
                if (profile.displaySkills.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _ChipSection(
                    title: 'Skills',
                    items: profile.displaySkills,
                  ),
                ],
                if (profile.displayMaterials.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _ChipSection(
                    title: 'Materials',
                    items: profile.displayMaterials,
                  ),
                ],
                if (profile.displayTools.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _ChipSection(
                    title: 'Tools & Software',
                    items: profile.displayTools,
                  ),
                ],
                if (profile.achievements.isNotEmpty) ...[
                  const SizedBox(height: 18),
                  Text(
                    'Awards & Exhibitions',
                    style: ArteliaTheme.editorialHeading(context, fontSize: 22),
                  ),
                  const SizedBox(height: 8),
                  ...profile.achievements.map(
                    (ach) => Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: scheme.surface,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: scheme.outline),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  ach.title,
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                              Text(
                                ach.yearOrDate.isNotEmpty
                                    ? ach.yearOrDate
                                    : '${ach.year}',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: scheme.primary,
                                ),
                              ),
                            ],
                          ),
                          if (ach.institution.isNotEmpty) ...[
                            const SizedBox(height: 2),
                            Text(
                              '${ach.achievementType.toUpperCase()} · ${ach.institution}',
                              style: TextStyle(
                                fontSize: 11,
                                color: scheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                          if (ach.description.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              ach.description,
                              style: TextStyle(
                                fontSize: 12.5,
                                color: scheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                          if (sanitizeHttpUrl(ach.evidenceUrl).isNotEmpty) ...[
                            const SizedBox(height: 6),
                            InkWell(
                              onTap: () => _launchExternal(ach.evidenceUrl),
                              child: Text(
                                'View evidence',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: scheme.primary,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 20),
                Row(
                  children: [
                    ChoiceChip(
                      label: Text('Published Works (${artworks.length})'),
                      selected: _tabIndex == 0,
                      showCheckmark: false,
                      labelStyle: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: _tabIndex == 0
                            ? scheme.onPrimary
                            : scheme.onSurface,
                      ),
                      onSelected: (_) => setState(() => _tabIndex = 0),
                    ),
                    if (isOwner) ...[
                      const SizedBox(width: 8),
                      ChoiceChip(
                        label: const Text('Saved Works'),
                        selected: _tabIndex == 1,
                        showCheckmark: false,
                        labelStyle: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: _tabIndex == 1
                              ? scheme.onPrimary
                              : scheme.onSurface,
                        ),
                        onSelected: (_) => setState(() => _tabIndex = 1),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 12),
                if (_tabIndex == 0)
                  _worksGrid(context, artworks, isOwner: isOwner)
                else if (savedAsync != null)
                  savedAsync.when(
                    loading: () => const Padding(
                      padding: EdgeInsets.symmetric(vertical: 24),
                      child: Center(
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    ),
                    error: (_, __) => const Text('Could not load saved works.'),
                    data: (saved) => _worksGrid(
                      context,
                      saved,
                      isOwner: true,
                      emptyTitle: 'No saved works yet',
                      emptySub:
                          'Bookmark pieces from Discover or Explore to collect inspiration.',
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _worksGrid(
    BuildContext context,
    List<Artwork> items, {
    required bool isOwner,
    String emptyTitle = 'No published works yet',
    String emptySub = 'Works shared by this creator will appear here.',
  }) {
    if (items.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: ArteliaEmptyState(
          icon: Icons.collections_outlined,
          title: emptyTitle,
          subtitle: emptySub,
        ),
      );
    }

    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 12,
        crossAxisSpacing: 12,
        childAspectRatio: 0.88,
      ),
      itemCount: items.length,
      itemBuilder: (_, index) {
        final art = items[index];
        return ArtworkCard(
          artwork: art,
          layout: DiscoverLayout.grid,
          onTap: () => context.push('/artwork/${art.id}'),
          onTapCreator: () => context.push('/creator/${art.artistId}'),
          onToggleLike: () {
            if (!ref.read(authControllerProvider).isAuthenticated) {
              context.push('/auth');
              return;
            }
            ref.read(discoverFeedProvider.notifier).toggleLike(art.id);
          },
          onToggleBookmark: () {
            if (!ref.read(authControllerProvider).isAuthenticated) {
              context.push('/auth');
              return;
            }
            ref.read(discoverFeedProvider.notifier).toggleBookmark(art.id);
          },
        );
      },
    );
  }
}

class _StatPair extends StatelessWidget {
  const _StatPair({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Text(
          value,
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
        const SizedBox(width: 4),
        Text(
          label,
          style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }
}

class _ChipSection extends StatelessWidget {
  const _ChipSection({required this.title, required this.items});

  final String title;
  final List<String> items;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: TextStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w600,
            color: scheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: items
              .map(
                (label) => Chip(
                  label: Text(label, style: const TextStyle(fontSize: 11.5)),
                  visualDensity: VisualDensity.compact,
                ),
              )
              .toList(),
        ),
      ],
    );
  }
}
