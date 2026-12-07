import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../core/result.dart';
import '../models/messaging.dart';
import '../providers/auth_provider.dart';
import '../providers/messaging_provider.dart';
import '../widgets/state_views.dart';

class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({super.key, required this.conversationId});

  final String conversationId;

  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final _msgCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  bool _sending = false;

  @override
  void dispose() {
    _msgCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) {
      context.push('/auth');
      return;
    }
    final text = _msgCtrl.text.trim();
    if (text.isEmpty) return;

    setState(() => _sending = true);
    try {
      await ref.read(messagingServiceProvider).sendMessage(
            conversationId: widget.conversationId,
            senderId: user.id,
            body: text,
          );
      _msgCtrl.clear();
      ref.invalidate(conversationsProvider);
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent + 80,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    } catch (err) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(friendlyErrorMessage(err))),
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final messagesAsync =
        ref.watch(chatMessagesStreamProvider(widget.conversationId));
    final convs = ref.watch(conversationsProvider).valueOrNull ?? const [];
    Conversation? conv;
    for (final c in convs) {
      if (c.id == widget.conversationId) {
        conv = c;
        break;
      }
    }
    final peer = conv?.otherParticipant;
    final avatar = sanitizeHttpUrl(peer?.avatarUrl);
    final scheme = Theme.of(context).colorScheme;
    final uid = authState.user?.id;
    final isIncomingPending = conv != null &&
        conv.isRequest &&
        !conv.acceptedByRecipient &&
        conv.participantB == uid;

    return Scaffold(
      appBar: AppBar(
        title: InkWell(
          onTap: peer == null ? null : () => context.push('/creator/${peer.id}'),
          child: Row(
            children: [
              CircleAvatar(
                radius: 16,
                backgroundColor: scheme.onSurface,
                backgroundImage:
                    avatar.isNotEmpty ? CachedNetworkImageProvider(avatar) : null,
                child: avatar.isEmpty
                    ? Text(
                        (peer?.displayName ?? 'C')
                            .substring(0, 1)
                            .toUpperCase(),
                        style: TextStyle(
                          fontSize: 11,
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
                      peer?.displayName ?? 'Conversation',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (peer != null)
                      Text(
                        '@${peer.username}',
                        style: TextStyle(
                          fontSize: 11,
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
      body: Column(
        children: [
          if (isIncomingPending)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              decoration: BoxDecoration(
                color: scheme.surface,
                border: Border(bottom: BorderSide(color: scheme.outline)),
              ),
              child: Row(
                children: [
                  const Expanded(
                    child: Text(
                      'This creator sent a message request.',
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                    ),
                    onPressed: () async {
                      await ref
                          .read(messagingServiceProvider)
                          .acceptRequest(widget.conversationId);
                      ref.invalidate(conversationsProvider);
                    },
                    child: const Text('Accept'),
                  ),
                ],
              ),
            ),
          Expanded(
            child: messagesAsync.when(
              loading: () => const Center(
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
              error: (err, _) => ArteliaErrorState(
                message: friendlyErrorMessage(err),
                onRetry: () =>
                    ref.invalidate(chatMessagesStreamProvider(widget.conversationId)),
              ),
              data: (messages) {
                if (messages.isEmpty) {
                  return const ArteliaEmptyState(
                    icon: Icons.chat_outlined,
                    title: 'Begin the conversation',
                    subtitle: 'Send a note about studio work, commissions, or collaboration.',
                  );
                }
                return ListView.builder(
                  controller: _scrollCtrl,
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                  itemCount: messages.length,
                  itemBuilder: (_, index) {
                    final msg = messages[index];
                    final isMine = msg.senderId == uid;
                    return Align(
                      alignment:
                          isMine ? Alignment.centerRight : Alignment.centerLeft,
                      child: Container(
                        constraints: BoxConstraints(
                          maxWidth: MediaQuery.of(context).size.width * 0.76,
                        ),
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: isMine ? scheme.primary : scheme.surface,
                          borderRadius: BorderRadius.circular(14),
                          border: isMine
                              ? null
                              : Border.all(color: scheme.outline),
                        ),
                        child: Column(
                          crossAxisAlignment: isMine
                              ? CrossAxisAlignment.end
                              : CrossAxisAlignment.start,
                          children: [
                            Text(
                              msg.body,
                              style: TextStyle(
                                fontSize: 13.5,
                                height: 1.4,
                                color: isMine
                                    ? scheme.onPrimary
                                    : scheme.onSurface,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              timeago.format(msg.createdAt),
                              style: TextStyle(
                                fontSize: 10,
                                color: isMine
                                    ? scheme.onPrimary.withValues(alpha: 0.78)
                                    : scheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                );
              },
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
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _msgCtrl,
                      minLines: 1,
                      maxLines: 4,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      decoration: const InputDecoration(
                        hintText: 'Write a message...',
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed: _sending ? null : _send,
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
            ),
          ),
        ],
      ),
    );
  }
}
