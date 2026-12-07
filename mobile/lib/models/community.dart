import 'profile.dart';

enum DiscoverLayout { masonry, grid, list }

enum CommunityLayout { list, grid }

class UserFeedPreferences {
  const UserFeedPreferences({
    this.discoverLayout = DiscoverLayout.masonry,
    this.communityLayout = CommunityLayout.list,
  });

  final DiscoverLayout discoverLayout;
  final CommunityLayout communityLayout;

  UserFeedPreferences copyWith({
    DiscoverLayout? discoverLayout,
    CommunityLayout? communityLayout,
  }) {
    return UserFeedPreferences(
      discoverLayout: discoverLayout ?? this.discoverLayout,
      communityLayout: communityLayout ?? this.communityLayout,
    );
  }

  factory UserFeedPreferences.fromJson(Map<String, dynamic> json) {
    final dl = (json['discover_layout'] ?? 'masonry').toString();
    final cl = (json['community_layout'] ?? 'list').toString();
    return UserFeedPreferences(
      discoverLayout: DiscoverLayout.values.firstWhere(
        (e) => e.name == dl,
        orElse: () => DiscoverLayout.masonry,
      ),
      communityLayout: CommunityLayout.values.firstWhere(
        (e) => e.name == cl,
        orElse: () => CommunityLayout.list,
      ),
    );
  }
}

class CommunityPost {
  const CommunityPost({
    required this.id,
    required this.authorId,
    this.author,
    this.postType = 'discussion',
    required this.title,
    required this.body,
    this.imageUrl = '',
    this.disciplineSlug = 'other',
    this.disciplineName,
    this.topic = 'Studio Practice',
    this.isResolved = false,
    this.reactionCount = 0,
    this.viewerReacted = false,
    this.commentCount = 0,
    required this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String authorId;
  final Profile? author;
  final String postType;
  final String title;
  final String body;
  final String imageUrl;
  final String disciplineSlug;
  final String? disciplineName;
  final String topic;
  final bool isResolved;
  final int reactionCount;
  final bool viewerReacted;
  final int commentCount;
  final DateTime createdAt;
  final DateTime? updatedAt;

  CommunityPost copyWith({
    bool? isResolved,
    int? reactionCount,
    bool? viewerReacted,
    int? commentCount,
    String? title,
    String? body,
  }) {
    return CommunityPost(
      id: id,
      authorId: authorId,
      author: author,
      postType: postType,
      title: title ?? this.title,
      body: body ?? this.body,
      imageUrl: imageUrl,
      disciplineSlug: disciplineSlug,
      disciplineName: disciplineName,
      topic: topic,
      isResolved: isResolved ?? this.isResolved,
      reactionCount: reactionCount ?? this.reactionCount,
      viewerReacted: viewerReacted ?? this.viewerReacted,
      commentCount: commentCount ?? this.commentCount,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  factory CommunityPost.fromJson(
    Map<String, dynamic> json, {
    Set<String> reactedPostIds = const {},
  }) {
    final id = (json['id'] ?? '').toString();
    final authorMap = json['author'] ?? json['profiles'];
    return CommunityPost(
      id: id,
      authorId: (json['author_id'] ?? '').toString(),
      author: authorMap is Map<String, dynamic>
          ? Profile.fromJson(authorMap)
          : null,
      postType: (json['post_type'] ?? 'discussion').toString(),
      title: (json['title'] ?? '').toString(),
      body: (json['body'] ?? '').toString(),
      imageUrl: (json['image_url'] ?? '').toString(),
      disciplineSlug: (json['discipline_slug'] ?? 'other').toString(),
      disciplineName: json['discipline_name']?.toString(),
      topic: (json['topic'] ?? 'Studio Practice').toString(),
      isResolved: json['is_resolved'] == true,
      reactionCount: (json['reaction_count'] as num?)?.toInt() ?? 0,
      viewerReacted: reactedPostIds.contains(id),
      commentCount: (json['comment_count'] as num?)?.toInt() ?? 0,
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
      updatedAt: DateTime.tryParse((json['updated_at'] ?? '').toString()),
    );
  }
}

class CommunityComment {
  const CommunityComment({
    required this.id,
    required this.postId,
    required this.authorId,
    this.author,
    this.parentCommentId,
    required this.body,
    required this.createdAt,
  });

  final String id;
  final String postId;
  final String authorId;
  final Profile? author;
  final String? parentCommentId;
  final String body;
  final DateTime createdAt;

  factory CommunityComment.fromJson(Map<String, dynamic> json) {
    final authorMap = json['author'] ?? json['profiles'];
    return CommunityComment(
      id: (json['id'] ?? '').toString(),
      postId: (json['post_id'] ?? '').toString(),
      authorId: (json['author_id'] ?? '').toString(),
      author: authorMap is Map<String, dynamic>
          ? Profile.fromJson(authorMap)
          : null,
      parentCommentId: json['parent_comment_id']?.toString(),
      body: (json['body'] ?? '').toString(),
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
    );
  }
}

class CollaborationRequest {
  const CollaborationRequest({
    required this.id,
    required this.authorId,
    this.author,
    required this.title,
    required this.description,
    this.requiredDisciplines = const [],
    this.requiredSkills = const [],
    this.location = 'Remote / Flexible',
    this.isRemote = true,
    this.deadline,
    this.status = 'open',
    required this.createdAt,
  });

  final String id;
  final String authorId;
  final Profile? author;
  final String title;
  final String description;
  final List<String> requiredDisciplines;
  final List<String> requiredSkills;
  final String location;
  final bool isRemote;
  final String? deadline;
  final String status;
  final DateTime createdAt;

  CollaborationRequest copyWith({String? status}) {
    return CollaborationRequest(
      id: id,
      authorId: authorId,
      author: author,
      title: title,
      description: description,
      requiredDisciplines: requiredDisciplines,
      requiredSkills: requiredSkills,
      location: location,
      isRemote: isRemote,
      deadline: deadline,
      status: status ?? this.status,
      createdAt: createdAt,
    );
  }

  factory CollaborationRequest.fromJson(Map<String, dynamic> json) {
    final authorMap = json['author'] ?? json['profiles'];
    final rawDisc = json['required_disciplines'];
    final rawSkills = json['required_skills'];
    return CollaborationRequest(
      id: (json['id'] ?? '').toString(),
      authorId: (json['author_id'] ?? '').toString(),
      author: authorMap is Map<String, dynamic>
          ? Profile.fromJson(authorMap)
          : null,
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      requiredDisciplines: rawDisc is List
          ? rawDisc.map((e) => e.toString()).toList()
          : const [],
      requiredSkills: rawSkills is List
          ? rawSkills.map((e) => e.toString()).toList()
          : const [],
      location: (json['location'] ?? 'Remote / Flexible').toString(),
      isRemote: json['is_remote'] != false,
      deadline: json['deadline']?.toString(),
      status: (json['status'] ?? 'open').toString(),
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ??
              DateTime.now(),
    );
  }
}
