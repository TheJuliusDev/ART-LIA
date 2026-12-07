import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/messaging.dart';
import '../models/profile.dart';
import 'supabase_service.dart';

class MessagingService {
  SupabaseClient get _client => SupabaseService.client;

  Future<List<Conversation>> fetchConversations(String currentUserId) async {
    final rows = await _client
        .from('conversations')
        .select('*')
        .or('participant_a.eq.$currentUserId,participant_b.eq.$currentUserId')
        .order('last_message_at', ascending: false);

    final rawConvs = (rows as List).whereType<Map<String, dynamic>>().toList();
    if (rawConvs.isEmpty) return [];

    final otherUserIds = <String>{};
    final convIds = <String>[];
    for (final c in rawConvs) {
      final a = c['participant_a']?.toString() ?? '';
      final b = c['participant_b']?.toString() ?? '';
      final other = a == currentUserId ? b : a;
      if (other.isNotEmpty) otherUserIds.add(other);
      final cid = c['id']?.toString() ?? '';
      if (cid.isNotEmpty) convIds.add(cid);
    }

    final profileRows = await _client
        .from('profiles')
        .select('*')
        .inFilter('id', otherUserIds.toList());
    final profilesById = {
      for (final row in (profileRows as List).whereType<Map<String, dynamic>>())
        row['id'].toString(): Profile.fromJson(row),
    };

    final msgRows = await _client
        .from('messages')
        .select('*')
        .inFilter('conversation_id', convIds)
        .order('created_at', ascending: false);

    final latestByConv = <String, Message>{};
    for (final row in (msgRows as List).whereType<Map<String, dynamic>>()) {
      final msg = Message.fromJson(row);
      latestByConv.putIfAbsent(msg.conversationId, () => msg);
    }

    return rawConvs.map((row) {
      final id = row['id'].toString();
      final a = row['participant_a'].toString();
      final b = row['participant_b'].toString();
      final otherId = a == currentUserId ? b : a;
      final isRequest = row['is_request'] == true;
      final accepted = row['accepted_by_recipient'] != false;
      final lastMsg = latestByConv[id];
      final hasUnread = (isRequest && !accepted && b == currentUserId) ||
          (lastMsg != null && lastMsg.senderId != currentUserId);

      return Conversation.fromJson(
        row,
        currentUserId: currentUserId,
        otherParticipant: profilesById[otherId],
        lastMessage: lastMsg,
        hasUnread: hasUnread,
      );
    }).toList();
  }

  Future<Conversation> openOrCreateConversation({
    required String currentUserId,
    required String recipientId,
  }) async {
    if (currentUserId == recipientId) {
      throw Exception('You cannot message yourself.');
    }

    final existing = await _client
        .from('conversations')
        .select('*')
        .or(
          'and(participant_a.eq.$currentUserId,participant_b.eq.$recipientId),'
          'and(participant_a.eq.$recipientId,participant_b.eq.$currentUserId)',
        )
        .maybeSingle();

    final otherRow = await _client
        .from('profiles')
        .select('*')
        .eq('id', recipientId)
        .maybeSingle();
    final otherProfile =
        otherRow != null ? Profile.fromJson(otherRow) : null;

    if (existing != null) {
      return Conversation.fromJson(
        existing,
        currentUserId: currentUserId,
        otherParticipant: otherProfile,
      );
    }

    final followRow = await _client
        .from('follows')
        .select('follower_id')
        .eq('follower_id', recipientId)
        .eq('following_id', currentUserId)
        .maybeSingle();
    final isRequest = followRow == null;

    final inserted = await _client
        .from('conversations')
        .insert({
          'participant_a': currentUserId,
          'participant_b': recipientId,
          'is_request': isRequest,
          'accepted_by_recipient': !isRequest,
        })
        .select('*')
        .single();

    return Conversation.fromJson(
      inserted,
      currentUserId: currentUserId,
      otherParticipant: otherProfile,
    );
  }

  Future<void> acceptRequest(String conversationId) async {
    await _client.from('conversations').update({
      'is_request': false,
      'accepted_by_recipient': true,
    }).eq('id', conversationId);
  }

  Future<List<Message>> fetchMessages(String conversationId) async {
    final rows = await _client
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', ascending: true);

    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map(Message.fromJson)
        .toList();
  }

  Stream<List<Message>> streamMessages(String conversationId) {
    return _client
        .from('messages')
        .stream(primaryKey: ['id'])
        .eq('conversation_id', conversationId)
        .order('created_at', ascending: true)
        .map((rows) => rows.map(Message.fromJson).toList());
  }

  Future<Message> sendMessage({
    required String conversationId,
    required String senderId,
    required String body,
    String? sharedArtworkId,
    String messageKind = 'text',
  }) async {
    final inserted = await _client
        .from('messages')
        .insert({
          'conversation_id': conversationId,
          'sender_id': senderId,
          'body': body.trim(),
          if (sharedArtworkId != null) 'shared_artwork_id': sharedArtworkId,
          'message_kind': messageKind,
        })
        .select('*')
        .single();

    await _client.from('conversations').update({
      'last_message_at': DateTime.now().toUtc().toIso8601String(),
    }).eq('id', conversationId);

    return Message.fromJson(inserted);
  }
}
