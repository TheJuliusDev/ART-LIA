import 'profile.dart';

class AppNotification {
  const AppNotification({
    required this.id,
    required this.recipientId,
    this.actorId,
    this.actor,
    required this.kind,
    required this.title,
    this.body = '',
    this.entityId,
    this.entityType = '',
    this.isRead = false,
    required this.createdAt,
  });

  final String id;
  final String recipientId;
  final String? actorId;
  final Profile? actor;
  final String kind; // follow, like, comment, reply, message, collaboration
  final String title;
  final String body;
  final String? entityId;
  final String entityType;
  final bool isRead;
  final DateTime createdAt;

  AppNotification copyWith({bool? isRead}) {
    return AppNotification(
      id: id,
      recipientId: recipientId,
      actorId: actorId,
      actor: actor,
      kind: kind,
      title: title,
      body: body,
      entityId: entityId,
      entityType: entityType,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
    );
  }

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    final actorMap = json['actor'];
    return AppNotification(
      id: (json['id'] ?? '').toString(),
      recipientId: (json['recipient_id'] ?? '').toString(),
      actorId: json['actor_id']?.toString(),
      actor:
          actorMap is Map<String, dynamic> ? Profile.fromJson(actorMap) : null,
      kind: (json['kind'] ?? 'like').toString(),
      title: (json['title'] ?? '').toString(),
      body: (json['body'] ?? '').toString(),
      entityId: json['entity_id']?.toString(),
      entityType: (json['entity_type'] ?? '').toString(),
      isRead: json['is_read'] == true,
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
    );
  }
}
