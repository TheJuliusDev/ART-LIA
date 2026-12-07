import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/result.dart';
import '../models/profile.dart';
import '../services/artwork_service.dart';
import '../services/auth_service.dart';
import '../services/community_service.dart';
import '../services/messaging_service.dart';
import '../services/notification_service.dart';
import '../services/profile_service.dart';
import '../services/supabase_service.dart';

final authServiceProvider = Provider<AuthService>((_) => AuthService());
final profileServiceProvider =
    Provider<ProfileService>((_) => ProfileService());
final artworkServiceProvider =
    Provider<ArtworkService>((_) => ArtworkService());
final communityServiceProvider =
    Provider<CommunityService>((_) => CommunityService());
final messagingServiceProvider =
    Provider<MessagingService>((_) => MessagingService());
final notificationServiceProvider =
    Provider<NotificationService>((_) => NotificationService());

final catalogsProvider = FutureProvider<ArteliaCatalogBundle?>((ref) async {
  if (!SupabaseService.isConfigured) return null;
  return ref.read(profileServiceProvider).fetchCatalogs();
});

class AuthControllerState {
  const AuthControllerState({
    this.isBusy = false,
    this.user,
    this.profile,
    this.followingIds = const {},
    this.blockedIds = const {},
    this.errorMessage,
  });

  final bool isBusy;
  final User? user;
  final Profile? profile;
  final Set<String> followingIds;
  final Set<String> blockedIds;
  final String? errorMessage;

  bool get isAuthenticated => user != null;

  AuthControllerState copyWith({
    bool? isBusy,
    User? user,
    Profile? profile,
    Set<String>? followingIds,
    Set<String>? blockedIds,
    String? errorMessage,
    bool clearUser = false,
    bool clearError = false,
  }) {
    return AuthControllerState(
      isBusy: isBusy ?? this.isBusy,
      user: clearUser ? null : (user ?? this.user),
      profile: clearUser ? null : (profile ?? this.profile),
      followingIds: clearUser ? const {} : (followingIds ?? this.followingIds),
      blockedIds: clearUser ? const {} : (blockedIds ?? this.blockedIds),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class AuthController extends StateNotifier<AuthControllerState> {
  AuthController(this._authService, this._profileService)
      : super(AuthControllerState(user: _authService.currentUser)) {
    _sub = _authService.onAuthStateChange.listen((authState) {
      final u = authState.session?.user;
      if (u == null) {
        state = const AuthControllerState();
      } else {
        _hydrateCurrentUser(u);
      }
    });
    if (_authService.currentUser != null && SupabaseService.isConfigured) {
      _hydrateCurrentUser(_authService.currentUser!);
    }
  }

  final AuthService _authService;
  final ProfileService _profileService;
  StreamSubscription<AuthState>? _sub;

  Future<void> _hydrateCurrentUser(User user) async {
    try {
      final results = await Future.wait([
        _profileService.fetchProfileById(user.id),
        _profileService.fetchFollowingIds(user.id),
        _profileService.fetchBlockedIds(user.id),
      ]);
      state = state.copyWith(
        user: user,
        profile: results[0] as Profile?,
        followingIds: results[1] as Set<String>,
        blockedIds: results[2] as Set<String>,
        clearError: true,
      );
    } catch (err) {
      state = state.copyWith(
        user: user,
        errorMessage: friendlyErrorMessage(err),
      );
    }
  }

  Future<void> refreshProfile() async {
    final user = state.user;
    if (user == null) return;
    await _hydrateCurrentUser(user);
  }

  Future<bool> signIn(String email, String password) async {
    state = state.copyWith(isBusy: true, clearError: true);
    try {
      final res = await _authService.signInWithEmail(
        email: email,
        password: password,
      );
      if (res.user != null) {
        await _hydrateCurrentUser(res.user!);
      }
      state = state.copyWith(isBusy: false);
      return true;
    } catch (err) {
      state = state.copyWith(
        isBusy: false,
        errorMessage: friendlyErrorMessage(err),
      );
      return false;
    }
  }

  Future<AuthResult?> signUp({
    required String email,
    required String password,
    required String username,
    required String displayName,
    String location = '',
  }) async {
    state = state.copyWith(isBusy: true, clearError: true);
    try {
      final res = await _authService.signUp(
        email: email,
        password: password,
        username: username,
        displayName: displayName,
        location: location,
      );
      if (res.user != null && !res.requiresEmailVerification) {
        await _hydrateCurrentUser(res.user!);
      }
      state = state.copyWith(isBusy: false);
      return res;
    } catch (err) {
      state = state.copyWith(
        isBusy: false,
        errorMessage: friendlyErrorMessage(err),
      );
      return null;
    }
  }

  Future<bool> resetPassword(String email) async {
    state = state.copyWith(isBusy: true, clearError: true);
    try {
      await _authService.resetPassword(email);
      state = state.copyWith(isBusy: false);
      return true;
    } catch (err) {
      state = state.copyWith(
        isBusy: false,
        errorMessage: friendlyErrorMessage(err),
      );
      return false;
    }
  }

  Future<void> signOut() async {
    state = state.copyWith(isBusy: true, clearError: true);
    try {
      await _authService.signOut();
    } finally {
      state = const AuthControllerState();
    }
  }

  Future<bool> toggleFollow(String targetProfileId) async {
    final user = state.user;
    if (user == null) return false;
    final wasFollowing = state.followingIds.contains(targetProfileId);
    final optimistic = Set<String>.from(state.followingIds);
    if (wasFollowing) {
      optimistic.remove(targetProfileId);
    } else {
      optimistic.add(targetProfileId);
    }
    state = state.copyWith(followingIds: optimistic);
    try {
      await _profileService.toggleFollow(user.id, targetProfileId);
      return !wasFollowing;
    } catch (_) {
      state = state.copyWith(
        followingIds: state.followingIds.toSet()
          ..addAll(wasFollowing ? [targetProfileId] : [])
          ..removeAll(wasFollowing ? [] : [targetProfileId]),
      );
      rethrow;
    }
  }

  Future<bool> toggleBlock(String targetProfileId) async {
    final user = state.user;
    if (user == null) return false;
    final blocked = await _profileService.toggleBlock(user.id, targetProfileId);
    final next = Set<String>.from(state.blockedIds);
    if (blocked) {
      next.add(targetProfileId);
    } else {
      next.remove(targetProfileId);
    }
    state = state.copyWith(blockedIds: next);
    return blocked;
  }

  void setLocalProfile(Profile updated) {
    state = state.copyWith(profile: updated);
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }
}

final authControllerProvider =
    StateNotifierProvider<AuthController, AuthControllerState>((ref) {
  return AuthController(
    ref.read(authServiceProvider),
    ref.read(profileServiceProvider),
  );
});
