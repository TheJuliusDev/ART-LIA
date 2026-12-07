import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/notification_item.dart';
import '../services/supabase_service.dart';
import 'auth_provider.dart';

final notificationsStreamProvider =
    StreamProvider<List<AppNotification>>((ref) {
  final user = ref.watch(authControllerProvider.select((s) => s.user));
  if (user == null || !SupabaseService.isConfigured) {
    return Stream.value(const []);
  }
  return ref.read(notificationServiceProvider).streamNotifications(user.id);
});

final unreadNotificationsCountProvider = Provider<int>((ref) {
  final asyncList = ref.watch(notificationsStreamProvider);
  return asyncList.maybeWhen(
    data: (list) => list.where((n) => !n.isRead).length,
    orElse: () => 0,
  );
});
