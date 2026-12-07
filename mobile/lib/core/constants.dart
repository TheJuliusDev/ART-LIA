class ArteliaConstants {
  ArteliaConstants._();

  static const String brandName = 'ARTÉLIA';
  static const String defaultStorageBucket = 'artelia-media';
  static const int pageSize = 12;
  static const int maxUploadBytes = 10 * 1024 * 1024; // 10 MB

  static const Map<String, String> availabilityLabels = {
    'open_to_commissions': 'Open to commissions',
    'available_for_hire': 'Available for hire',
    'curating_and_hiring': 'Curating & hiring',
    'studio_focus': 'In studio focus',
  };

  static const List<String> suggestedCommunityTopics = [
    'Studio Practice',
    'Critique & Technique',
    'Pricing & Commissions',
    'Creative Process',
    'Industry & Showcasing',
    'Materials & Tools',
  ];

  static const Map<String, String> postTypeLabels = {
    'discussion': 'Discussion',
    'question': 'Question & Feedback',
    'experience': 'Experience & Insight',
  };

  static const List<String> achievementTypes = [
    'exhibition',
    'award',
    'certification',
    'competition',
    'publication',
    'residency',
    'milestone',
    'other',
  ];

  static String slugify(String raw) {
    final lower = raw.trim().toLowerCase();
    final replaced = lower.replaceAll(RegExp(r'[^a-z0-9]+'), '-');
    final trimmed = replaced.replaceAll(RegExp(r'^-+|-+$'), '');
    if (trimmed.length > 48) {
      return trimmed.substring(0, 48).replaceAll(RegExp(r'-+$'), '');
    }
    return trimmed;
  }

  static String normalizeLabel(String raw) {
    return raw.trim().replaceAll(RegExp(r'\s+'), ' ');
  }
}
