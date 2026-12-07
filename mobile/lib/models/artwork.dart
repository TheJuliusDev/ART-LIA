import 'catalog_option.dart';
import 'profile.dart';

class ArtworkMedia {
  const ArtworkMedia({
    required this.id,
    required this.artworkId,
    required this.mediaUrl,
    this.mimeType = 'image/jpeg',
    this.aspectRatio = '4:3',
    this.caption = '',
    this.fileName = '',
    this.fileSizeBytes,
    this.width,
    this.height,
    this.durationSeconds,
  });

  final String id;
  final String artworkId;
  final String mediaUrl;
  final String mimeType;
  final String aspectRatio;
  final String caption;
  final String fileName;
  final int? fileSizeBytes;
  final int? width;
  final int? height;
  final double? durationSeconds;

  double get numericAspectRatio {
    if (width != null && height != null && height! > 0) {
      return (width! / height!).clamp(0.55, 1.9);
    }
    switch (aspectRatio) {
      case '3:4':
        return 3 / 4;
      case '1:1':
        return 1.0;
      case '16:9':
        return 16 / 9;
      case '4:3':
      default:
        return 4 / 3;
    }
  }

  factory ArtworkMedia.fromJson(Map<String, dynamic> json) {
    return ArtworkMedia(
      id: (json['id'] ?? '').toString(),
      artworkId: (json['artwork_id'] ?? '').toString(),
      mediaUrl: (json['media_url'] ?? '').toString(),
      mimeType: (json['mime_type'] ?? 'image/jpeg').toString(),
      aspectRatio: (json['aspect_ratio'] ?? '4:3').toString(),
      caption: (json['caption'] ?? '').toString(),
      fileName: (json['file_name'] ?? '').toString(),
      fileSizeBytes: (json['file_size_bytes'] as num?)?.toInt(),
      width: (json['width'] as num?)?.toInt(),
      height: (json['height'] as num?)?.toInt(),
      durationSeconds: (json['duration_seconds'] as num?)?.toDouble(),
    );
  }
}

class Artwork {
  const Artwork({
    required this.id,
    required this.artistId,
    this.artist,
    this.disciplineId = '',
    this.disciplineSlug = 'other',
    this.disciplineName,
    this.categories = const [],
    this.categoryItems = const [],
    required this.title,
    this.description = '',
    this.processNotes = '',
    this.mediumType = 'image',
    this.yearCreated = 2026,
    this.tags = const [],
    this.toolsUsed = const [],
    this.visibility = 'public',
    this.isFeatured = false,
    this.isCurated = false,
    this.ownershipDeclared = true,
    this.media = const [],
    this.likeCount = 0,
    this.commentCount = 0,
    this.viewerLiked = false,
    this.viewerSaved = false,
    required this.createdAt,
  });

  final String id;
  final String artistId;
  final Profile? artist;
  final String disciplineId;
  final String disciplineSlug;
  final String? disciplineName;
  final List<String> categories;
  final List<CatalogOption> categoryItems;
  final String title;
  final String description;
  final String processNotes;
  final String mediumType;
  final int yearCreated;
  final List<String> tags;
  final List<String> toolsUsed;
  final String visibility;
  final bool isFeatured;
  final bool isCurated;
  final bool ownershipDeclared;
  final List<ArtworkMedia> media;
  final int likeCount;
  final int commentCount;
  final bool viewerLiked;
  final bool viewerSaved;
  final DateTime createdAt;

  String get categoryDisplayLabel {
    if (categoryItems.isNotEmpty) {
      return categoryItems.map((c) => c.name).join(' · ');
    }
    if (disciplineName != null && disciplineName!.isNotEmpty) {
      return disciplineName!;
    }
    return disciplineSlug.replaceAll('-', ' ');
  }

  Artwork copyWith({
    int? likeCount,
    int? commentCount,
    bool? viewerLiked,
    bool? viewerSaved,
    Profile? artist,
  }) {
    return Artwork(
      id: id,
      artistId: artistId,
      artist: artist ?? this.artist,
      disciplineId: disciplineId,
      disciplineSlug: disciplineSlug,
      disciplineName: disciplineName,
      categories: categories,
      categoryItems: categoryItems,
      title: title,
      description: description,
      processNotes: processNotes,
      mediumType: mediumType,
      yearCreated: yearCreated,
      tags: tags,
      toolsUsed: toolsUsed,
      visibility: visibility,
      isFeatured: isFeatured,
      isCurated: isCurated,
      ownershipDeclared: ownershipDeclared,
      media: media,
      likeCount: likeCount ?? this.likeCount,
      commentCount: commentCount ?? this.commentCount,
      viewerLiked: viewerLiked ?? this.viewerLiked,
      viewerSaved: viewerSaved ?? this.viewerSaved,
      createdAt: createdAt,
    );
  }

  factory Artwork.fromJson(
    Map<String, dynamic> json, {
    Set<String> likedArtworkIds = const {},
    Set<String> savedArtworkIds = const {},
  }) {
    final id = (json['id'] ?? '').toString();
    final discMap = json['discipline'];
    final disciplineSlug = discMap is Map<String, dynamic>
        ? (discMap['slug'] ?? 'other').toString()
        : (json['discipline_slug'] ?? 'other').toString();
    final disciplineName = discMap is Map<String, dynamic>
        ? discMap['name']?.toString()
        : json['discipline_name']?.toString();

    final rawMedia = json['media'] ?? json['artwork_media'];
    final media = rawMedia is List
        ? rawMedia
            .whereType<Map<String, dynamic>>()
            .map(ArtworkMedia.fromJson)
            .toList()
        : const <ArtworkMedia>[];

    final rawCatJoin = json['artwork_categories'];
    final catItems = <CatalogOption>[];
    if (rawCatJoin is List) {
      final sorted = rawCatJoin.whereType<Map<String, dynamic>>().toList()
        ..sort(
          (a, b) =>
              ((a['sort_order'] as num?)?.toInt() ?? 0) -
              ((b['sort_order'] as num?)?.toInt() ?? 0),
        );
      for (final row in sorted) {
        final cat = row['category'];
        if (cat is Map<String, dynamic>) {
          catItems.add(CatalogOption.fromJson(cat));
        }
      }
    }

    final rawTagJoin = json['artwork_tags'];
    final joinedTags = <String>[];
    if (rawTagJoin is List) {
      for (final row in rawTagJoin.whereType<Map<String, dynamic>>()) {
        final t = row['tag'];
        if (t is Map<String, dynamic> && t['name'] != null) {
          joinedTags.add(t['name'].toString());
        }
      }
    }
    final rawFlatTags = json['tags'];
    final flatTags = rawFlatTags is List
        ? rawFlatTags.map((e) => e.toString()).where((e) => e.isNotEmpty).toList()
        : const <String>[];

    final rawToolsJoin = json['artwork_tools'];
    final toolsUsed = <String>[];
    if (rawToolsJoin is List) {
      for (final row in rawToolsJoin.whereType<Map<String, dynamic>>()) {
        final t = row['tool'];
        if (t is Map<String, dynamic> && t['name'] != null) {
          toolsUsed.add(t['name'].toString());
        }
      }
    }

    int likes = (json['like_count'] as num?)?.toInt() ?? 0;
    if (json['artwork_likes'] is List) {
      final list = json['artwork_likes'] as List;
      if (list.isNotEmpty &&
          list.first is Map<String, dynamic> &&
          (list.first as Map<String, dynamic>).containsKey('count')) {
        likes = ((list.first as Map<String, dynamic>)['count'] as num?)?.toInt() ??
            likes;
      } else {
        likes = list.length;
      }
    }

    int comments = (json['comment_count'] as num?)?.toInt() ?? 0;
    if (json['comments'] is List) {
      final list = json['comments'] as List;
      if (list.isNotEmpty &&
          list.first is Map<String, dynamic> &&
          (list.first as Map<String, dynamic>).containsKey('count')) {
        comments =
            ((list.first as Map<String, dynamic>)['count'] as num?)?.toInt() ??
                comments;
      } else {
        comments = list.length;
      }
    }

    final artistMap = json['artist'] ?? json['profiles'];
    final artist = artistMap is Map<String, dynamic>
        ? Profile.fromJson(artistMap)
        : null;

    return Artwork(
      id: id,
      artistId: (json['artist_id'] ?? '').toString(),
      artist: artist,
      disciplineId: (json['discipline_id'] ?? '').toString(),
      disciplineSlug: disciplineSlug,
      disciplineName: disciplineName,
      categories: catItems.isNotEmpty
          ? catItems.map((c) => c.slug).toList()
          : [disciplineSlug],
      categoryItems: catItems,
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      processNotes: (json['process_notes'] ?? '').toString(),
      mediumType: (json['medium_type'] ?? 'image').toString(),
      yearCreated:
          (json['year_created'] as num?)?.toInt() ?? DateTime.now().year,
      tags: joinedTags.isNotEmpty ? joinedTags : flatTags,
      toolsUsed: toolsUsed,
      visibility: (json['visibility'] ?? 'public').toString(),
      isFeatured: json['is_featured'] == true,
      isCurated: json['is_curated'] == true,
      ownershipDeclared: json['ownership_declared'] != false,
      media: media,
      likeCount: likes,
      commentCount: comments,
      viewerLiked: likedArtworkIds.contains(id),
      viewerSaved: savedArtworkIds.contains(id),
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
    );
  }
}

class ArtworkComment {
  const ArtworkComment({
    required this.id,
    required this.artworkId,
    required this.authorId,
    this.author,
    required this.body,
    this.isCritique = false,
    required this.createdAt,
  });

  final String id;
  final String artworkId;
  final String authorId;
  final Profile? author;
  final String body;
  final bool isCritique;
  final DateTime createdAt;

  factory ArtworkComment.fromJson(Map<String, dynamic> json) {
    final authorMap = json['author'] ?? json['profiles'];
    return ArtworkComment(
      id: (json['id'] ?? '').toString(),
      artworkId: (json['artwork_id'] ?? '').toString(),
      authorId: (json['author_id'] ?? '').toString(),
      author: authorMap is Map<String, dynamic>
          ? Profile.fromJson(authorMap)
          : null,
      body: (json['body'] ?? '').toString(),
      isCritique: json['is_critique'] == true,
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
    );
  }
}

class ArtCollection {
  const ArtCollection({
    required this.id,
    required this.curatorId,
    required this.title,
    this.description = '',
    this.isPublic = true,
    this.artworkIds = const [],
    required this.createdAt,
  });

  final String id;
  final String curatorId;
  final String title;
  final String description;
  final bool isPublic;
  final List<String> artworkIds;
  final DateTime createdAt;

  factory ArtCollection.fromJson(Map<String, dynamic> json) {
    final rawItems = json['collection_items'];
    final artworkIds = rawItems is List
        ? rawItems
            .whereType<Map<String, dynamic>>()
            .map((e) => (e['artwork_id'] ?? '').toString())
            .where((id) => id.isNotEmpty)
            .toList()
        : const <String>[];

    return ArtCollection(
      id: (json['id'] ?? '').toString(),
      curatorId: (json['curator_id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      isPublic: json['is_public'] != false,
      artworkIds: artworkIds,
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
    );
  }
}
