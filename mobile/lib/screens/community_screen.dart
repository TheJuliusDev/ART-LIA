import 'dart:typed_data';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../core/constants.dart';
import '../core/read_time.dart';
import '../core/result.dart';
import '../models/community.dart';
import '../providers/auth_provider.dart';
import '../providers/community_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/creatable_multi_select.dart';
import '../widgets/feed_layout_switcher.dart';
import '../widgets/state_views.dart';

class CommunityScreen extends ConsumerWidget {
  const CommunityScreen({super.key});

  static const _typeTabs = [
    ('all', 'All'),
    ('discussion', 'Discussions'),
    ('question', 'Questions'),
    ('experience', 'Experiences'),
    ('collaborations', 'Collaborations'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(communityProvider);
    final catalogsAsync = ref.watch(catalogsProvider);
    final authState = ref.watch(authControllerProvider);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'The Creative Exchange',
          style: ArteliaTheme.editorialHeading(context, fontSize: 26),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 8),
            child: FeedLayoutSwitcher<CommunityLayout>(
              value: state.layout,
              options: const [
                FeedLayoutOption(
                  value: CommunityLayout.list,
                  label: 'List',
                  icon: Icons.view_agenda_outlined,
                ),
                FeedLayoutOption(
                  value: CommunityLayout.grid,
                  label: 'Grid',
                  icon: Icons.grid_view_rounded,
                ),
              ],
              onChanged: (next) =>
                  ref.read(communityProvider.notifier).setLayout(next),
            ),
          ),
        ],
      ),
      floatingActionButton: SupabaseService.isConfigured
          ? FloatingActionButton.extended(
              backgroundColor: scheme.primary,
              foregroundColor: scheme.onPrimary,
              onPressed: () {
                if (!authState.isAuthenticated) {
                  context.push('/auth');
                  return;
                }
                if (state.postTypeFilter == 'collaborations') {
                  _openCreateCollabSheet(context, ref);
                } else {
                  _openCreatePostSheet(context, ref);
                }
              },
              icon: const Icon(Icons.edit_outlined, size: 18),
              label: Text(
                state.postTypeFilter == 'collaborations'
                    ? 'New Call'
                    : 'New Post',
              ),
            )
          : null,
      body: !SupabaseService.isConfigured
          ? const SupabaseSetupNotice()
          : Column(
              children: [
                // Type filter chips
                SizedBox(
                  height: 42,
                  child: ListView.separated(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    scrollDirection: Axis.horizontal,
                    itemCount: _typeTabs.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 8),
                    itemBuilder: (_, index) {
                      final (value, label) = _typeTabs[index];
                      final selected = state.postTypeFilter == value;
                      return ChoiceChip(
                        label: Text(label),
                        selected: selected,
                        showCheckmark: false,
                        labelStyle: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color:
                              selected ? scheme.onPrimary : scheme.onSurface,
                        ),
                        onSelected: (_) => ref
                            .read(communityProvider.notifier)
                            .setPostTypeFilter(value),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 8),
                // Discipline filter rail
                SizedBox(
                  height: 36,
                  child: catalogsAsync.when(
                    data: (cat) {
                      final discs = cat?.disciplines ?? const [];
                      return ListView.separated(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        scrollDirection: Axis.horizontal,
                        itemCount: discs.length + 1,
                        separatorBuilder: (_, __) => const SizedBox(width: 6),
                        itemBuilder: (_, idx) {
                          final isAll = idx == 0;
                          final slug = isAll ? 'all' : discs[idx - 1].slug;
                          final name =
                              isAll ? 'All Fields' : discs[idx - 1].name;
                          final selected = state.disciplineFilter == slug;
                          return FilterChip(
                            label: Text(name),
                            selected: selected,
                            showCheckmark: false,
                            visualDensity: VisualDensity.compact,
                            labelStyle: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: selected
                                  ? scheme.onPrimary
                                  : scheme.onSurfaceVariant,
                            ),
                            onSelected: (_) => ref
                                .read(communityProvider.notifier)
                                .setDisciplineFilter(slug),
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
                  child: _buildBody(context, ref, state, authState, scheme),
                ),
              ],
            ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    WidgetRef ref,
    CommunityState state,
    AuthControllerState authState,
    ColorScheme scheme,
  ) {
    if (state.isLoading &&
        state.posts.isEmpty &&
        state.collaborations.isEmpty) {
      return const Center(child: CircularProgressIndicator(strokeWidth: 2));
    }

    if (state.errorMessage != null &&
        state.posts.isEmpty &&
        state.collaborations.isEmpty) {
      return ArteliaErrorState(
        message: state.errorMessage!,
        onRetry: () => ref.read(communityProvider.notifier).load(),
      );
    }

    if (state.postTypeFilter == 'collaborations') {
      if (state.collaborations.isEmpty) {
        return ArteliaEmptyState(
          icon: Icons.handshake_outlined,
          title: 'No open collaborations yet',
          subtitle:
              'Post an open creative call to find stylists, illustrators, filmmakers, or studio partners.',
          actionLabel: 'Post collaboration',
          onAction: () {
            if (!authState.isAuthenticated) {
              context.push('/auth');
              return;
            }
            _openCreateCollabSheet(context, ref);
          },
        );
      }

      return RefreshIndicator(
        onRefresh: () => ref.read(communityProvider.notifier).load(),
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 88),
          itemCount: state.collaborations.length,
          separatorBuilder: (_, __) => const SizedBox(height: 12),
          itemBuilder: (_, index) => _CollaborationCard(
            collab: state.collaborations[index],
            currentUserId: authState.user?.id,
          ),
        ),
      );
    }

    if (state.posts.isEmpty) {
      return ArteliaEmptyState(
        icon: Icons.forum_outlined,
        title: 'Start a conversation',
        subtitle:
            'Share studio insights, ask for constructive critique, or discuss creative practice.',
        actionLabel: 'Write a post',
        onAction: () {
          if (!authState.isAuthenticated) {
            context.push('/auth');
            return;
          }
          _openCreatePostSheet(context, ref);
        },
      );
    }

    return RefreshIndicator(
      onRefresh: () => ref.read(communityProvider.notifier).load(),
      child: state.layout == CommunityLayout.grid
          ? GridView.builder(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 88),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 0.78,
              ),
              itemCount: state.posts.length,
              itemBuilder: (_, index) => _CommunityPostCard(
                post: state.posts[index],
                compact: true,
                currentUserId: authState.user?.id,
              ),
            )
          : ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 88),
              itemCount: state.posts.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (_, index) => _CommunityPostCard(
                post: state.posts[index],
                compact: false,
                currentUserId: authState.user?.id,
              ),
            ),
    );
  }

  void _openCreatePostSheet(BuildContext context, WidgetRef ref) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _CreatePostSheet(),
    );
  }

  void _openCreateCollabSheet(BuildContext context, WidgetRef ref) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _CreateCollabSheet(),
    );
  }
}

class _CommunityPostCard extends ConsumerWidget {
  const _CommunityPostCard({
    required this.post,
    required this.compact,
    this.currentUserId,
  });

  final CommunityPost post;
  final bool compact;
  final String? currentUserId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scheme = Theme.of(context).colorScheme;
    final readTime = getCommunityPostReadTime(post);
    final imgUrl = sanitizeHttpUrl(post.imageUrl);
    final isOwner = currentUserId != null && currentUserId == post.authorId;
    final typeLabel =
        ArteliaConstants.postTypeLabels[post.postType] ?? post.postType;

    return Card(
      margin: EdgeInsets.zero,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: scheme.outline),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => context.push('/community/${post.id}'),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: scheme.primary.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(7),
                    ),
                    child: Text(
                      typeLabel,
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: scheme.primary,
                      ),
                    ),
                  ),
                  if (post.postType == 'question' && post.isResolved) ...[
                    const SizedBox(width: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: ArteliaColors.accent.withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(7),
                      ),
                      child: const Text(
                        'Resolved',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                  const Spacer(),
                  if (!compact)
                    Text(
                      readTime.label,
                      style: TextStyle(
                        fontSize: 11,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  if (isOwner)
                    PopupMenuButton<String>(
                      padding: EdgeInsets.zero,
                      iconSize: 18,
                      onSelected: (val) async {
                        if (val == 'resolve') {
                          await ref
                              .read(communityProvider.notifier)
                              .toggleResolved(post.id, !post.isResolved);
                        } else if (val == 'delete') {
                          await ref
                              .read(communityProvider.notifier)
                              .deletePost(post.id);
                        }
                      },
                      itemBuilder: (_) => [
                        if (post.postType == 'question')
                          PopupMenuItem(
                            value: 'resolve',
                            child: Text(
                              post.isResolved
                                  ? 'Reopen question'
                                  : 'Mark resolved',
                            ),
                          ),
                        const PopupMenuItem(
                          value: 'delete',
                          child: Text('Delete post'),
                        ),
                      ],
                    ),
                ],
              ),
              const SizedBox(height: 8),
              if (imgUrl.isNotEmpty && !compact) ...[
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: CachedNetworkImage(
                    imageUrl: imgUrl,
                    height: 150,
                    width: double.infinity,
                    fit: BoxFit.cover,
                    errorWidget: (_, __, ___) => const SizedBox.shrink(),
                  ),
                ),
                const SizedBox(height: 10),
              ],
              Text(
                post.title,
                maxLines: compact ? 2 : 3,
                overflow: TextOverflow.ellipsis,
                style: ArteliaTheme.editorialHeading(
                  context,
                  fontSize: compact ? 20 : 24,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                post.body,
                maxLines: compact ? 3 : 4,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12.5,
                  height: 1.4,
                  color: scheme.onSurfaceVariant,
                ),
              ),
              if (compact) const Spacer() else const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: InkWell(
                      onTap: () => context.push('/creator/${post.authorId}'),
                      child: Text(
                        post.author?.displayName ?? 'Creator',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                  Text(
                    timeago.format(post.createdAt),
                    style: TextStyle(
                      fontSize: 10.5,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(width: 10),
                  InkWell(
                    borderRadius: BorderRadius.circular(8),
                    onTap: () async {
                      if (currentUserId == null) {
                        context.push('/auth');
                        return;
                      }
                      await ref
                          .read(communityProvider.notifier)
                          .toggleReaction(post.id);
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 4,
                        vertical: 2,
                      ),
                      child: Row(
                        children: [
                          Icon(
                            post.viewerReacted
                                ? Icons.favorite_rounded
                                : Icons.favorite_border_rounded,
                            size: 15,
                            color: post.viewerReacted
                                ? scheme.primary
                                : scheme.onSurfaceVariant,
                          ),
                          const SizedBox(width: 3),
                          Text(
                            '${post.reactionCount}',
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
                  Icon(
                    Icons.chat_bubble_outline_rounded,
                    size: 14,
                    color: scheme.onSurfaceVariant,
                  ),
                  const SizedBox(width: 3),
                  Text(
                    '${post.commentCount}',
                    style: TextStyle(
                      fontSize: 11,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CollaborationCard extends ConsumerWidget {
  const _CollaborationCard({
    required this.collab,
    this.currentUserId,
  });

  final CollaborationRequest collab;
  final String? currentUserId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scheme = Theme.of(context).colorScheme;
    final isOwner = currentUserId != null && currentUserId == collab.authorId;
    final isOpen = collab.status == 'open';

    return Card(
      margin: EdgeInsets.zero,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: scheme.outline),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: isOpen
                        ? ArteliaColors.accent.withValues(alpha: 0.5)
                        : scheme.surfaceContainerHighest,
                    borderRadius: BorderRadius.circular(7),
                  ),
                  child: Text(
                    isOpen ? 'Open Call' : 'Closed',
                    style: const TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Icon(
                  collab.isRemote
                      ? Icons.public_rounded
                      : Icons.location_on_outlined,
                  size: 13,
                  color: scheme.onSurfaceVariant,
                ),
                const SizedBox(width: 3),
                Expanded(
                  child: Text(
                    collab.location,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ),
                if (isOwner)
                  PopupMenuButton<String>(
                    padding: EdgeInsets.zero,
                    iconSize: 18,
                    onSelected: (val) async {
                      if (val == 'toggle') {
                        await ref
                            .read(communityProvider.notifier)
                            .toggleCollaborationStatus(
                              collab.id,
                              isOpen ? 'closed' : 'open',
                            );
                      } else if (val == 'delete') {
                        await ref
                            .read(communityProvider.notifier)
                            .deleteCollaboration(collab.id);
                      }
                    },
                    itemBuilder: (_) => [
                      PopupMenuItem(
                        value: 'toggle',
                        child: Text(isOpen ? 'Close call' : 'Reopen call'),
                      ),
                      const PopupMenuItem(
                        value: 'delete',
                        child: Text('Delete call'),
                      ),
                    ],
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              collab.title,
              style: ArteliaTheme.editorialHeading(context, fontSize: 24),
            ),
            const SizedBox(height: 6),
            Text(
              collab.description,
              style: TextStyle(
                fontSize: 13,
                height: 1.45,
                color: scheme.onSurfaceVariant,
              ),
            ),
            if (collab.requiredDisciplines.isNotEmpty ||
                collab.requiredSkills.isNotEmpty) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  ...collab.requiredDisciplines.map(
                    (d) => Chip(
                      label: Text(d, style: const TextStyle(fontSize: 11)),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
                  ...collab.requiredSkills.map(
                    (s) => Chip(
                      label: Text(s, style: const TextStyle(fontSize: 11)),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: InkWell(
                    onTap: () => context.push('/creator/${collab.authorId}'),
                    child: Text(
                      'Posted by ${collab.author?.displayName ?? 'Creator'} · ${timeago.format(collab.createdAt)}',
                      style: TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                ),
                if (!isOwner)
                  OutlinedButton.icon(
                    onPressed: () async {
                      if (currentUserId == null) {
                        context.push('/auth');
                        return;
                      }
                      final conv = await ref
                          .read(messagingServiceProvider)
                          .openOrCreateConversation(
                            currentUserId: currentUserId!,
                            recipientId: collab.authorId,
                          );
                      if (context.mounted) {
                        context.push('/chat/${conv.id}');
                      }
                    },
                    icon: const Icon(Icons.chat_bubble_outline_rounded, size: 14),
                    label: const Text('Connect'),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _CreatePostSheet extends ConsumerStatefulWidget {
  const _CreatePostSheet();

  @override
  ConsumerState<_CreatePostSheet> createState() => _CreatePostSheetState();
}

class _CreatePostSheetState extends ConsumerState<_CreatePostSheet> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _bodyCtrl = TextEditingController();
  final _topicCtrl = TextEditingController(text: 'Studio Practice');
  final _picker = ImagePicker();

  String _postType = 'discussion';
  String _disciplineSlug = 'other';
  Uint8List? _imageBytes;
  String _imageName = '';
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _bodyCtrl.dispose();
    _topicCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickImage() async {
    final file = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 1600,
      imageQuality: 85,
    );
    if (file == null) return;
    final bytes = await file.readAsBytes();
    if (!mounted) return;
    setState(() {
      _imageBytes = bytes;
      _imageName = file.name;
    });
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final uid = ref.read(authControllerProvider).user?.id;
    if (uid == null) return;
    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      String imageUrl = '';
      if (_imageBytes != null) {
        imageUrl = await ref.read(artworkServiceProvider).uploadMediaBytes(
              userId: uid,
              bytes: _imageBytes!,
              fileName: _imageName,
              mimeType: 'image/jpeg',
              folder: 'community',
            );
      }

      await ref.read(communityProvider.notifier).createPost(
            postType: _postType,
            title: _titleCtrl.text,
            body: _bodyCtrl.text,
            disciplineSlug: _disciplineSlug,
            topic: _topicCtrl.text,
            imageUrl: imageUrl,
          );
      if (mounted) Navigator.pop(context);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = friendlyErrorMessage(err);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final catalogs = ref.watch(catalogsProvider).valueOrNull;
    final disciplines = catalogs?.disciplines ?? const [];

    return Padding(
      padding: EdgeInsets.fromLTRB(
        16,
        16,
        16,
        MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'Publish to Exchange',
                style: ArteliaTheme.editorialHeading(context, fontSize: 28),
              ),
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                initialValue: _postType,
                decoration: const InputDecoration(labelText: 'Post format'),
                items: ArteliaConstants.postTypeLabels.entries
                    .map(
                      (e) => DropdownMenuItem(
                        value: e.key,
                        child: Text(e.value),
                      ),
                    )
                    .toList(),
                onChanged: (v) =>
                    setState(() => _postType = v ?? 'discussion'),
              ),
              const SizedBox(height: 12),
              if (disciplines.isNotEmpty) ...[
                DropdownButtonFormField<String>(
                  initialValue: disciplines.any((d) => d.slug == _disciplineSlug)
                      ? _disciplineSlug
                      : disciplines.first.slug,
                  decoration: const InputDecoration(labelText: 'Discipline'),
                  items: disciplines
                      .map(
                        (d) => DropdownMenuItem(
                          value: d.slug,
                          child: Text(d.name),
                        ),
                      )
                      .toList(),
                  onChanged: (v) =>
                      setState(() => _disciplineSlug = v ?? 'other'),
                ),
                const SizedBox(height: 12),
              ],
              TextFormField(
                controller: _titleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Title *',
                  hintText: 'What are you exploring or asking?',
                ),
                validator: (v) => (v == null || v.trim().length < 3)
                    ? 'Enter at least 3 characters'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _topicCtrl,
                decoration: const InputDecoration(labelText: 'Topic'),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: ArteliaConstants.suggestedCommunityTopics
                    .map(
                      (t) => ActionChip(
                        label: Text(t, style: const TextStyle(fontSize: 11)),
                        onPressed: () => setState(() => _topicCtrl.text = t),
                      ),
                    )
                    .toList(),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _bodyCtrl,
                maxLines: 4,
                decoration: const InputDecoration(
                  labelText: 'Body *',
                  hintText: 'Share details, questions, or studio notes...',
                ),
                validator: (v) => (v == null || v.trim().length < 8)
                    ? 'Write at least 8 characters'
                    : null,
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  OutlinedButton.icon(
                    onPressed: _pickImage,
                    icon: const Icon(Icons.image_outlined, size: 16),
                    label: Text(
                      _imageBytes == null ? 'Attach image' : 'Change image',
                    ),
                  ),
                  if (_imageBytes != null) ...[
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        _imageName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12),
                      ),
                    ),
                  ],
                ],
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(
                  _error!,
                  style: TextStyle(
                    fontSize: 12,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                ),
              ],
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _submitting ? null : _submit,
                child: Text(_submitting ? 'Publishing...' : 'Publish Post'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CreateCollabSheet extends ConsumerStatefulWidget {
  const _CreateCollabSheet();

  @override
  ConsumerState<_CreateCollabSheet> createState() => _CreateCollabSheetState();
}

class _CreateCollabSheetState extends ConsumerState<_CreateCollabSheet> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _locationCtrl = TextEditingController(text: 'Remote / Flexible');
  List<String> _disciplines = [];
  List<String> _skills = [];
  bool _isRemote = true;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _locationCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await ref.read(communityProvider.notifier).createCollaboration(
            title: _titleCtrl.text,
            description: _descCtrl.text,
            requiredDisciplines: _disciplines,
            requiredSkills: _skills,
            location: _locationCtrl.text,
            isRemote: _isRemote,
          );
      if (mounted) Navigator.pop(context);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = friendlyErrorMessage(err);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final catalogs = ref.watch(catalogsProvider).valueOrNull;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        16,
        16,
        16,
        MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'New Collaboration Call',
                style: ArteliaTheme.editorialHeading(context, fontSize: 28),
              ),
              const SizedBox(height: 14),
              TextFormField(
                controller: _titleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Project title *',
                  hintText: 'e.g. Editorial lookbook shoot in Paris',
                ),
                validator: (v) => (v == null || v.trim().length < 3)
                    ? 'Enter at least 3 characters'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _descCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Scope & collaborators needed *',
                ),
                validator: (v) => (v == null || v.trim().length < 8)
                    ? 'Write at least 8 characters'
                    : null,
              ),
              const SizedBox(height: 14),
              CreatableMultiSelect(
                label: 'Disciplines sought',
                placeholder: 'Add disciplines...',
                options: catalogs?.disciplines ?? const [],
                selected: _disciplines,
                onChanged: (next) => setState(() => _disciplines = next),
                maxItems: 6,
              ),
              const SizedBox(height: 14),
              CreatableMultiSelect(
                label: 'Skills sought',
                placeholder: 'Add skills...',
                options: catalogs?.skills ?? const [],
                selected: _skills,
                onChanged: (next) => setState(() => _skills = next),
                maxItems: 8,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _locationCtrl,
                decoration: const InputDecoration(labelText: 'Location'),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Remote friendly', style: TextStyle(fontSize: 13)),
                value: _isRemote,
                onChanged: (v) => setState(() => _isRemote = v),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(
                  _error!,
                  style: TextStyle(
                    fontSize: 12,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                ),
              ],
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: _submitting ? null : _submit,
                child: Text(
                  _submitting ? 'Publishing...' : 'Post Collaboration Call',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
