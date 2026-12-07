import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../core/result.dart';
import '../models/messaging.dart';
import '../providers/auth_provider.dart';
import '../providers/messaging_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/state_views.dart';

class MessagesScreen extends ConsumerWidget {
  const MessagesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authControllerProvider);
    final convsAsync = ref.watch(conversationsProvider);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Messages',
          style: ArteliaTheme.editorialHeading(context, fontSize: 28),
        ),
        actions: [
          IconButton(
            tooltip: 'Find creators to message',
            icon: const Icon(Icons.person_search_outlined),
            onPressed: () => context.go('/explore'),
          ),
        ],
      ),
      body: !SupabaseService.isConfigured
          ? const SupabaseSetupNotice()
          : !authState.isAuthenticated
              ? ArteliaEmptyState(
                  icon: Icons.chat_bubble_outline_rounded,
                  title: 'Connect directly with creators',
                  subtitle:
                      'Sign in to start conversations about commissions, collaborations, and critiques.',
                  actionLabel: 'Sign in',
                  onAction: () => context.push('/auth'),
                )
              : convsAsync.when(
                  loading: () => const Center(
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                  error: (err, _) => ArteliaErrorState(
                    message: friendlyErrorMessage(err),
                    onRetry: () => ref.invalidate(conversationsProvider),
                  ),
                  data: (convs) {
                    if (convs.isEmpty) {
                      return ArteliaEmptyState(
                        icon: Icons.mark_chat_unread_outlined,
                        title: 'No conversations yet',
                        subtitle:
                            'Visit any creator profile or collaboration call to start a direct conversation.',
                        actionLabel: 'Explore creators',
                        onAction: () => context.go('/explore'),
                      );
                    }

                    final uid = authState.user!.id;
                    final requests = convs
                        .where(
                          (c) =>
                              c.isRequest &&
                              !c.acceptedByRecipient &&
                              c.participantB == uid,
                        )
                        .toList();
                    final active = convs
                        .where((c) => !requests.contains(c))
                        .toList();

                    return RefreshIndicator(
                      onRefresh: () async {
                        ref.invalidate(conversationsProvider);
                        await ref.read(conversationsProvider.future);
                      },
                      child: ListView(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                        children: [
                          if (requests.isNotEmpty) ...[
                            Text(
                              'Message Requests (${requests.length})',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: scheme.primary,
                              ),
                            ),
                            const SizedBox(height: 8),
                            ...requests.map(
                              (c) => _ConversationTile(
                                conversation: c,
                                isIncomingRequest: true,
                                onAccept: () async {
                                  await ref
                                      .read(messagingServiceProvider)
                                      .acceptRequest(c.id);
                                  ref.invalidate(conversationsProvider);
                                },
                              ),
                            ),
                            const SizedBox(height: 16),
                          ],
                          ...active.map(
                            (c) => _ConversationTile(
                              conversation: c,
                              isIncomingRequest: false,
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
    );
  }
}

class _ConversationTile extends StatelessWidget {
  const _ConversationTile({
    required this.conversation,
    required this.isIncomingRequest,
    this.onAccept,
  });

  final Conversation conversation;
  final bool isIncomingRequest;
  final VoidCallback? onAccept;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final peer = conversation.otherParticipant;
    final avatar = sanitizeHttpUrl(peer?.avatarUrl);
    final name = peer?.displayName ?? 'Creator';

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: scheme.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: conversation.hasUnread
              ? scheme.primary.withValues(alpha: 0.5)
              : scheme.outline,
        ),
      ),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        onTap: () => context.push('/chat/${conversation.id}'),
        leading: CircleAvatar(
          radius: 22,
          backgroundColor: scheme.onSurface,
          backgroundImage:
              avatar.isNotEmpty ? CachedNetworkImageProvider(avatar) : null,
          child: avatar.isEmpty
              ? Text(
                  name.substring(0, name.length >= 2 ? 2 : 1).toUpperCase(),
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: scheme.surface,
                  ),
                )
              : null,
        ),
        title: Row(
          children: [
            Expanded(
              child: Text(
                name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: conversation.hasUnread
                      ? FontWeight.w700
                      : FontWeight.w600,
                ),
              ),
            ),
            Text(
              timeago.format(conversation.lastMessageAt),
              style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
            ),
          ],
        ),
        subtitle: Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  conversation.lastMessage?.body ??
                      (isIncomingRequest
                          ? 'Wants to connect with you'
                          : 'Tap to open conversation'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ),
              if (conversation.hasUnread) ...[
                const SizedBox(width: 8),
                Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(
                    color: scheme.primary,
                    shape: BoxShape.circle,
                  ),
                ),
              ],
            ],
          ),
        ),
        trailing: isIncomingRequest
            ? TextButton(
                onPressed: onAccept,
                child: Text(
                  'Accept',
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: scheme.primary,
                  ),
                ),
              )
            : null,
      ),
    );
  }
}
