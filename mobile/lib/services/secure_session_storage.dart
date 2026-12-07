import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Persists Supabase auth tokens inside encrypted platform storage
/// (Keychain on iOS, EncryptedSharedPreferences on Android).
class SecureSessionStorage extends LocalStorage {
  SecureSessionStorage({FlutterSecureStorage? storage})
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
              iOptions: IOSOptions(
                accessibility: KeychainAccessibility.first_unlock_this_device,
              ),
            );

  static const String _persistSessionKey = 'artelia_supabase_session';
  final FlutterSecureStorage _storage;

  @override
  Future<void> initialize() async {
    // No upfront setup required for FlutterSecureStorage.
  }

  @override
  Future<String?> accessToken() async {
    return _storage.read(key: _persistSessionKey);
  }

  @override
  Future<bool> hasAccessToken() async {
    final value = await _storage.read(key: _persistSessionKey);
    return value != null && value.isNotEmpty;
  }

  @override
  Future<void> persistSession(String persistSessionString) async {
    await _storage.write(
      key: _persistSessionKey,
      value: persistSessionString,
    );
  }

  @override
  Future<void> removePersistedSession() async {
    await _storage.delete(key: _persistSessionKey);
  }
}
