import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class ArteliaColors {
  ArteliaColors._();

  // Light palette
  static const Color lightBackground = Color(0xFFF7EFE6);
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightPrimary = Color(0xFFF04432);
  static const Color lightText = Color(0xFF211816);
  static const Color lightSecondaryText = Color(0xFF756A64);
  static const Color lightBorder = Color(0xFFE8DDD3);
  static const Color lightMediaWell = Color(0xFFEFE5DA);

  // Dark palette
  static const Color darkBackground = Color(0xFF171412);
  static const Color darkSurface = Color(0xFF24201D);
  static const Color darkPrimary = Color(0xFFFF624C);
  static const Color darkText = Color(0xFFF7EFE6);
  static const Color darkSecondaryText = Color(0xFFB9ACA3);
  static const Color darkBorder = Color(0xFF39312C);
  static const Color darkMediaWell = Color(0xFF120F0E);

  // Shared electric chartreuse editorial accent (never blue)
  static const Color accent = Color(0xFFD7F36A);
}

class ArteliaTheme {
  ArteliaTheme._();

  static TextStyle editorialHeading(
    BuildContext context, {
    double fontSize = 28,
    FontWeight fontWeight = FontWeight.w400,
    FontStyle fontStyle = FontStyle.normal,
    Color? color,
    double? height,
  }) {
    final baseColor = color ?? Theme.of(context).colorScheme.onSurface;
    return GoogleFonts.instrumentSerif(
      fontSize: fontSize,
      fontWeight: fontWeight,
      fontStyle: fontStyle,
      color: baseColor,
      height: height ?? 1.08,
      letterSpacing: -0.3,
    );
  }

  static ThemeData light() {
    const scheme = ColorScheme(
      brightness: Brightness.light,
      primary: ArteliaColors.lightPrimary,
      onPrimary: Colors.white,
      secondary: ArteliaColors.accent,
      onSecondary: ArteliaColors.lightText,
      error: Color(0xFFB3261E),
      onError: Colors.white,
      surface: ArteliaColors.lightSurface,
      onSurface: ArteliaColors.lightText,
      surfaceContainerHighest: ArteliaColors.lightMediaWell,
      onSurfaceVariant: ArteliaColors.lightSecondaryText,
      outline: ArteliaColors.lightBorder,
    );

    final baseText = GoogleFonts.spaceGroteskTextTheme(
      ThemeData.light().textTheme,
    ).apply(
      bodyColor: ArteliaColors.lightText,
      displayColor: ArteliaColors.lightText,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: scheme,
      scaffoldBackgroundColor: ArteliaColors.lightBackground,
      cardColor: ArteliaColors.lightSurface,
      dividerColor: ArteliaColors.lightBorder,
      textTheme: baseText,
      appBarTheme: AppBarTheme(
        backgroundColor: ArteliaColors.lightBackground,
        foregroundColor: ArteliaColors.lightText,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: GoogleFonts.spaceGrotesk(
          fontSize: 17,
          fontWeight: FontWeight.w600,
          color: ArteliaColors.lightText,
          letterSpacing: -0.2,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: ArteliaColors.lightBackground,
        surfaceTintColor: Colors.transparent,
        indicatorColor: ArteliaColors.lightPrimary.withValues(alpha: 0.12),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return GoogleFonts.spaceGrotesk(
            fontSize: 11,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: selected
                ? ArteliaColors.lightPrimary
                : ArteliaColors.lightSecondaryText,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            color: selected
                ? ArteliaColors.lightPrimary
                : ArteliaColors.lightSecondaryText,
            size: 22,
          );
        }),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: ArteliaColors.lightSurface,
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        hintStyle: const TextStyle(
          color: ArteliaColors.lightSecondaryText,
          fontSize: 13,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ArteliaColors.lightBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ArteliaColors.lightBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(
            color: ArteliaColors.lightPrimary,
            width: 1.5,
          ),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: ArteliaColors.lightPrimary,
          foregroundColor: Colors.white,
          elevation: 0,
          minimumSize: const Size(0, 48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: GoogleFonts.spaceGrotesk(
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ArteliaColors.lightText,
          minimumSize: const Size(0, 46),
          side: const BorderSide(color: ArteliaColors.lightBorder),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: GoogleFonts.spaceGrotesk(
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: ArteliaColors.lightSurface,
        selectedColor: ArteliaColors.lightPrimary,
        side: const BorderSide(color: ArteliaColors.lightBorder),
        labelStyle: GoogleFonts.spaceGrotesk(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: ArteliaColors.lightText,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
        ),
      ),
    );
  }

  static ThemeData dark() {
    const scheme = ColorScheme(
      brightness: Brightness.dark,
      primary: ArteliaColors.darkPrimary,
      onPrimary: ArteliaColors.darkBackground,
      secondary: ArteliaColors.accent,
      onSecondary: ArteliaColors.darkBackground,
      error: Color(0xFFF2B8B5),
      onError: ArteliaColors.darkBackground,
      surface: ArteliaColors.darkSurface,
      onSurface: ArteliaColors.darkText,
      surfaceContainerHighest: ArteliaColors.darkMediaWell,
      onSurfaceVariant: ArteliaColors.darkSecondaryText,
      outline: ArteliaColors.darkBorder,
    );

    final baseText = GoogleFonts.spaceGroteskTextTheme(
      ThemeData.dark().textTheme,
    ).apply(
      bodyColor: ArteliaColors.darkText,
      displayColor: ArteliaColors.darkText,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: ArteliaColors.darkBackground,
      cardColor: ArteliaColors.darkSurface,
      dividerColor: ArteliaColors.darkBorder,
      textTheme: baseText,
      appBarTheme: AppBarTheme(
        backgroundColor: ArteliaColors.darkBackground,
        foregroundColor: ArteliaColors.darkText,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: GoogleFonts.spaceGrotesk(
          fontSize: 17,
          fontWeight: FontWeight.w600,
          color: ArteliaColors.darkText,
          letterSpacing: -0.2,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: ArteliaColors.darkBackground,
        surfaceTintColor: Colors.transparent,
        indicatorColor: ArteliaColors.darkPrimary.withValues(alpha: 0.16),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return GoogleFonts.spaceGrotesk(
            fontSize: 11,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: selected
                ? ArteliaColors.darkPrimary
                : ArteliaColors.darkSecondaryText,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            color: selected
                ? ArteliaColors.darkPrimary
                : ArteliaColors.darkSecondaryText,
            size: 22,
          );
        }),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: ArteliaColors.darkSurface,
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        hintStyle: const TextStyle(
          color: ArteliaColors.darkSecondaryText,
          fontSize: 13,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ArteliaColors.darkBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ArteliaColors.darkBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(
            color: ArteliaColors.darkPrimary,
            width: 1.5,
          ),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: ArteliaColors.darkPrimary,
          foregroundColor: ArteliaColors.darkBackground,
          elevation: 0,
          minimumSize: const Size(0, 48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: GoogleFonts.spaceGrotesk(
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ArteliaColors.darkText,
          minimumSize: const Size(0, 46),
          side: const BorderSide(color: ArteliaColors.darkBorder),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: GoogleFonts.spaceGrotesk(
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: ArteliaColors.darkSurface,
        selectedColor: ArteliaColors.darkPrimary,
        side: const BorderSide(color: ArteliaColors.darkBorder),
        labelStyle: GoogleFonts.spaceGrotesk(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: ArteliaColors.darkText,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
        ),
      ),
    );
  }
}
