import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../core/result.dart';
import '../models/artwork.dart';

class ArtworkVisual extends StatelessWidget {
  const ArtworkVisual({
    super.key,
    required this.artwork,
    this.forcedAspectRatio,
    this.borderRadius = BorderRadius.zero,
  });

  final Artwork artwork;
  final double? forcedAspectRatio;
  final BorderRadius borderRadius;

  @override
  Widget build(BuildContext context) {
    final media = artwork.media.isNotEmpty ? artwork.media.first : null;
    final ratio = forcedAspectRatio ?? media?.numericAspectRatio ?? (4 / 3);
    final url = sanitizeHttpUrl(media?.mediaUrl);
    final scheme = Theme.of(context).colorScheme;
    final isImage = media == null ||
        media.mimeType.startsWith('image/') ||
        artwork.mediumType == 'image';

    return ClipRRect(
      borderRadius: borderRadius,
      child: AspectRatio(
        aspectRatio: ratio,
        child: url.isNotEmpty && isImage
            ? CachedNetworkImage(
                imageUrl: url,
                fit: BoxFit.cover,
                memCacheWidth: 960,
                fadeInDuration: const Duration(milliseconds: 220),
                placeholder: (context, _) => Container(
                  color: scheme.surfaceContainerHighest,
                  child: Center(
                    child: Icon(
                      Icons.image_outlined,
                      size: 24,
                      color: scheme.onSurfaceVariant.withValues(alpha: 0.4),
                    ),
                  ),
                ),
                errorWidget: (context, _, __) => _EditorialMediaFallback(
                  artwork: artwork,
                ),
              )
            : _EditorialMediaFallback(artwork: artwork),
      ),
    );
  }
}

class _EditorialMediaFallback extends StatelessWidget {
  const _EditorialMediaFallback({required this.artwork});

  final Artwork artwork;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    IconData icon;
    switch (artwork.mediumType) {
      case 'video':
      case 'animation':
        icon = Icons.play_circle_outline_rounded;
        break;
      case 'audio':
        icon = Icons.graphic_eq_rounded;
        break;
      case '3d_render':
        icon = Icons.view_in_ar_rounded;
        break;
      default:
        icon = Icons.palette_outlined;
    }

    return Container(
      decoration: BoxDecoration(
        color: scheme.surfaceContainerHighest,
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            scheme.surfaceContainerHighest,
            scheme.primary.withValues(alpha: 0.14),
          ],
        ),
      ),
      padding: const EdgeInsets.all(16),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 34, color: scheme.primary),
          const SizedBox(height: 8),
          Text(
            artwork.categoryDisplayLabel,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: scheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}
