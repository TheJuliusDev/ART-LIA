import 'profile.dart';

class Message {
  const Message({
    required this.id,
    required this.conversationId,
    required this.senderId,
    required this.body,
    this.sharedArtworkId,
    this.messageKind = 'text',
    required this.createdAt,
  });

  final String id;
  final String conversationId;
  final String senderId;
  final String body;
  final String? sharedArtworkId;
  final String messageKind;
  final DateTime createdAt;

  factory Message.fromJson(Map<String, dynamic> json) {
    return Message(
      id: (json['id'] ?? '').toString(),
      conversationId: (json['conversation_id'] ?? '').toString(),
      senderId: (json['sender_id'] ?? '').toString(),
      body: (json['body'] ?? '').toString(),
      sharedArtworkId: json['shared_artwork_id']?.toString(),
      messageKind: (json['message_kind'] ?? 'text').toString(),
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
    );
  }
}

class Conversation {
  const Conversation({
    required this.id,
    required this.participantA,
    required this.participantB,
    this.otherParticipant,
    this.isRequest = false,
    this.acceptedByRecipient = true,
    required this.lastMessageAt,
    this.lastMessage,
    this.hasUnread = false,
  });

  final String id;
  final String participantA;
  final String participantB;
  final Profile? otherParticipant;
  final bool isRequest;
  final bool acceptedByRecipient;
  final DateTime lastMessageAt;
  final Message? lastMessage;
  final bool hasUnread;

  String otherUserId(String currentUserId) =>
      participantA == currentUserId ? participantB : participantA;

  factory Conversation.fromJson(
    Map<String, dynamic> json, {
    required String currentUserId,
    Profile? otherParticipant,
    Message? lastMessage,
    bool hasUnread = false,
  }) {
    return Conversation(
      id: (json['id'] ?? '').toString(),
      participantA: (json['participant_a'] ?? '').toString(),
      participantB: (json['participant_b'] ?? '').toString(),
      otherParticipant: otherParticipant,
      isRequest: json['is_request'] == true,
      acceptedByRecipient: json['accepted_by_recipient'] != false,
      lastMessageAt:
          DateTime.tryParse((json['last_message_at'] ?? '').toString()) ??
              DateTime.now(),
      lastMessage: lastMessage,
      hasUnread: hasUnread,
    );
  }
}
