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

// Optional external API origin. Leave empty when the frontend and API share an
// origin (local `npm run dev`, `npm start`, or the unified Vercel deployment).
// A trailing slash is stripped for safe concatenation.
export const API_BASE_URL = String(
  (import.meta.env?.VITE_API_BASE_URL as string | undefined) || '',
)
  .trim()
  .replace(/\/+$/, '');

// WebSockets only run in the standalone Node server (local dev / non-Vercel
// hosts). On Vercel the app falls back to polling the snapshot.
export const IS_WEBSOCKET_AVAILABLE = (() => {
  const explicit = String(
    (import.meta.env?.VITE_ENABLE_WS as string | undefined) || '',
  ).trim();
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;
  if (import.meta.env?.VITE_WS_URL) return true;
  if (typeof window === 'undefined') return false;
  return ['localhost', '127.0.0.1'].includes(window.location.hostname);
})();

export function resolveApiUrl(path: string): string {
  if (!API_BASE_URL || /^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

// Rewrites server-relative media paths ("/uploads/...") to absolute URLs when
// the API lives on a different origin. Applied to every API/WebSocket payload
// so all avatar, cover and artwork URLs render.
export function resolveUploadUrls<T>(value: T): T {
  if (!API_BASE_URL || value == null) return value;
  if (typeof value === 'string') {
    return (
      value.startsWith('/uploads/') ? `${API_BASE_URL}${value}` : value
    ) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => resolveUploadUrls(entry)) as unknown as T;
  }
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = resolveUploadUrls(entry);
    }
    return result as T;
  }
  return value;
}

// Resolves a WebSocket path (e.g. "/ws?token=...") against, in order:
// VITE_WS_URL, VITE_API_BASE_URL, or the current page origin.
export function resolveWsUrl(path: string): string {
  const explicitWs = String(
    (import.meta.env?.VITE_WS_URL as string | undefined) || '',
  )
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/ws$/i, '');
  if (explicitWs) {
    const base = /^wss?:\/\//i.test(explicitWs)
      ? explicitWs
      : explicitWs.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return `${base}${path}`;
  }
  if (API_BASE_URL) {
    try {
      const parsed = new URL(API_BASE_URL);
      const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${parsed.host}${path}`;
    } catch {
      // Fall through to same-origin resolution below.
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${path}`;
}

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

function base64ToBlob(dataBase64: string, mimeType: string): Blob {
  const base64 = dataBase64.includes(',')
    ? dataBase64.split(',').pop() || ''
    : dataBase64;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
}

// Vercel Functions cap request bodies at 4.5 MB. Media is uploaded directly to
// Cloudinary with a short-lived server signature so large files never pass
// through the Function and the Cloudinary API secret stays server-side.
interface CloudinaryUploadSignature {
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  timestamp: number;
  folder: string;
  publicId: string;
  signature: string;
  fileName: string;
}

async function uploadToCloudinary(
  mimeType: string,
  dataBase64: string,
): Promise<{ url: string; publicId: string; mimeType: string }> {
  const signed = await apiFetch<CloudinaryUploadSignature>('/api/uploads/sign', {
    method: 'POST',
    body: JSON.stringify({ mimeType }),
  });

  const form = new FormData();
  form.append('file', base64ToBlob(dataBase64, mimeType), signed.fileName);
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('folder', signed.folder);
  form.append('public_id', signed.publicId);
  form.append('signature', signed.signature);

  const response = await fetch(signed.uploadUrl, {
    method: 'POST',
    body: form,
  });
  const payload = (await response.json().catch(() => null)) as
    | {
        secure_url?: string;
        public_id?: string;
        error?: { message?: string };
      }
    | null;
  if (!response.ok || !payload?.secure_url || !payload.public_id) {
    throw new Error(
      payload?.error?.message || 'Cloudinary upload failed. Please try again.',
    );
  }
  return {
    url: payload.secure_url,
    publicId: payload.public_id,
    mimeType,
  };
}

export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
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

  const res = await fetch(resolveApiUrl(url), {
    ...init,
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiRequestError(
      (data as { error?: string }).error || 'Request failed',
      res.status,
    );
  }
  return resolveUploadUrls(data as T);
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
  mediaPublicId?: string;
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

  updateMyProfile: (patch: Partial<Profile>) =>
    apiFetch<{ profile: Profile }>('/api/profiles/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  completeOnboarding: () =>
    apiFetch<{ profile: Profile }>('/api/profiles/me/onboarding/complete', {
      method: 'POST',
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

  uploadMedia: async (
    mimeType: string,
    dataBase64: string,
  ): Promise<{ url: string; publicId?: string; mimeType: string }> => {
    try {
      return await uploadToCloudinary(mimeType, dataBase64);
    } catch (err) {
      // Media storage not configured (local dev / missing Cloudinary env):
      // fall back to the small-file server route, which uses local disk in dev.
      if (
        err instanceof ApiRequestError &&
        (err.status === 501 || err.status === 503)
      ) {
        return apiFetch<{ url: string; publicId?: string; mimeType: string }>(
          '/api/upload',
          {
            method: 'POST',
            body: JSON.stringify({ mimeType, dataBase64 }),
          },
        );
      }
      throw err;
    }
  },

  deleteMedia: (publicId: string, mimeType?: string) =>
    apiFetch<{ deleted: boolean }>('/api/uploads/delete', {
      method: 'POST',
      body: JSON.stringify({ publicId, mimeType }),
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

  establishOAuthSession: (accessToken: string) =>
    apiFetch<{ profile: Profile; token: string; isNewRegistration: boolean }>(
      '/api/auth/oauth/session',
      { method: 'POST', body: JSON.stringify({ accessToken }) },
    ),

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
