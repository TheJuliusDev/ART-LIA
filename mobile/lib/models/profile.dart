import 'catalog_option.dart';

class Profile {
  const Profile({
    required this.id,
    required this.username,
    required this.displayName,
    this.bio = '',
    this.location = '',
    this.avatarUrl = '',
    this.coverUrl = '',
    this.availabilityStatus = 'open_to_commissions',
    this.isEmerging = false,
    this.websiteUrl = '',
    this.socialLinks = const [],
    this.disciplines = const [],
    this.disciplineItems = const [],
    this.skills = const [],
    this.skillItems = const [],
    this.materials = const [],
    this.materialItems = const [],
    this.tools = const [],
    this.toolItems = const [],
    this.experiences = const [],
    this.creativeNotes = '',
    this.followerCount = 0,
    this.followingCount = 0,
    this.achievements = const [],
    this.createdAt,
  });

  final String id;
  final String username;
  final String displayName;
  final String bio;
  final String location;
  final String avatarUrl;
  final String coverUrl;
  final String availabilityStatus;
  final bool isEmerging;
  final String websiteUrl;
  final List<SocialLink> socialLinks;
  final List<String> disciplines;
  final List<CatalogOption> disciplineItems;
  final List<String> skills;
  final List<CatalogOption> skillItems;
  final List<String> materials;
  final List<CatalogOption> materialItems;
  final List<String> tools;
  final List<CatalogOption> toolItems;
  final List<ExperienceItem> experiences;
  final String creativeNotes;
  final int followerCount;
  final int followingCount;
  final List<Achievement> achievements;
  final DateTime? createdAt;

  List<String> get displayDisciplines => disciplineItems.isNotEmpty
      ? disciplineItems.map((e) => e.name).toList()
      : disciplines;

  List<String> get displaySkills =>
      skillItems.isNotEmpty ? skillItems.map((e) => e.name).toList() : skills;

  List<String> get displayMaterials => materialItems.isNotEmpty
      ? materialItems.map((e) => e.name).toList()
      : materials;

  List<String> get displayTools =>
      toolItems.isNotEmpty ? toolItems.map((e) => e.name).toList() : tools;

  Profile copyWith({
    String? username,
    String? displayName,
    String? bio,
    String? location,
    String? avatarUrl,
    String? coverUrl,
    String? availabilityStatus,
    bool? isEmerging,
    String? websiteUrl,
    List<SocialLink>? socialLinks,
    List<String>? disciplines,
    List<CatalogOption>? disciplineItems,
    List<String>? skills,
    List<CatalogOption>? skillItems,
    List<String>? materials,
    List<CatalogOption>? materialItems,
    List<String>? tools,
    List<CatalogOption>? toolItems,
    List<ExperienceItem>? experiences,
    String? creativeNotes,
    int? followerCount,
    int? followingCount,
    List<Achievement>? achievements,
  }) {
    return Profile(
      id: id,
      username: username ?? this.username,
      displayName: displayName ?? this.displayName,
      bio: bio ?? this.bio,
      location: location ?? this.location,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      coverUrl: coverUrl ?? this.coverUrl,
      availabilityStatus: availabilityStatus ?? this.availabilityStatus,
      isEmerging: isEmerging ?? this.isEmerging,
      websiteUrl: websiteUrl ?? this.websiteUrl,
      socialLinks: socialLinks ?? this.socialLinks,
      disciplines: disciplines ?? this.disciplines,
      disciplineItems: disciplineItems ?? this.disciplineItems,
      skills: skills ?? this.skills,
      skillItems: skillItems ?? this.skillItems,
      materials: materials ?? this.materials,
      materialItems: materialItems ?? this.materialItems,
      tools: tools ?? this.tools,
      toolItems: toolItems ?? this.toolItems,
      experiences: experiences ?? this.experiences,
      creativeNotes: creativeNotes ?? this.creativeNotes,
      followerCount: followerCount ?? this.followerCount,
      followingCount: followingCount ?? this.followingCount,
      achievements: achievements ?? this.achievements,
      createdAt: createdAt,
    );
  }

  static List<CatalogOption> _parseCatalogList(dynamic raw) {
    if (raw is! List) return const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(CatalogOption.fromJson)
        .toList();
  }

  static List<CatalogOption> _extractJoined(
    dynamic raw,
    String key,
  ) {
    if (raw is! List) return const [];
    final rows = raw.whereType<Map<String, dynamic>>().toList();
    rows.sort(
      (a, b) =>
          ((a['sort_order'] as num?)?.toInt() ?? 0) -
          ((b['sort_order'] as num?)?.toInt() ?? 0),
    );
    return rows
        .map((r) => r[key])
        .whereType<Map<String, dynamic>>()
        .map(CatalogOption.fromJson)
        .toList();
  }

  static List<String> _parseStringList(dynamic raw) {
    if (raw is! List) return const [];
    return raw.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
  }

  factory Profile.fromJson(Map<String, dynamic> json) {
    final id = (json['id'] ?? '').toString();
    final discItems = json['discipline_items'] != null
        ? _parseCatalogList(json['discipline_items'])
        : _extractJoined(json['profile_disciplines'], 'discipline');
    final skItems = json['skill_items'] != null
        ? _parseCatalogList(json['skill_items'])
        : _extractJoined(json['profile_skills'], 'skill');
    final matItems = json['material_items'] != null
        ? _parseCatalogList(json['material_items'])
        : _extractJoined(json['profile_materials'], 'material');
    final tlItems = json['tool_items'] != null
        ? _parseCatalogList(json['tool_items'])
        : _extractJoined(json['profile_tools'], 'tool');

    final rawSocial = json['social_links'];
    final socialLinks = rawSocial is List
        ? rawSocial
            .whereType<Map<String, dynamic>>()
            .map(SocialLink.fromJson)
            .toList()
        : const <SocialLink>[];

    final rawExp = json['experiences'];
    final experiences = rawExp is List
        ? rawExp
            .whereType<Map<String, dynamic>>()
            .map(ExperienceItem.fromJson)
            .toList()
        : const <ExperienceItem>[];

    final rawAch = json['achievements'];
    final achievements = rawAch is List
        ? rawAch
            .whereType<Map<String, dynamic>>()
            .map((e) => Achievement.fromJson(e, fallbackProfileId: id))
            .toList()
        : const <Achievement>[];

    final flatDiscs = discItems.isNotEmpty
        ? discItems.map((d) => d.slug).toList()
        : _parseStringList(json['disciplines']);
    final flatSkills = skItems.isNotEmpty
        ? skItems.map((s) => s.name).toList()
        : _parseStringList(json['skills']);
    final flatMats = matItems.isNotEmpty
        ? matItems.map((m) => m.name).toList()
        : _parseStringList(json['materials']);
    final flatTools = tlItems.isNotEmpty
        ? tlItems.map((t) => t.name).toList()
        : _parseStringList(json['tools']);

    return Profile(
      id: id,
      username: (json['username'] ?? '').toString(),
      displayName: (json['display_name'] ?? json['displayName'] ?? 'Creator')
          .toString(),
      bio: (json['bio'] ?? '').toString(),
      location: (json['location'] ?? '').toString(),
      avatarUrl: (json['avatar_url'] ?? json['avatarUrl'] ?? '').toString(),
      coverUrl: (json['cover_url'] ?? json['coverUrl'] ?? '').toString(),
      availabilityStatus:
          (json['availability_status'] ?? 'open_to_commissions').toString(),
      isEmerging: json['is_emerging'] == true,
      websiteUrl: (json['website_url'] ?? '').toString(),
      socialLinks: socialLinks,
      disciplines: flatDiscs,
      disciplineItems: discItems,
      skills: flatSkills,
      skillItems: skItems,
      materials: flatMats,
      materialItems: matItems,
      tools: flatTools,
      toolItems: tlItems,
      experiences: experiences,
      creativeNotes: (json['creative_notes'] ?? '').toString(),
      followerCount: (json['follower_count'] as num?)?.toInt() ?? 0,
      followingCount: (json['following_count'] as num?)?.toInt() ?? 0,
      achievements: achievements,
      createdAt: DateTime.tryParse((json['created_at'] ?? '').toString()),
    );
  }
}
