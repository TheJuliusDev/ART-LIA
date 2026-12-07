import 'dart:typed_data';
import 'package:path/path.dart' as p;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/constants.dart';
import '../models/artwork.dart';
import 'supabase_service.dart';

enum ArtworkSortMode { newest, appreciated, title }

class ArtworkService {
  SupabaseClient get _client => SupabaseService.client;

  static const String _artworkSelect = '''
    *,
    discipline:disciplines(*),
    artist:profiles(*),
    media:artwork_media(*),
    artwork_categories(sort_order, category:categories(*)),
    artwork_tags(tag:tags(*)),
    artwork_tools(tool:tools(*)),
    artwork_likes(profile_id),
    comments(count)
  ''';

  Future<List<Artwork>> fetchDiscoverFeed({
    int page = 0,
    int pageSize = ArteliaConstants.pageSize,
    String disciplineSlug = 'all',
    ArtworkSortMode sortMode = ArtworkSortMode.newest,
    String searchQuery = '',
    String? currentUserId,
  }) async {
    final from = page * pageSize;
    final to = from + pageSize - 1;

    Set<String> likedIds = const {};
    Set<String> savedIds = const {};
    if (currentUserId != null) {
      final results = await Future.wait([
        fetchLikedArtworkIds(currentUserId),
        fetchSavedArtworkIds(currentUserId),
      ]);
      likedIds = results[0];
      savedIds = results[1];
    }

    var query = _client
        .from('artworks')
        .select(_artworkSelect)
        .eq('visibility', 'public');

    if (searchQuery.trim().isNotEmpty) {
      final q = searchQuery.trim();
      query = query.or('title.ilike.%$q%,description.ilike.%$q%');
    }

    final orderCol = sortMode == ArtworkSortMode.title ? 'title' : 'created_at';
    final ascending = sortMode == ArtworkSortMode.title;

    final rawRows = await query
        .order(orderCol, ascending: ascending)
        .range(from, to);

    var artworks = (rawRows as List)
        .whereType<Map<String, dynamic>>()
        .map(
          (row) => Artwork.fromJson(
            row,
            likedArtworkIds: likedIds,
            savedArtworkIds: savedIds,
          ),
        )
        .toList();

    if (disciplineSlug != 'all') {
      artworks = artworks.where((a) {
        if (a.disciplineSlug == disciplineSlug) return true;
        if (a.categories.contains(disciplineSlug)) return true;
        return a.categoryItems.any((c) => c.slug == disciplineSlug);
      }).toList();
    }

    if (sortMode == ArtworkSortMode.appreciated) {
      artworks.sort((a, b) => b.likeCount.compareTo(a.likeCount));
    }

    return artworks;
  }

  Future<List<Artwork>> fetchArtworksByArtist(
    String artistId, {
    String? currentUserId,
  }) async {
    Set<String> likedIds = const {};
    Set<String> savedIds = const {};
    if (currentUserId != null) {
      final results = await Future.wait([
        fetchLikedArtworkIds(currentUserId),
        fetchSavedArtworkIds(currentUserId),
      ]);
      likedIds = results[0];
      savedIds = results[1];
    }

    var query = _client
        .from('artworks')
        .select(_artworkSelect)
        .eq('artist_id', artistId);

    if (currentUserId != artistId) {
      query = query.eq('visibility', 'public');
    }

    final rows = await query.order('created_at', ascending: false);
    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map(
          (row) => Artwork.fromJson(
            row,
            likedArtworkIds: likedIds,
            savedArtworkIds: savedIds,
          ),
        )
        .toList();
  }

  Future<Artwork?> fetchArtworkById(
    String artworkId, {
    String? currentUserId,
  }) async {
    Set<String> likedIds = const {};
    Set<String> savedIds = const {};
    if (currentUserId != null) {
      final results = await Future.wait([
        fetchLikedArtworkIds(currentUserId),
        fetchSavedArtworkIds(currentUserId),
      ]);
      likedIds = results[0];
      savedIds = results[1];
    }

    final row = await _client
        .from('artworks')
        .select(_artworkSelect)
        .eq('id', artworkId)
        .maybeSingle();

    if (row == null) return null;
    return Artwork.fromJson(
      row,
      likedArtworkIds: likedIds,
      savedArtworkIds: savedIds,
    );
  }

  Future<Set<String>> fetchLikedArtworkIds(String profileId) async {
    final rows = await _client
        .from('artwork_likes')
        .select('artwork_id')
        .eq('profile_id', profileId);
    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map((r) => r['artwork_id'].toString())
        .toSet();
  }

  Future<bool> toggleLike(String artworkId, String profileId) async {
    final existing = await _client
        .from('artwork_likes')
        .select('artwork_id')
        .eq('artwork_id', artworkId)
        .eq('profile_id', profileId)
        .maybeSingle();

    if (existing != null) {
      await _client
          .from('artwork_likes')
          .delete()
          .eq('artwork_id', artworkId)
          .eq('profile_id', profileId);
      return false;
    } else {
      await _client.from('artwork_likes').insert({
        'artwork_id': artworkId,
        'profile_id': profileId,
      });
      return true;
    }
  }

  Future<List<ArtCollection>> fetchUserCollections(String userId) async {
    final rows = await _client
        .from('collections')
        .select('*, collection_items(artwork_id)')
        .eq('curator_id', userId)
        .order('created_at', ascending: false);

    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map(ArtCollection.fromJson)
        .toList();
  }

  Future<Set<String>> fetchSavedArtworkIds(String userId) async {
    final collections = await fetchUserCollections(userId);
    return collections.expand((c) => c.artworkIds).toSet();
  }

  Future<bool> toggleQuickBookmark(String userId, String artworkId) async {
    final collections = await fetchUserCollections(userId);
    ArtCollection? savedCol;
    for (final col in collections) {
      if (col.title.toLowerCase() == 'saved works') {
        savedCol = col;
        break;
      }
    }
    savedCol ??= await createCollection(
      curatorId: userId,
      title: 'Saved Works',
      description: 'Personal saved creative works across ARTÉLIA.',
      isPublic: false,
    );

    return toggleCollectionItem(savedCol.id, artworkId);
  }

  Future<ArtCollection> createCollection({
    required String curatorId,
    required String title,
    String description = '',
    bool isPublic = true,
    String? initialArtworkId,
  }) async {
    final inserted = await _client
        .from('collections')
        .insert({
          'curator_id': curatorId,
          'title': title.trim(),
          'description': description.trim(),
          'is_public': isPublic,
        })
        .select('*, collection_items(artwork_id)')
        .single();

    final collection = ArtCollection.fromJson(inserted);
    if (initialArtworkId != null && initialArtworkId.isNotEmpty) {
      await toggleCollectionItem(collection.id, initialArtworkId);
    }
    return collection;
  }

  Future<bool> toggleCollectionItem(
    String collectionId,
    String artworkId,
  ) async {
    final existing = await _client
        .from('collection_items')
        .select('collection_id')
        .eq('collection_id', collectionId)
        .eq('artwork_id', artworkId)
        .maybeSingle();

    if (existing != null) {
      await _client
          .from('collection_items')
          .delete()
          .eq('collection_id', collectionId)
          .eq('artwork_id', artworkId);
      return false;
    } else {
      await _client.from('collection_items').insert({
        'collection_id': collectionId,
        'artwork_id': artworkId,
      });
      return true;
    }
  }

  Future<List<ArtworkComment>> fetchComments(String artworkId) async {
    final rows = await _client
        .from('comments')
        .select('*, author:profiles(*)')
        .eq('artwork_id', artworkId)
        .order('created_at', ascending: false);

    return (rows as List)
        .whereType<Map<String, dynamic>>()
        .map(ArtworkComment.fromJson)
        .toList();
  }

  Future<ArtworkComment> addComment({
    required String artworkId,
    required String authorId,
    required String body,
    bool isCritique = false,
  }) async {
    final inserted = await _client
        .from('comments')
        .insert({
          'artwork_id': artworkId,
          'author_id': authorId,
          'body': body.trim(),
          'is_critique': isCritique,
        })
        .select('*, author:profiles(*)')
        .single();

    return ArtworkComment.fromJson(inserted);
  }

  Future<String> uploadMediaBytes({
    required String userId,
    required Uint8List bytes,
    required String fileName,
    required String mimeType,
    String folder = 'works',
    void Function(double progress)? onProgress,
  }) async {
    if (bytes.isEmpty || bytes.length > ArteliaConstants.maxUploadBytes) {
      throw Exception('File must be between 1 byte and 10 MB.');
    }

    onProgress?.call(0.15);
    final bucket = SupabaseService.config.storageBucket;
    final cleanExt = p.extension(fileName).replaceAll(RegExp(r'[^a-zA-Z0-9.]'), '');
    final ext = cleanExt.isNotEmpty ? cleanExt : _extensionForMime(mimeType);
    final stamp = DateTime.now().microsecondsSinceEpoch;
    final objectPath = '$userId/$folder/${stamp}_${bytes.length}$ext';

    onProgress?.call(0.45);
    await _client.storage.from(bucket).uploadBinary(
          objectPath,
          bytes,
          fileOptions: FileOptions(
            contentType: mimeType,
            cacheControl: '31536000',
            upsert: false,
          ),
        );

    onProgress?.call(0.95);
    return _client.storage.from(bucket).getPublicUrl(objectPath);
  }

  Future<Artwork> publishArtwork({
    required String artistId,
    required String title,
    required String description,
    required String processNotes,
    required List<String> categoryNames,
    required List<String> tagNames,
    required String mediaUrl,
    required String mimeType,
    required String aspectRatio,
    required String mediumType,
    required String visibility,
    String fileName = '',
    int? fileSizeBytes,
    int? width,
    int? height,
  }) async {
    if (title.trim().length < 2) {
      throw Exception('Please enter a title of at least 2 characters.');
    }
    if (categoryNames.isEmpty) {
      throw Exception('Select or add at least one category.');
    }

    final resolvedCategoryIds = <String>[];
    String? primaryDisciplineId;

    for (final rawCat in categoryNames) {
      final cleanName = ArteliaConstants.normalizeLabel(rawCat);
      final slug = ArteliaConstants.slugify(cleanName);
      if (slug.isEmpty) continue;

      var catRow = await _client
          .from('categories')
          .select('id, slug')
          .or('slug.eq.$slug,name.ilike.$cleanName')
          .maybeSingle();

      catRow ??= await _client
          .from('categories')
          .insert({
            'slug': slug,
            'name': cleanName,
            'description': 'Custom creative category.',
            'is_custom': true,
            'created_by': artistId,
          })
          .select('id, slug')
          .single();

      resolvedCategoryIds.add(catRow['id'].toString());

      if (primaryDisciplineId == null) {
        final discRow = await _client
            .from('disciplines')
            .select('id')
            .eq('slug', catRow['slug'].toString())
            .maybeSingle();
        if (discRow != null) {
          primaryDisciplineId = discRow['id'].toString();
        }
      }
    }

    if (primaryDisciplineId == null) {
      final fallbackDisc = await _client
          .from('disciplines')
          .select('id')
          .eq('slug', 'other')
          .maybeSingle();
      if (fallbackDisc != null) {
        primaryDisciplineId = fallbackDisc['id'].toString();
      } else {
        final anyDisc = await _client
            .from('disciplines')
            .select('id')
            .limit(1)
            .single();
        primaryDisciplineId = anyDisc['id'].toString();
      }
    }

    final cleanTags = tagNames
        .map((t) => ArteliaConstants.normalizeLabel(t).replaceFirst('#', ''))
        .where((t) => t.isNotEmpty)
        .toSet()
        .toList();

    final insertedArt = await _client
        .from('artworks')
        .insert({
          'artist_id': artistId,
          'discipline_id': primaryDisciplineId,
          'title': title.trim(),
          'description': description.trim(),
          'process_notes': processNotes.trim(),
          'medium_type': mediumType,
          'year_created': DateTime.now().year,
          'tags': cleanTags,
          'visibility': visibility,
          'ownership_declared': true,
        })
        .select('id')
        .single();

    final artworkId = insertedArt['id'].toString();

    await _client.from('artwork_media').insert({
      'artwork_id': artworkId,
      'media_url': mediaUrl,
      'mime_type': mimeType,
      'aspect_ratio': aspectRatio,
      'file_name': fileName,
      'file_size_bytes': fileSizeBytes,
      'width': width,
      'height': height,
      'sort_order': 0,
    });

    if (resolvedCategoryIds.isNotEmpty) {
      await _client.from('artwork_categories').insert([
        for (var i = 0; i < resolvedCategoryIds.length; i++)
          {
            'artwork_id': artworkId,
            'category_id': resolvedCategoryIds[i],
            'sort_order': i,
          },
      ]);
    }

    for (final tagName in cleanTags) {
      final slug = ArteliaConstants.slugify(tagName);
      if (slug.isEmpty) continue;
      var tagRow = await _client
          .from('tags')
          .select('id')
          .eq('slug', slug)
          .maybeSingle();
      tagRow ??= await _client
          .from('tags')
          .insert({
            'slug': slug,
            'name': tagName.toLowerCase(),
            'is_custom': true,
            'created_by': artistId,
          })
          .select('id')
          .single();
      await _client.from('artwork_tags').upsert({
        'artwork_id': artworkId,
        'tag_id': tagRow['id'].toString(),
      });
    }

    final hydrated = await fetchArtworkById(artworkId, currentUserId: artistId);
    if (hydrated == null) {
      throw Exception('Published work could not be loaded.');
    }
    return hydrated;
  }

  Future<void> deleteArtwork(String artworkId, String artistId) async {
    await _client
        .from('artworks')
        .delete()
        .eq('id', artworkId)
        .eq('artist_id', artistId);
  }

  String _extensionForMime(String mimeType) {
    switch (mimeType) {
      case 'image/png':
        return '.png';
      case 'image/webp':
        return '.webp';
      case 'image/gif':
        return '.gif';
      case 'video/mp4':
        return '.mp4';
      case 'video/webm':
        return '.webm';
      case 'audio/mpeg':
        return '.mp3';
      case 'audio/wav':
        return '.wav';
      default:
        return '.jpg';
    }
  }
}
