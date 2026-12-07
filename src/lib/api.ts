import type {
  Achievement,
  Application,
  ArtCollection,
  AtelierSnapshot,
  Artwork,
  ArtworkComment,
  ArtworkVisibility,
  CollaborationRequest,
  CommissionRequest,
  CommunityComment,
  CommunityPost,
  CommunityPostType,
  Conversation,
  Message,
  ModerationReport,
  Opportunity,
  Profile,
  SessionUser,
  UserFeedPreferences,
} from '../types/artelia';

let activeToken: string | null = null;

export function setAuthToken(token: string | null) {
  activeToken = token;
}

export function getAuthToken(): string | null {
  return activeToken;
}

export function sanitizeClientUrl(value: string | undefined | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (!headers.has('Content-Type') && init?.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Request failed');
  }
  return data as T;
}

export interface SaveArtworkPayload {
  title: string;
  description?: string;
  processNotes?: string;
  disciplineSlug?: string;
  categories?: string[];
  mediumType?: Artwork['mediumType'];
  visibility?: ArtworkVisibility;
  tags?: string[];
  materialsUsed?: string[];
  toolsUsed?: string[];
  mediaUrl?: string;
  mimeType?: string;
  aspectRatio?: Artwork['media'][0]['aspectRatio'];
  fileName?: string;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  generativeVariant?: Artwork['media'][0]['generativeVariant'];
  ownershipDeclared: boolean;
}

export const atelierApi = {
  fetchSnapshot: () => apiFetch<AtelierSnapshot>('/api/atelier'),

  getSessionMe: () =>
    apiFetch<{ session: SessionUser | null }>('/api/auth/me'),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  register: (payload: {
    email: string;
    password: string;
    username: string;
    displayName: string;
    location?: string;
  }) =>
    apiFetch<{ profile: Profile; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    apiFetch<{ profile: Profile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  switchDemo: (profileId: string) =>
    apiFetch<{ profile: Profile; token: string }>('/api/auth/switch-demo', {
      method: 'POST',
      body: JSON.stringify({ profileId }),
    }),

  updateMyProfile: (patch: Partial<Profile>) =>
    apiFetch<{ profile: Profile }>('/api/profiles/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  createAchievement: (payload: Partial<Achievement>) =>
    apiFetch<{ achievement: Achievement; profile: Profile }>(
      '/api/profiles/me/achievements',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updateAchievement: (achievementId: string, payload: Partial<Achievement>) =>
    apiFetch<{ achievement: Achievement; profile: Profile }>(
      `/api/profiles/me/achievements/${encodeURIComponent(achievementId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteAchievement: (achievementId: string) =>
    apiFetch<{ profile: Profile }>(
      `/api/profiles/me/achievements/${encodeURIComponent(achievementId)}`,
      {
        method: 'DELETE',
      },
    ),

  toggleFollow: (profileId: string) =>
    apiFetch<{ following: boolean; followerCount: number; followingCount?: number }>(
      `/api/profiles/${encodeURIComponent(profileId)}/follow`,
      { method: 'POST' },
    ),

  toggleBlock: (profileId: string) =>
    apiFetch<{ blocked: boolean }>(
      `/api/profiles/${encodeURIComponent(profileId)}/block`,
      { method: 'POST' },
    ),

  uploadMedia: (mimeType: string, dataBase64: string) =>
    apiFetch<{ url: string; mimeType: string }>('/api/upload', {
      method: 'POST',
      body: JSON.stringify({ mimeType, dataBase64 }),
    }),

  createArtwork: (payload: SaveArtworkPayload) =>
    apiFetch<{ artwork: Artwork }>('/api/artworks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateArtwork: (artworkId: string, payload: Partial<SaveArtworkPayload>) =>
    apiFetch<{ artwork: Artwork }>(
      `/api/artworks/${encodeURIComponent(artworkId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteArtwork: (artworkId: string) =>
    apiFetch<{ deleted: boolean }>(
      `/api/artworks/${encodeURIComponent(artworkId)}`,
      {
        method: 'DELETE',
      },
    ),

  toggleLike: (artworkId: string) =>
    apiFetch<{ liked: boolean; likeCount: number }>(
      `/api/artworks/${encodeURIComponent(artworkId)}/like`,
      { method: 'POST' },
    ),

  addComment: (artworkId: string, body: string, isCritique: boolean) =>
    apiFetch<{ comment: ArtworkComment }>(
      `/api/artworks/${encodeURIComponent(artworkId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body, isCritique }),
      },
    ),

  createCollection: (title: string, description: string, initialArtworkId?: string) =>
    apiFetch<{ collection: ArtCollection }>('/api/collections', {
      method: 'POST',
      body: JSON.stringify({ title, description, initialArtworkId }),
    }),

  toggleCollectionItem: (collectionId: string, artworkId: string) =>
    apiFetch<{ collection: ArtCollection }>(
      `/api/collections/${encodeURIComponent(collectionId)}/items`,
      {
        method: 'POST',
        body: JSON.stringify({ artworkId }),
      },
    ),

  openConversation: (recipientId: string) =>
    apiFetch<{ conversation: Conversation }>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ recipientId }),
    }),

  acceptConversation: (conversationId: string) =>
    apiFetch<{ conversation: Conversation }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/accept`,
      { method: 'POST' },
    ),

  sendMessage: (
    conversationId: string,
    payload: {
      body: string;
      sharedArtworkId?: string;
      messageKind?: Message['messageKind'];
    },
  ) =>
    apiFetch<{ message: Message; conversation: Conversation }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  createCommission: (payload: {
    artistId: string;
    projectTitle: string;
    projectBrief: string;
    budgetRange: string;
    timeline: string;
    requirements: string;
  }) =>
    apiFetch<{
      commission: CommissionRequest;
      conversation: Conversation;
      message: Message;
    }>('/api/commissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCommissionStatus: (
    commissionId: string,
    status: CommissionRequest['status'],
  ) =>
    apiFetch<{ commission: CommissionRequest }>(
      `/api/commissions/${encodeURIComponent(commissionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    ),

  createOpportunity: (payload: {
    kind: Opportunity['kind'];
    title: string;
    organization: string;
    description: string;
    requiredSkills: string[];
    budgetLabel: string;
    locationLabel: string;
    isRemote: boolean;
    deadline: string;
  }) =>
    apiFetch<{ opportunity: Opportunity }>('/api/opportunities', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  applyToOpportunity: (
    opportunityId: string,
    portfolioUrl: string,
    proposal: string,
  ) =>
    apiFetch<{ application: Application }>(
      `/api/opportunities/${encodeURIComponent(opportunityId)}/apply`,
      {
        method: 'POST',
        body: JSON.stringify({ portfolioUrl, proposal }),
      },
    ),

  updateFeedPreferences: (patch: Partial<UserFeedPreferences>) =>
    apiFetch<{ feedPreferences: UserFeedPreferences }>('/api/preferences/feed', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  createCommunityPost: (payload: {
    postType: CommunityPostType;
    title: string;
    body: string;
    imageUrl?: string;
    disciplineSlug: string;
    topic: string;
  }) =>
    apiFetch<{ post: CommunityPost }>('/api/community/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCommunityPost: (
    postId: string,
    payload: Partial<{
      postType: CommunityPostType;
      title: string;
      body: string;
      imageUrl: string;
      disciplineSlug: string;
      topic: string;
      isResolved: boolean;
    }>,
  ) =>
    apiFetch<{ post: CommunityPost }>(
      `/api/community/posts/${encodeURIComponent(postId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteCommunityPost: (postId: string) =>
    apiFetch<{ deleted: boolean }>(
      `/api/community/posts/${encodeURIComponent(postId)}`,
      {
        method: 'DELETE',
      },
    ),

  toggleCommunityReaction: (postId: string) =>
    apiFetch<{ reacted: boolean; reactionCount: number }>(
      `/api/community/posts/${encodeURIComponent(postId)}/react`,
      {
        method: 'POST',
      },
    ),

  addCommunityComment: (
    postId: string,
    payload: { body: string; parentCommentId?: string | null },
  ) =>
    apiFetch<{ comment: CommunityComment; commentCount: number }>(
      `/api/community/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  deleteCommunityComment: (commentId: string) =>
    apiFetch<{ deletedIds: string[]; postId: string; commentCount: number }>(
      `/api/community/comments/${encodeURIComponent(commentId)}`,
      {
        method: 'DELETE',
      },
    ),

  createCollaborationRequest: (payload: {
    title: string;
    description: string;
    requiredDisciplines: string[];
    requiredSkills: string[];
    location: string;
    isRemote: boolean;
    deadline?: string;
  }) =>
    apiFetch<{ collaboration: CollaborationRequest }>('/api/community/collaborations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCollaborationRequest: (
    collaborationId: string,
    payload: Partial<{
      title: string;
      description: string;
      requiredDisciplines: string[];
      requiredSkills: string[];
      location: string;
      isRemote: boolean;
      deadline: string;
      status: 'open' | 'closed';
    }>,
  ) =>
    apiFetch<{ collaboration: CollaborationRequest }>(
      `/api/community/collaborations/${encodeURIComponent(collaborationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteCollaborationRequest: (collaborationId: string) =>
    apiFetch<{ deleted: boolean }>(
      `/api/community/collaborations/${encodeURIComponent(collaborationId)}`,
      {
        method: 'DELETE',
      },
    ),

  reportContent: (
    targetType: ModerationReport['targetType'],
    targetId: string,
    reason: string,
  ) =>
    apiFetch<{ report: ModerationReport }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify({ targetType, targetId, reason }),
    }),
};
