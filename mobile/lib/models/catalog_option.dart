class CatalogOption {
  const CatalogOption({
    required this.id,
    required this.slug,
    required this.name,
    this.description = '',
    this.isCustom = false,
    this.createdBy,
  });

  final String id;
  final String slug;
  final String name;
  final String description;
  final bool isCustom;
  final String? createdBy;

  factory CatalogOption.fromJson(Map<String, dynamic> json) {
    return CatalogOption(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      isCustom: json['is_custom'] == true || json['isCustom'] == true,
      createdBy: (json['created_by'] ?? json['createdBy'])?.toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'slug': slug,
        'name': name,
        'description': description,
        'is_custom': isCustom,
        'created_by': createdBy,
      };
}

class Discipline extends CatalogOption {
  const Discipline({
    required super.id,
    required super.slug,
    required super.name,
    super.description,
    super.isCustom,
    super.createdBy,
    this.sortOrder = 0,
  });

  final int sortOrder;

  factory Discipline.fromJson(Map<String, dynamic> json) {
    return Discipline(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      isCustom: json['is_custom'] == true || json['isCustom'] == true,
      createdBy: (json['created_by'] ?? json['createdBy'])?.toString(),
      sortOrder: (json['sort_order'] as num?)?.toInt() ?? 0,
    );
  }
}

class SocialLink {
  const SocialLink({
    required this.id,
    required this.platform,
    required this.url,
  });

  final String id;
  final String platform;
  final String url;

  factory SocialLink.fromJson(Map<String, dynamic> json) {
    return SocialLink(
      id: (json['id'] ?? '').toString(),
      platform: (json['platform'] ?? '').toString(),
      url: (json['url'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'platform': platform,
        'url': url,
      };
}

class ExperienceItem {
  const ExperienceItem({
    required this.id,
    required this.role,
    required this.organization,
    required this.period,
    this.description = '',
  });

  final String id;
  final String role;
  final String organization;
  final String period;
  final String description;

  factory ExperienceItem.fromJson(Map<String, dynamic> json) {
    return ExperienceItem(
      id: (json['id'] ?? '').toString(),
      role: (json['role'] ?? '').toString(),
      organization: (json['organization'] ?? '').toString(),
      period: (json['period'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'role': role,
        'organization': organization,
        'period': period,
        'description': description,
      };
}

class Achievement {
  const Achievement({
    required this.id,
    required this.profileId,
    required this.title,
    this.achievementType = 'award',
    this.institution = '',
    required this.year,
    this.yearOrDate = '',
    this.description = '',
    this.evidenceUrl = '',
    this.certificateUrl = '',
  });

  final String id;
  final String profileId;
  final String title;
  final String achievementType;
  final String institution;
  final int year;
  final String yearOrDate;
  final String description;
  final String evidenceUrl;
  final String certificateUrl;

  factory Achievement.fromJson(
    Map<String, dynamic> json, {
    String fallbackProfileId = '',
  }) {
    final parsedYear = (json['year'] as num?)?.toInt() ?? DateTime.now().year;
    final yod = (json['year_or_date'] ?? json['yearOrDate'] ?? '').toString();
    return Achievement(
      id: (json['id'] ?? '').toString(),
      profileId:
          (json['profile_id'] ?? json['profileId'] ?? fallbackProfileId)
              .toString(),
      title: (json['title'] ?? '').toString(),
      achievementType:
          (json['achievement_type'] ?? json['achievementType'] ?? 'award')
              .toString(),
      institution: (json['institution'] ?? '').toString(),
      year: parsedYear,
      yearOrDate: yod.isNotEmpty ? yod : parsedYear.toString(),
      description: (json['description'] ?? '').toString(),
      evidenceUrl: (json['evidence_url'] ?? json['evidenceUrl'] ?? '').toString(),
      certificateUrl:
          (json['certificate_url'] ?? json['certificateUrl'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toUpsertJson() {
    final match = RegExp(r'(19|20)\d{2}').firstMatch(yearOrDate);
    final resolvedYear = match != null ? int.parse(match.group(0)!) : year;
    return {
      if (id.isNotEmpty) 'id': id,
      'profile_id': profileId,
      'title': title.trim(),
      'achievement_type': achievementType,
      'institution': institution.trim(),
      'year': resolvedYear,
      'year_or_date':
          yearOrDate.trim().isNotEmpty ? yearOrDate.trim() : '$resolvedYear',
      'description': description.trim(),
      'evidence_url': evidenceUrl.trim(),
      'certificate_url': certificateUrl.trim(),
    };
  }
}
