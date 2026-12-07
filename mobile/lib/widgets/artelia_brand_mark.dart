import 'package:flutter/material.dart';
import '../theme/artelia_theme.dart';

class ArteliaBrandMark extends StatelessWidget {
  const ArteliaBrandMark({super.key, this.fontSize = 22});

  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Text(
          'ARTÉLIA',
          style: ArteliaTheme.editorialHeading(
            context,
            fontSize: fontSize,
            fontWeight: FontWeight.w400,
          ).copyWith(letterSpacing: 0.8),
        ),
        const SizedBox(width: 5),
        Container(
          width: 7,
          height: 7,
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.primary,
            shape: BoxShape.circle,
          ),
        ),
      ],
    );
  }
}
