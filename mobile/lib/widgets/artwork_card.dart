import 'package:flutter/material.dart';
import '../core/read_time.dart';
import '../models/artwork.dart';
import '../models/community.dart';
import '../theme/artelia_theme.dart';
import 'artwork_visual.dart';

class ArtworkCard extends StatelessWidget {
  const ArtworkCard({
    super.key,
    required this.artwork,
    required this.layout,
    required this.onTap,
    required this.onTapCreator,
    required this.onToggleLike,
    required this.onToggleBookmark,
  });

  final Artwork artwork;
  final DiscoverLayout layout;
  final VoidCallback onTap;
  final VoidCallback onTapCreator;
  final VoidCallback onToggleLike;
  final VoidCallback onToggleBookmark;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final readTime = getArtworkReadTime(artwork);

    if (layout == DiscoverLayout.list) {
      return Card(
        margin: EdgeInsets.zero,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: scheme.outline),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 126,
                child: ArtworkVisual(
                  artwork: artwork,
                  forcedAspectRatio: 1.0,
                ),
              ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              artwork.categoryDisplayLabel,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w500,
                                color: scheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          Icon(
                            Icons.schedule_rounded,
                            size: 12,
                            color: scheme.primary,
                          ),
                          const SizedBox(width: 3),
                          Text(
                            readTime.label,
                            style: TextStyle(
                              fontSize: 11,
                              color: scheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        artwork.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: ArteliaTheme.editorialHeading(
                          context,
                          fontSize: 20,
                        ),
                      ),
                      if (artwork.description.trim().isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          artwork.description,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            color: scheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: GestureDetector(
                              onTap: onTapCreator,
                              child: Text(
                                artwork.artist?.displayName ?? 'Creator',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ),
                          _ActionIconCount(
                            icon: artwork.viewerLiked
                                ? Icons.favorite_rounded
                                : Icons.favorite_border_rounded,
                            count: artwork.likeCount,
                            active: artwork.viewerLiked,
                            onPressed: onToggleLike,
                          ),
                          const SizedBox(width: 4),
                          IconButton(
                            onPressed: onToggleBookmark,
                            visualDensity: VisualDensity.compact,
                            constraints: const BoxConstraints(
                              minWidth: 36,
                              minHeight: 36,
                            ),
                            icon: Icon(
                              artwork.viewerSaved
                                  ? Icons.bookmark_rounded
                                  : Icons.bookmark_border_rounded,
                              size: 18,
                              color: artwork.viewerSaved
                                  ? scheme.primary
                                  : scheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Card(
      margin: EdgeInsets.zero,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: scheme.outline),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ArtworkVisual(
              artwork: artwork,
              forcedAspectRatio:
                  layout == DiscoverLayout.grid ? (4 / 3) : null,
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 10, 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    artwork.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Expanded(
                        child: GestureDetector(
                          onTap: onTapCreator,
                          child: Text(
                            artwork.artist?.displayName ?? 'Creator',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              color: scheme.onSurfaceVariant,
                            ),
                          ),
                        ),
                      ),
                      _ActionIconCount(
                        icon: artwork.viewerLiked
                            ? Icons.favorite_rounded
                            : Icons.favorite_border_rounded,
                        count: artwork.likeCount,
                        active: artwork.viewerLiked,
                        onPressed: onToggleLike,
                      ),
                      InkResponse(
                        onTap: onToggleBookmark,
                        radius: 18,
                        child: Padding(
                          padding: const EdgeInsets.all(4),
                          child: Icon(
                            artwork.viewerSaved
                                ? Icons.bookmark_rounded
                                : Icons.bookmark_border_rounded,
                            size: 16,
                            color: artwork.viewerSaved
                                ? scheme.primary
                                : scheme.onSurfaceVariant,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ActionIconCount extends StatelessWidget {
  const _ActionIconCount({
    required this.icon,
    required this.count,
    required this.active,
    required this.onPressed,
  });

  final IconData icon;
  final int count;
  final bool active;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final color = active ? scheme.primary : scheme.onSurfaceVariant;
    return InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 15, color: color),
            const SizedBox(width: 3),
            Text(
              '$count',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
