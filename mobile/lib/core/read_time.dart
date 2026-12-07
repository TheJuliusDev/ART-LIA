import '../models/artwork.dart';
import '../models/community.dart';

class ReadTimeInfo {
  const ReadTimeInfo({
    required this.minutes,
    required this.wordCount,
    required this.label,
  });

  final int minutes;
  final int wordCount;
  final String label;
}

ReadTimeInfo calculateReadTime(List<String?> segments) {
  final combined = segments
      .whereType<String>()
      .map((s) => s.trim())
      .where((s) => s.isNotEmpty)
      .join(' ');

  if (combined.isEmpty) {
    return const ReadTimeInfo(
      minutes: 1,
      wordCount: 0,
      label: '1 min read',
    );
  }

  final words = combined
      .split(RegExp(r'\s+'))
      .where((w) => w.isNotEmpty)
      .length;
  final minutes = (words / 180).ceil().clamp(1, 60);
  return ReadTimeInfo(
    minutes: minutes,
    wordCount: words,
    label: '$minutes min read',
  );
}

ReadTimeInfo getArtworkReadTime(Artwork artwork) {
  final categoryLabels = artwork.categoryItems.isNotEmpty
      ? artwork.categoryItems.map((c) => c.name).toList()
      : artwork.categories;

  return calculateReadTime([
    artwork.title,
    artwork.description,
    artwork.processNotes,
    artwork.disciplineName ?? artwork.disciplineSlug,
    ...categoryLabels,
    ...artwork.tags,
    ...artwork.toolsUsed,
  ]);
}

ReadTimeInfo getCommunityPostReadTime(CommunityPost post) {
  return calculateReadTime([
    post.title,
    post.body,
    post.topic,
    post.disciplineName ?? post.disciplineSlug,
  ]);
}
