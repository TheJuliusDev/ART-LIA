import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/messaging.dart';
import '../services/supabase_service.dart';
import 'auth_provider.dart';

final conversationsProvider = FutureProvider<List<Conversation>>((ref) async {
  final user = ref.watch(authControllerProvider.select((s) => s.user));
  if (user == null || !SupabaseService.isConfigured) return const [];
  return ref.read(messagingServiceProvider).fetchConversations(user.id);
});

final unreadMessagesCountProvider = Provider<int>((ref) {
  final convsAsync = ref.watch(conversationsProvider);
  return convsAsync.maybeWhen(
    data: (list) => list.where((c) => c.hasUnread).length,
    orElse: () => 0,
  );
});

final chatMessagesStreamProvider =
    StreamProvider.family<List<Message>, String>((ref, conversationId) {
  if (!SupabaseService.isConfigured) return const Stream.empty();
  return ref.read(messagingServiceProvider).streamMessages(conversationId);
});
