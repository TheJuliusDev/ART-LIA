import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/constants.dart';
import 'supabase_service.dart';

class AuthResult {
  const AuthResult({
    required this.user,
    this.requiresEmailVerification = false,
  });

  final User? user;
  final bool requiresEmailVerification;
}

class AuthService {
  SupabaseClient get _client => SupabaseService.client;

  Stream<AuthState> get onAuthStateChange =>
      SupabaseService.maybeClient?.auth.onAuthStateChange ??
      const Stream.empty();

  Session? get currentSession => SupabaseService.maybeClient?.auth.currentSession;

  User? get currentUser => SupabaseService.maybeClient?.auth.currentUser;

  Future<AuthResult> signInWithEmail({
    required String email,
    required String password,
  }) async {
    final res = await _client.auth.signInWithPassword(
      email: email.trim().toLowerCase(),
      password: password,
    );
    if (res.user != null) {
      await _ensureProfileRow(res.user!);
    }
    return AuthResult(user: res.user);
  }

  Future<AuthResult> signUp({
    required String email,
    required String password,
    required String username,
    required String displayName,
    String location = '',
  }) async {
    final cleanUsername = ArteliaConstants.slugify(username)
        .replaceAll('-', '_')
        .padRight(3, 'a');
    final safeUsername = cleanUsername.length > 32
        ? cleanUsername.substring(0, 32)
        : cleanUsername;
    final cleanDisplayName = displayName.trim().length >= 2
        ? displayName.trim()
        : safeUsername;

    final res = await _client.auth.signUp(
      email: email.trim().toLowerCase(),
      password: password,
      data: {
        'username': safeUsername,
        'display_name': cleanDisplayName,
        'location': location.trim(),
      },
    );

    if (res.user != null && res.session != null) {
      await _ensureProfileRow(
        res.user!,
        username: safeUsername,
        displayName: cleanDisplayName,
        location: location.trim(),
      );
      return AuthResult(user: res.user);
    }

    return AuthResult(
      user: res.user,
      requiresEmailVerification: res.session == null,
    );
  }

  Future<void> resetPassword(String email) async {
    await _client.auth.resetPasswordForEmail(email.trim().toLowerCase());
  }

  Future<void> signOut() async {
    await _client.auth.signOut();
  }

  Future<void> _ensureProfileRow(
    User user, {
    String? username,
    String? displayName,
    String location = '',
  }) async {
    final existing = await _client
        .from('profiles')
        .select('id')
        .eq('id', user.id)
        .maybeSingle();

    if (existing != null) return;

    final meta = user.userMetadata ?? const <String, dynamic>{};
    final emailPrefix = (user.email ?? 'creator').split('@').first;
    final baseSlug = ArteliaConstants.slugify(
      username ?? meta['username']?.toString() ?? emailPrefix,
    ).replaceAll('-', '_');
    final candidateUsername =
        (baseSlug.length >= 3 ? baseSlug : '${baseSlug}art')
            .substring(0, (baseSlug.length >= 3 ? baseSlug : '${baseSlug}art').length.clamp(3, 24));
    final resolvedDisplay = (displayName ??
            meta['display_name']?.toString() ??
            emailPrefix)
        .trim();

    await _client.from('profiles').insert({
      'id': user.id,
      'username': candidateUsername,
      'display_name': resolvedDisplay.length >= 2 ? resolvedDisplay : 'Creator',
      'location': location.isNotEmpty
          ? location
          : (meta['location']?.toString() ?? ''),
      'availability_status': 'open_to_commissions',
    });
  }
}
