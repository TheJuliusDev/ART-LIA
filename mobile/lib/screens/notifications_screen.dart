import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../core/result.dart';
import '../models/notification_item.dart';
import '../providers/auth_provider.dart';
import '../providers/notifications_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/state_views.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  IconData _iconForKind(String kind) {
    switch (kind) {
      case 'follow':
        return Icons.person_add_alt_1_outlined;
      case 'like':
        return Icons.favorite_outline_rounded;
      case 'comment':
      case 'reply':
        return Icons.chat_bubble_outline_rounded;
      case 'message':
        return Icons.mail_outline_rounded;
      case 'collaboration':
        return Icons.handshake_outlined;
      default:
        return Icons.notifications_none_rounded;
    }
  }

  Future<void> _handleTap(
    BuildContext context,
    WidgetRef ref,
    AppNotification item,
    String uid,
  ) async {
    if (!item.isRead) {
      await ref.read(notificationServiceProvider).markAsRead(item.id, uid);
    }
    if (!context.mounted) return;
    final eid = item.entityId;
    if (eid == null || eid.isEmpty) return;

    switch (item.entityType) {
      case 'artwork':
        context.push('/artwork/$eid');
        break;
      case 'profile':
        context.push('/creator/$eid');
        break;
      case 'community_post':
        context.push('/community/$eid');
        break;
      case 'conversation':
        context.push('/chat/$eid');
        break;
      default:
        if (item.actorId != null && item.actorId!.isNotEmpty) {
          context.push('/creator/${item.actorId}');
        }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authControllerProvider);
    final notifsAsync = ref.watch(notificationsStreamProvider);
    final unreadCount = ref.watch(unreadNotificationsCountProvider);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Notifications',
          style: ArteliaTheme.editorialHeading(context, fontSize: 28),
        ),
        actions: [
          if (authState.isAuthenticated && unreadCount > 0)
            TextButton(
              onPressed: () => ref
                  .read(notificationServiceProvider)
                  .markAllAsRead(authState.user!.id),
              child: Text(
                'Mark all read',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: scheme.primary,
                ),
              ),
            ),
        ],
      ),
      body: !SupabaseService.isConfigured
          ? const SupabaseSetupNotice()
          : !authState.isAuthenticated
              ? ArteliaEmptyState(
                  icon: Icons.notifications_none_rounded,
                  title: 'Stay connected',
                  subtitle:
                      'Sign in to receive updates on follows, appreciations, critiques, and messages.',
                  actionLabel: 'Sign in',
                  onAction: () => context.push('/auth'),
                )
              : notifsAsync.when(
                  loading: () => const Center(
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                  error: (err, _) => ArteliaErrorState(
                    message: friendlyErrorMessage(err),
                    onRetry: () => ref.invalidate(notificationsStreamProvider),
                  ),
                  data: (items) {
                    if (items.isEmpty) {
                      return const ArteliaEmptyState(
                        icon: Icons.notifications_paused_outlined,
                        title: 'All caught up',
                        subtitle:
                            'New likes, critiques, followers, and exchange replies will appear here.',
                      );
                    }
                    final uid = authState.user!.id;
                    return ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                      itemCount: items.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (_, index) {
                        final item = items[index];
                        final actorAvatar =
                            sanitizeHttpUrl(item.actor?.avatarUrl);
                        return Container(
                          decoration: BoxDecoration(
                            color: item.isRead
                                ? scheme.surface
                                : scheme.primary.withValues(alpha: 0.06),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: item.isRead
                                  ? scheme.outline
                                  : scheme.primary.withValues(alpha: 0.35),
                            ),
                          ),
                          child: ListTile(
                            onTap: () => _handleTap(context, ref, item, uid),
                            leading: CircleAvatar(
                              radius: 20,
                              backgroundColor:
                                  scheme.primary.withValues(alpha: 0.12),
                              backgroundImage: actorAvatar.isNotEmpty
                                  ? CachedNetworkImageProvider(actorAvatar)
                                  : null,
                              child: actorAvatar.isEmpty
                                  ? Icon(
                                      _iconForKind(item.kind),
                                      size: 18,
                                      color: scheme.primary,
                                    )
                                  : null,
                            ),
                            title: Text(
                              item.title,
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: item.isRead
                                    ? FontWeight.w500
                                    : FontWeight.w700,
                              ),
                            ),
                            subtitle: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (item.body.trim().isNotEmpty) ...[
                                  const SizedBox(height: 3),
                                  Text(
                                    item.body,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: scheme.onSurfaceVariant,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 4),
                                Text(
                                  timeago.format(item.createdAt),
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: scheme.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                            trailing: !item.isRead
                                ? Container(
                                    width: 8,
                                    height: 8,
                                    decoration: BoxDecoration(
                                      color: scheme.primary,
                                      shape: BoxShape.circle,
                                    ),
                                  )
                                : null,
                          ),
                        );
                      },
                    );
                  },
                ),
    );
  }
}
