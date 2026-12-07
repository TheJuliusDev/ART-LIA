import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/artwork.dart';
import '../models/profile.dart';
import '../services/supabase_service.dart';
import 'auth_provider.dart';

class ViewedProfileBundle {
  const ViewedProfileBundle({
    required this.profile,
    required this.artworks,
  });

  final Profile profile;
  final List<Artwork> artworks;
}

final profileBundleProvider =
    FutureProvider.family<ViewedProfileBundle?, String>((ref, profileId) async {
  if (!SupabaseService.isConfigured) return null;
  final currentUserId = ref.watch(authControllerProvider.select((s) => s.user?.id));
  final results = await Future.wait([
    ref.read(profileServiceProvider).fetchProfileById(profileId),
    ref.read(artworkServiceProvider).fetchArtworksByArtist(
          profileId,
          currentUserId: currentUserId,
        ),
  ]);
  final profile = results[0] as Profile?;
  if (profile == null) return null;
  return ViewedProfileBundle(
    profile: profile,
    artworks: results[1] as List<Artwork>,
  );
});
