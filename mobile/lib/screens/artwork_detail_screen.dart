import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../core/read_time.dart';
import '../core/result.dart';
import '../models/artwork.dart';
import '../providers/auth_provider.dart';
import '../providers/feed_provider.dart';
import '../theme/artelia_theme.dart';
import '../widgets/artwork_visual.dart';
import '../widgets/state_views.dart';

class ArtworkDetailScreen extends ConsumerStatefulWidget {
  const ArtworkDetailScreen({super.key, required this.artworkId});

  final String artworkId;

  @override
  ConsumerState<ArtworkDetailScreen> createState() =>
      _ArtworkDetailScreenState();
}

class _ArtworkDetailScreenState extends ConsumerState<ArtworkDetailScreen> {
  final TextEditingController _commentCtrl = TextEditingController();
  bool _isCritique = false;
  bool _loading = true;
  bool _postingComment = false;
  String? _error;
  Artwork? _artwork;
  List<ArtworkComment> _comments = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _commentCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final uid = ref.read(authControllerProvider).user?.id;
    final service = ref.read(artworkServiceProvider);
    try {
      final results = await Future.wait([
        service.fetchArtworkById(widget.artworkId, currentUserId: uid),
        service.fetchComments(widget.artworkId),
      ]);
      if (!mounted) return;
      setState(() {
        _artwork = results[0] as Artwork?;
        _comments = results[1] as List<ArtworkComment>;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _error = err.toString();
        _loading = false;
      });
    }
  }

  Future<void> _toggleLike() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) {
      context.push('/auth');
      return;
    }
    final art = _artwork;
    if (art == null) return;
    await ref.read(discoverFeedProvider.notifier).toggleLike(art.id);
    await _load();
  }

  Future<void> _toggleBookmark() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) {
      context.push('/auth');
      return;
    }
    final art = _artwork;
    if (art == null) return;
    final saved =
        await ref.read(discoverFeedProvider.notifier).toggleBookmark(art.id);
    if (!mounted) return;
    setState(() => _artwork = art.copyWith(viewerSaved: saved));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(saved ? 'Saved to your collection.' : 'Removed from Saved Works.'),
      ),
    );
  }

  Future<void> _openMessageCreator() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) {
      context.push('/auth');
      return;
    }
    final art = _artwork;
    if (art == null) return;
    final conv = await ref.read(messagingServiceProvider).openOrCreateConversation(
          currentUserId: user.id,
          recipientId: art.artistId,
        );
    if (mounted) {
      context.push('/chat/${conv.id}');
    }
  }

  Future<void> _postComment() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) {
      context.push('/auth');
      return;
    }
    final text = _commentCtrl.text.trim();
    if (text.isEmpty) return;

    setState(() => _postingComment = true);
    try {
      final added = await ref.read(artworkServiceProvider).addComment(
            artworkId: widget.artworkId,
            authorId: user.id,
            body: text,
            isCritique: _isCritique,
          );
      if (!mounted) return;
      setState(() {
        _comments = [added, ..._comments];
        _commentCtrl.clear();
        _isCritique = false;
      });
    } finally {
      if (mounted) setState(() => _postingComment = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final authState = ref.watch(authControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Work Detail'),
        actions: [
          if (_artwork != null && authState.user?.id == _artwork!.artistId)
            IconButton(
              tooltip: 'Delete work',
              icon: const Icon(Icons.delete_outline_rounded),
              onPressed: () async {
                final confirmed = await showDialog<bool>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('Delete work?'),
                    content: const Text(
                      'This permanently removes the work from ARTÉLIA.',
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(ctx, false),
                        child: const Text('Cancel'),
                      ),
                      TextButton(
                        onPressed: () => Navigator.pop(ctx, true),
                        child: Text(
                          'Delete',
                          style: TextStyle(color: scheme.primary),
                        ),
                      ),
                    ],
                  ),
                );
                if (confirmed == true && mounted) {
                  await ref
                      .read(artworkServiceProvider)
                      .deleteArtwork(_artwork!.id, authState.user!.id);
                  ref
                      .read(discoverFeedProvider.notifier)
                      .removeArtwork(_artwork!.id);
                  if (mounted) context.pop();
                }
              },
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(strokeWidth: 2))
          : _error != null
              ? ArteliaErrorState(message: _error!, onRetry: _load)
              : _artwork == null
                  ? const ArteliaEmptyState(
                      icon: Icons.image_not_supported_outlined,
                      title: 'Work unavailable',
                      subtitle: 'This piece may be private or removed.',
                    )
                  : _buildContent(_artwork!, authState, scheme),
    );
  }

  Widget _buildContent(
    Artwork artwork,
    AuthControllerState authState,
    ColorScheme scheme,
  ) {
    final readTime = getArtworkReadTime(artwork);
    final isOwner = authState.user?.id == artwork.artistId;
    final isFollowing = authState.followingIds.contains(artwork.artistId);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 36),
      children: [
        ArtworkVisual(
          artwork: artwork,
          borderRadius: BorderRadius.circular(16),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              '${artwork.categoryDisplayLabel} · ${artwork.yearCreated}',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color: scheme.onSurfaceVariant,
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: scheme.surface,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: scheme.outline),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.schedule_rounded, size: 12, color: scheme.primary),
                  const SizedBox(width: 4),
                  Text(
                    readTime.label,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Text(
          artwork.title,
          style: ArteliaTheme.editorialHeading(context, fontSize: 34),
        ),
        if (artwork.artist != null) ...[
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: InkWell(
                  onTap: () => context.push('/creator/${artwork.artist!.id}'),
                  borderRadius: BorderRadius.circular(12),
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 20,
                        backgroundColor: scheme.onSurface,
                        backgroundImage:
                            sanitizeHttpUrl(artwork.artist!.avatarUrl).isNotEmpty
                                ? CachedNetworkImageProvider(
                                    sanitizeHttpUrl(artwork.artist!.avatarUrl),
                                  )
                                : null,
                        child: sanitizeHttpUrl(artwork.artist!.avatarUrl).isEmpty
                            ? Text(
                                artwork.artist!.displayName
                                    .substring(0, 2)
                                    .toUpperCase(),
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: scheme.surface,
                                ),
                              )
                            : null,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              artwork.artist!.displayName,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            Text(
                              '@${artwork.artist!.username}',
                              style: TextStyle(
                                fontSize: 12,
                                color: scheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (!isOwner)
                OutlinedButton(
                  onPressed: () async {
                    if (!authState.isAuthenticated) {
                      context.push('/auth');
                      return;
                    }
                    await ref
                        .read(authControllerProvider.notifier)
                        .toggleFollow(artwork.artistId);
                  },
                  child: Text(isFollowing ? 'Following' : 'Follow'),
                ),
            ],
          ),
        ],
        const SizedBox(height: 14),
        // Action Bar
        Container(
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(
            border: Border.symmetric(
              horizontal: BorderSide(color: scheme.outline),
            ),
          ),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                onPressed: _toggleLike,
                style: OutlinedButton.styleFrom(
                  backgroundColor:
                      artwork.viewerLiked ? scheme.primary : scheme.surface,
                  foregroundColor:
                      artwork.viewerLiked ? scheme.onPrimary : scheme.onSurface,
                  side: BorderSide(
                    color:
                        artwork.viewerLiked ? scheme.primary : scheme.outline,
                  ),
                ),
                icon: Icon(
                  artwork.viewerLiked
                      ? Icons.favorite_rounded
                      : Icons.favorite_border_rounded,
                  size: 16,
                ),
                label: Text('${artwork.likeCount}'),
              ),
              OutlinedButton.icon(
                onPressed: _toggleBookmark,
                icon: Icon(
                  artwork.viewerSaved
                      ? Icons.bookmark_rounded
                      : Icons.bookmark_border_rounded,
                  size: 16,
                  color: artwork.viewerSaved ? scheme.primary : null,
                ),
                label: Text(artwork.viewerSaved ? 'Saved' : 'Save'),
              ),
              if (!isOwner)
                OutlinedButton.icon(
                  onPressed: _openMessageCreator,
                  icon: const Icon(Icons.chat_bubble_outline_rounded, size: 16),
                  label: const Text('Message'),
                ),
            ],
          ),
        ),
        if (artwork.description.trim().isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(
            artwork.description,
            style: const TextStyle(fontSize: 14, height: 1.55),
          ),
        ],
        if (artwork.processNotes.trim().isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(
            'Process Notes',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: scheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            artwork.processNotes,
            style: TextStyle(
              fontSize: 13,
              height: 1.5,
              color: scheme.onSurfaceVariant,
            ),
          ),
        ],
        if (artwork.tags.isNotEmpty) ...[
          const SizedBox(height: 16),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: artwork.tags
                .map(
                  (t) => Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: scheme.surface,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: scheme.outline),
                    ),
                    child: Text(
                      '#$t',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                )
                .toList(),
          ),
        ],
        const SizedBox(height: 24),
        Text(
          'Notes & Critique (${_comments.length})',
          style: ArteliaTheme.editorialHeading(context, fontSize: 24),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _commentCtrl,
          maxLines: 3,
          minLines: 2,
          decoration: InputDecoration(
            hintText: authState.isAuthenticated
                ? 'Leave a note or constructive critique...'
                : 'Sign in to leave a note...',
          ),
        ),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              children: [
                Checkbox(
                  value: _isCritique,
                  activeColor: scheme.primary,
                  onChanged: (v) => setState(() => _isCritique = v ?? false),
                ),
                const Text('Mark as critique', style: TextStyle(fontSize: 12)),
              ],
            ),
            ElevatedButton(
              onPressed: _postingComment ? null : _postComment,
              child: Text(_postingComment ? 'Posting...' : 'Post'),
            ),
          ],
        ),
        const SizedBox(height: 14),
        ..._comments.map(
          (c) => Container(
            margin: const EdgeInsets.only(bottom: 10),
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
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      c.author?.displayName ?? 'Member',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    Text(
                      '${c.isCritique ? 'Critique · ' : ''}${timeago.format(c.createdAt)}',
                      style: TextStyle(
                        fontSize: 11,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  c.body,
                  style: TextStyle(
                    fontSize: 13,
                    height: 1.4,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
