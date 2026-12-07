import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/app_config.dart';
import 'secure_session_storage.dart';

class SupabaseService {
  SupabaseService._();

  static bool _initialized = false;
  static late AppConfig _config;

  static AppConfig get config => _config;
  static bool get isConfigured => _initialized && _config.isSupabaseConfigured;

  static Future<void> initialize(AppConfig config) async {
    _config = config;
    if (!config.isSupabaseConfigured) {
      _initialized = false;
      return;
    }

    await Supabase.initialize(
      url: config.supabaseUrl,
      anonKey: config.supabaseAnonKey,
      authOptions: FlutterAuthClientOptions(
        authFlowType: AuthFlowType.pkce,
        localStorage: SecureSessionStorage(),
      ),
      realtimeClientOptions: const RealtimeClientOptions(
        eventsPerSecond: 10,
      ),
    );
    _initialized = true;
  }

  static SupabaseClient? get maybeClient =>
      isConfigured ? Supabase.instance.client : null;

  static SupabaseClient get client {
    if (!isConfigured) {
      throw StateError(
        'Supabase is not configured. Supply SUPABASE_URL and SUPABASE_ANON_KEY.',
      );
    }
    return Supabase.instance.client;
  }

  static User? get currentUser => maybeClient?.auth.currentUser;
  static String? get currentUserId => currentUser?.id;
}
