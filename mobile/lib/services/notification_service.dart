import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/notification_item.dart';
import '../models/profile.dart';
import 'supabase_service.dart';

class NotificationService {
  SupabaseClient get _client => SupabaseService.client;

  Future<List<AppNotification>> fetchNotifications(String recipientId) async {
    final rows = await _client
        .from('notifications')
        .select('*, actor:profiles!notifications_actor_id_fkey(*)')
        .eq('recipient_id', recipientId)
        .order('created_at', ascending: false)
        .limit(50);

    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map(AppNotification.fromJson)
        .toList();
  }

  Stream<List<AppNotification>> streamNotifications(String recipientId) {
    return _client
        .from('notifications')
        .stream(primaryKey: ['id'])
        .eq('recipient_id', recipientId)
        .order('created_at', ascending: false)
        .limit(50)
        .asyncMap((rows) async {
          final actorIds = rows
              .map((r) => r['actor_id']?.toString())
              .whereType<String>()
              .where((id) => id.isNotEmpty)
              .toSet()
              .toList();

          final actorMap = <String, Profile>{};
          if (actorIds.isNotEmpty) {
            final actors = await _client
                .from('profiles')
                .select('*')
                .inFilter('id', actorIds);
            for (final a
                in (actors as List).whereType<Map<String, dynamic>>()) {
              actorMap[a['id'].toString()] = Profile.fromJson(a);
            }
          }

          return rows.map((row) {
            final base = AppNotification.fromJson(row);
            final actor =
                base.actorId != null ? actorMap[base.actorId!] : null;
            return AppNotification(
              id: base.id,
              recipientId: base.recipientId,
              actorId: base.actorId,
              actor: actor,
              kind: base.kind,
              title: base.title,
              body: base.body,
              entityId: base.entityId,
              entityType: base.entityType,
              isRead: base.isRead,
              createdAt: base.createdAt,
            );
          }).toList();
        });
  }

  Future<void> markAsRead(String notificationId, String recipientId) async {
    await _client
        .from('notifications')
        .update({'is_read': true})
        .eq('id', notificationId)
        .eq('recipient_id', recipientId);
  }

  Future<void> markAllAsRead(String recipientId) async {
    await _client
        .from('notifications')
        .update({'is_read': true})
        .eq('recipient_id', recipientId)
        .eq('is_read', false);
  }
}
