export type AvailabilityStatus =
  | 'open_to_commissions'
  | 'available_for_hire'
  | 'curating_and_hiring'
  | 'studio_focus';

export type DisciplineSlug = string;

export type MediumType =
  | 'image'
  | 'video'
  | 'animation'
  | '3d_render'
  | 'audio'
  | 'multimedia';

export type ArtworkVisibility = 'public' | 'unlisted' | 'private';

export type DiscoverLayout = 'masonry' | 'grid' | 'list';
export type CommunityLayout = 'list' | 'grid';

export interface UserFeedPreferences {
  discoverLayout: DiscoverLayout;
  communityLayout: CommunityLayout;
  updatedAt?: string;
}

export type AchievementType =
  | 'exhibition'
  | 'award'
  | 'certification'
  | 'competition'
  | 'publication'
  | 'residency'
  | 'milestone'
  | 'other';

export interface CatalogOption {
  id: string;
  slug: string;
  name: string;
  description?: string;
  isCustom: boolean;
  createdBy?: string | null;
}

export interface Discipline extends CatalogOption {
  slug: Exclude<DisciplineSlug, 'all'>;
  description: string;
  artworkCount?: number;
}

export interface SocialLink {
  id: string;
  platform: string;
  url: string;
}

export interface ExperienceItem {
  id: string;
  role: string;
  organization: string;
  period: string;
  description: string;
}

export interface Achievement {
  id: string;
  profileId: string;
  title: string;
  achievementType: AchievementType;
  institution: string;
  year: number;
  yearOrDate: string;
  description?: string;
  evidenceUrl?: string;
  certificateUrl?: string;
}

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  location: string;
  avatarUrl: string;
  coverUrl: string;
  availabilityStatus: AvailabilityStatus;
  isEmerging: boolean;
  websiteUrl: string;
  socialLinks: SocialLink[];
  disciplines: string[];
  disciplineItems?: CatalogOption[];
  skills: string[];
  skillItems?: CatalogOption[];
  materials: string[];
  materialItems?: CatalogOption[];
  tools: string[];
  toolItems?: CatalogOption[];
  experiences: ExperienceItem[];
  creativeNotes: string;
  followerCount: number;
  followingCount: number;
  achievements: Achievement[];
  profileCompleted?: boolean;
  // Server/database-backed onboarding completion status. Absent/undefined is
  // treated as "completed" for legacy profiles so returning users are never
  // forced back into onboarding; new sign-ups explicitly start as false.
  onboardingCompleted?: boolean;
  feedPreferences?: UserFeedPreferences;
  avatarPublicId?: string;
  coverPublicId?: string;
  createdAt: string;
}

export interface ArtworkMedia {
  id: string;
  artworkId: string;
  mediaUrl: string;
  mimeType: string;
  aspectRatio: '3:4' | '4:3' | '1:1' | '16:9';
  caption: string;
  fileName?: string;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  // Cloudinary public_id. Required for optimized delivery and cleanup.
  publicId?: string;
  generativeVariant?:
    | 'kinetic-grid'
    | 'sound-wave'
    | 'type-specimen'
    | 'motion-reel'
    | 'spatial-wireframe'
    | 'botanical-ink';
}

export interface Artwork {
  id: string;
  artistId: string;
  disciplineSlug: string;
  disciplineName?: string;
  categories?: string[];
  categoryItems?: CatalogOption[];
  title: string;
  description: string;
  processNotes: string;
  mediumType: MediumType;
  dimensionsOrSpec?: string;
  yearCreated: number;
  tags: string[];
  tagItems?: CatalogOption[];
  materialsUsed: string[];
  materialItems?: CatalogOption[];
  toolsUsed: string[];
  toolItems?: CatalogOption[];
  visibility: ArtworkVisibility;
  isFeatured: boolean;
  isCurated: boolean;
  ownershipDeclared: boolean;
  media: ArtworkMedia[];
  likeCount: number;
  commentCount: number;
  createdAt: string;
}

export interface ArtworkComment {
  id: string;
  artworkId: string;
  authorId: string;
  body: string;
  isCritique: boolean;
  createdAt: string;
}

export interface ArtCollection {
  id: string;
  curatorId: string;
  title: string;
  description: string;
  isPublic: boolean;
  artworkIds: string[];
  createdAt: string;
}

export type CommunityPostType = 'discussion' | 'question' | 'experience';

export interface CommunityPost {
  id: string;
  authorId: string;
  postType: CommunityPostType;
  title: string;
  body: string;
  imageUrl?: string;
  disciplineSlug: string;
  disciplineName?: string;
  topic: string;
  isResolved: boolean;
  reactionCount: number;
  viewerReacted?: boolean;
  commentCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface CommunityComment {
  id: string;
  postId: string;
  authorId: string;
  parentCommentId?: string | null;
  body: string;
  createdAt: string;
}

export interface CollaborationRequest {
  id: string;
  authorId: string;
  title: string;
  description: string;
  requiredDisciplines: string[];
  requiredSkills: string[];
  location: string;
  isRemote: boolean;
  deadline?: string;
  status: 'open' | 'closed';
  createdAt: string;
  updatedAt?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  sharedArtworkId?: string;
  messageKind: 'text' | 'artwork_share' | 'commission_brief';
  commissionMeta?: {
    projectTitle: string;
    budgetRange: string;
    timeline: string;
    requirements: string;
  };
  createdAt: string;
}

export interface Conversation {
  id: string;
  participantIds: [string, string];
  isRequest: boolean;
  acceptedByRecipient: boolean;
  lastMessageAt: string;
  messages: Message[];
}

export interface CommissionRequest {
  id: string;
  conversationId: string;
  requesterId: string;
  artistId: string;
  projectTitle: string;
  projectBrief: string;
  budgetRange: string;
  timeline: string;
  requirements: string;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  createdAt: string;
}

export type OpportunityKind =
  | 'job'
  | 'commission'
  | 'collaboration'
  | 'competition';

export interface Opportunity {
  id: string;
  posterId: string;
  kind: OpportunityKind;
  title: string;
  organization: string;
  description: string;
  requiredSkills: string[];
  budgetLabel: string;
  locationLabel: string;
  isRemote: boolean;
  deadline: string;
  applicantCount: number;
  createdAt: string;
}

export interface Application {
  id: string;
  opportunityId: string;
  applicantId: string;
  portfolioUrl: string;
  proposal: string;
  status: 'submitted' | 'in_review' | 'shortlisted' | 'declined';
  createdAt: string;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  targetType:
    | 'artwork'
    | 'profile'
    | 'comment'
    | 'message'
    | 'community_post'
    | 'community_comment'
    | 'collaboration_request';
  targetId: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
}

export interface SessionUser {
  profile: Profile;
  token: string;
}

export interface AtelierCatalog {
  disciplines: Discipline[];
  categories: CatalogOption[];
  skills: CatalogOption[];
  materials: CatalogOption[];
  tools: CatalogOption[];
  tags: CatalogOption[];
}

export interface AtelierSnapshot {
  profiles: Profile[];
  disciplines: Discipline[];
  catalog: AtelierCatalog;
  artworks: Artwork[];
  comments: ArtworkComment[];
  collections: ArtCollection[];
  communityPosts: CommunityPost[];
  communityComments: CommunityComment[];
  reactedPostIds: string[];
  collaborationRequests: CollaborationRequest[];
  opportunities: Opportunity[];
  applications: Application[];
  conversations: Conversation[];
  commissionRequests: CommissionRequest[];
  likedArtworkIds: string[];
  followingIds: string[];
  blockedIds: string[];
  feedPreferences: UserFeedPreferences;
}
