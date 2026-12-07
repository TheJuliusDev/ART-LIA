import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../core/constants.dart';
import '../core/read_time.dart';
import '../core/result.dart';
import '../models/community.dart';
import '../providers/auth_provider.dart';
import '../providers/community_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/state_views.dart';

class CommunityPostDetailScreen extends ConsumerStatefulWidget {
  const CommunityPostDetailScreen({super.key, required this.postId});

  final String postId;

  @override
  ConsumerState<CommunityPostDetailScreen> createState() =>
      _CommunityPostDetailScreenState();
}

class _CommunityPostDetailScreenState
    extends ConsumerState<CommunityPostDetailScreen> {
  final _commentCtrl = TextEditingController();
  bool _loading = true;
  bool _sending = false;
  String? _error;
  CommunityPost? _post;
  List<CommunityComment> _comments = const [];
  CommunityComment? _replyingTo;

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
    try {
      final uid = ref.read(authControllerProvider).user?.id;
      final client = SupabaseService.client;

      Set<String> reactedIds = const {};
      if (uid != null) {
        final rx = await client
            .from('community_reactions')
            .select('post_id')
            .eq('profile_id', uid)
            .eq('post_id', widget.postId);
        if ((rx as List).isNotEmpty) {
          reactedIds = {widget.postId};
        }
      }

      final results = await Future.wait<Object?>([
        client
            .from('community_posts')
            .select('*, author:profiles(*)')
            .eq('id', widget.postId)
            .maybeSingle(),
        ref.read(communityServiceProvider).fetchComments(widget.postId),
      ]);

      final postRow = results[0] as Map<String, dynamic>?;
      if (!mounted) return;
      setState(() {
        _post = postRow != null
            ? CommunityPost.fromJson(postRow, reactedPostIds: reactedIds)
            : null;
        _comments = results[1] as List<CommunityComment>;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _error = friendlyErrorMessage(err);
        _loading = false;
      });
    }
  }

  Future<void> _submitComment() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) {
      context.push('/auth');
      return;
    }
    final text = _commentCtrl.text.trim();
    if (text.isEmpty) return;

    setState(() => _sending = true);
    try {
      final added = await ref.read(communityServiceProvider).addComment(
            postId: widget.postId,
            authorId: user.id,
            body: text,
            parentCommentId: _replyingTo?.id,
          );
      if (!mounted) return;
      setState(() {
        _comments = [..._comments, added];
        _commentCtrl.clear();
        _replyingTo = null;
        if (_post != null) {
          _post = _post!.copyWith(commentCount: _comments.length);
        }
      });
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final authState = ref.watch(authControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Exchange Thread'),
        actions: [
          if (_post != null && authState.isAuthenticated)
            IconButton(
              tooltip: 'Report post',
              icon: const Icon(Icons.flag_outlined),
              onPressed: () async {
                await ref.read(profileServiceProvider).submitReport(
                      reporterId: authState.user!.id,
                      targetType: 'community_post',
                      targetId: _post!.id,
                      reason: 'Reported from mobile thread view',
                    );
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Report submitted for moderation review.'),
                    ),
                  );
                }
              },
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(strokeWidth: 2))
          : _error != null
              ? ArteliaErrorState(message: _error!, onRetry: _load)
              : _post == null
                  ? const ArteliaEmptyState(
                      icon: Icons.forum_outlined,
                      title: 'Post not found',
                      subtitle: 'This discussion may have been removed.',
                    )
                  : _buildBody(_post!, authState, scheme),
    );
  }

  Widget _buildBody(
    CommunityPost post,
    AuthControllerState authState,
    ColorScheme scheme,
  ) {
    final readTime = getCommunityPostReadTime(post);
    final imgUrl = sanitizeHttpUrl(post.imageUrl);
    final isOwner = authState.user?.id == post.authorId;
    final topLevel = _comments.where((c) => c.parentCommentId == null).toList();
    final repliesByParent = <String, List<CommunityComment>>{};
    for (final c in _comments) {
      if (c.parentCommentId != null) {
        repliesByParent.putIfAbsent(c.parentCommentId!, () => []).add(c);
      }
    }

    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: scheme.primary.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        ArteliaConstants.postTypeLabels[post.postType] ??
                            post.postType,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: scheme.primary,
                        ),
                      ),
                    ),
                    Text(
                      post.topic,
                      style: TextStyle(
                        fontSize: 12,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: scheme.surface,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: scheme.outline),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.schedule_rounded,
                            size: 12,
                            color: scheme.primary,
                          ),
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
                const SizedBox(height: 10),
                Text(
                  post.title,
                  style: ArteliaTheme.editorialHeading(context, fontSize: 32),
                ),
                const SizedBox(height: 10),
                InkWell(
                  onTap: () => context.push('/creator/${post.authorId}'),
                  child: Row(
                    children: [
                      Text(
                        post.author?.displayName ?? 'Creator',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        timeago.format(post.createdAt),
                        style: TextStyle(
                          fontSize: 12,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                if (imgUrl.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: CachedNetworkImage(
                      imageUrl: imgUrl,
                      fit: BoxFit.cover,
                    ),
                  ),
                ],
                const SizedBox(height: 14),
                Text(
                  post.body,
                  style: const TextStyle(fontSize: 14.5, height: 1.6),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    OutlinedButton.icon(
                      onPressed: () async {
                        if (!authState.isAuthenticated) {
                          context.push('/auth');
                          return;
                        }
                        await ref
                            .read(communityProvider.notifier)
                            .toggleReaction(post.id);
                        await _load();
                      },
                      icon: Icon(
                        post.viewerReacted
                            ? Icons.favorite_rounded
                            : Icons.favorite_border_rounded,
                        size: 16,
                        color: post.viewerReacted ? scheme.primary : null,
                      ),
                      label: Text('${post.reactionCount} Appreciate'),
                    ),
                    if (isOwner && post.postType == 'question') ...[
                      const SizedBox(width: 8),
                      OutlinedButton(
                        onPressed: () async {
                          await ref
                              .read(communityProvider.notifier)
                              .toggleResolved(post.id, !post.isResolved);
                          await _load();
                        },
                        child: Text(
                          post.isResolved ? 'Resolved' : 'Mark Resolved',
                        ),
                      ),
                    ],
                  ],
                ),
                const Divider(height: 28),
                Text(
                  'Replies (${_comments.length})',
                  style: ArteliaTheme.editorialHeading(context, fontSize: 22),
                ),
                const SizedBox(height: 10),
                ...topLevel.map(
                  (comment) => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _CommentTile(
                        comment: comment,
                        currentUserId: authState.user?.id,
                        onReply: () => setState(() => _replyingTo = comment),
                        onDelete: () async {
                          await ref
                              .read(communityServiceProvider)
                              .deleteComment(
                                comment.id,
                                widget.postId,
                                authState.user!.id,
                              );
                          await _load();
                        },
                      ),
                      ...(repliesByParent[comment.id] ?? const []).map(
                        (reply) => Padding(
                          padding: const EdgeInsets.only(left: 22),
                          child: _CommentTile(
                            comment: reply,
                            currentUserId: authState.user?.id,
                            onReply: () =>
                                setState(() => _replyingTo = comment),
                            onDelete: () async {
                              await ref
                                  .read(communityServiceProvider)
                                  .deleteComment(
                                    reply.id,
                                    widget.postId,
                                    authState.user!.id,
                                  );
                              await _load();
                            },
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        SafeArea(
          top: false,
          child: Container(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
            decoration: BoxDecoration(
              color: scheme.surface,
              border: Border(top: BorderSide(color: scheme.outline)),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_replyingTo != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Row(
                      children: [
                        Text(
                          'Replying to ${_replyingTo!.author?.displayName ?? 'Member'}',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: scheme.primary,
                          ),
                        ),
                        const Spacer(),
                        InkWell(
                          onTap: () => setState(() => _replyingTo = null),
                          child: const Icon(Icons.close_rounded, size: 16),
                        ),
                      ],
                    ),
                  ),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _commentCtrl,
                        minLines: 1,
                        maxLines: 3,
                        decoration: InputDecoration(
                          hintText: authState.isAuthenticated
                              ? 'Add your perspective...'
                              : 'Sign in to reply...',
                          isDense: true,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      onPressed: _sending ? null : _submitComment,
                      style: IconButton.styleFrom(
                        backgroundColor: scheme.primary,
                        foregroundColor: scheme.onPrimary,
                      ),
                      icon: _sending
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.send_rounded, size: 18),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _CommentTile extends StatelessWidget {
  const _CommentTile({
    required this.comment,
    required this.onReply,
    required this.onDelete,
    this.currentUserId,
  });

  final CommunityComment comment;
  final String? currentUserId;
  final VoidCallback onReply;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final isOwn = currentUserId == comment.authorId;
    return Container(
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
              Text(
                comment.author?.displayName ?? 'Member',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(width: 8),
              Text(
                timeago.format(comment.createdAt),
                style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
              ),
              const Spacer(),
              TextButton(
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  minimumSize: const Size(0, 28),
                ),
                onPressed: onReply,
                child: const Text('Reply', style: TextStyle(fontSize: 11)),
              ),
              if (isOwn)
                IconButton(
                  icon: const Icon(Icons.delete_outline_rounded, size: 16),
                  onPressed: onDelete,
                ),
            ],
          ),
          Text(
            comment.body,
            style: TextStyle(
              fontSize: 13,
              height: 1.4,
              color: scheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}
