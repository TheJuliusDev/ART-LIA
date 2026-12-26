import crypto from 'crypto';

// Server-only Cloudinary credentials. The API secret is used to sign direct
// browser uploads and to destroy replaced media; it never leaves the server.
const CLOUDINARY_CLOUD_NAME = String(
  process.env.CLOUDINARY_CLOUD_NAME || '',
).trim();
const CLOUDINARY_API_KEY = String(process.env.CLOUDINARY_API_KEY || '').trim();
const CLOUDINARY_API_SECRET = String(
  process.env.CLOUDINARY_API_SECRET || '',
).trim();

// Root folder for all ARTÉLIA media; each user gets their own subfolder so
// public IDs can be scoped to the owner on every write and deletion.
export const CLOUDINARY_ROOT_FOLDER = (
  String(process.env.CLOUDINARY_UPLOAD_FOLDER || 'artelia')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/') || 'artelia'
);

export const isCloudinaryConfigured = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET,
);

// Mirrors ALLOWED_UPLOAD_MIME in app.ts.
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'model/gltf-binary': 'glb',
  'application/pdf': 'pdf',
};

// Cloudinary stores audio under the `video` resource type, and non-media
// documents/models (PDF, GLB) under `raw`.
function getResourceType(mimeType: string): 'image' | 'video' | 'raw' {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/') || mimeType.startsWith('audio/')) {
    return 'video';
  }
  return 'raw';
}

function sanitizeSegment(value: string): string {
  return value.trim().replace(/[^A-Za-z0-9._-]/g, '');
}

function getUserFolder(userId: string): string {
  return `${CLOUDINARY_ROOT_FOLDER}/${sanitizeSegment(userId)}`;
}

// Cloudinary forbids certain characters in public IDs and we never allow path
// traversal or arbitrary folders outside the configured ARTÉLIA root.
function isSafeCloudinaryPublicId(publicId: string): boolean {
  if (!publicId || publicId.length > 220) return false;
  if (publicId.includes('..') || publicId.includes('\\')) return false;
  if (/[?&#%<>+]/.test(publicId)) return false;
  if (publicId.startsWith('/') || publicId.endsWith('/')) return false;
  const segments = publicId.split('/');
  if (segments.length < 3) return false;
  if (!segments.every((seg) => /^[A-Za-z0-9._-]+$/.test(seg))) return false;
  return segments
    .slice(0, CLOUDINARY_ROOT_FOLDER.split('/').length)
    .join('/') === CLOUDINARY_ROOT_FOLDER;
}

export function isOwnedCloudinaryPublicId(
  publicId: string,
  userId: string,
): boolean {
  if (!publicId || !userId) return false;
  const owner = sanitizeSegment(userId);
  if (!owner || owner !== userId) return false;
  return (
    isSafeCloudinaryPublicId(publicId) &&
    publicId.startsWith(`${getUserFolder(owner)}/`)
  );
}

function signParams(params: Record<string, string>): string {
  const canonical = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto
    .createHash('sha1')
    .update(`${canonical}${CLOUDINARY_API_SECRET}`, 'utf8')
    .digest('hex');
}

function uploadEndpoint(): string {
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/auto/upload`;
}

function destroyEndpoint(mimeType: string): string {
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/${getResourceType(mimeType)}/destroy`;
}

export interface CloudinaryUploadSignature {
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  timestamp: number;
  folder: string;
  publicId: string;
  signature: string;
  fileName: string;
}

// Issues a short-lived signed upload for a single user-owned asset. The browser
// posts the file directly to Cloudinary using exactly these signed fields.
export function createCloudinaryUploadSignature(
  userId: string,
  mimeType: string,
): CloudinaryUploadSignature | null {
  if (!isCloudinaryConfigured) return null;
  const ext = EXT_BY_MIME[mimeType];
  const owner = sanitizeSegment(userId);
  if (!ext || !owner || owner !== userId) return null;

  const folder = getUserFolder(owner);
  const assetId = crypto.randomUUID();
  // Raw assets need an extension in their public_id to be deliverable.
  const publicId = getResourceType(mimeType) === 'raw' ? `${assetId}.${ext}` : assetId;
  const timestamp = Math.floor(Date.now() / 1000);
  // All fields sent by the browser (except file and api_key) must be signed.
  const signature = signParams({ folder, public_id: publicId, timestamp: String(timestamp) });

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    uploadUrl: uploadEndpoint(),
    timestamp,
    folder,
    publicId,
    signature,
    fileName: `${assetId}.${ext}`,
  };
}

// Server-side upload fallback for small files (e.g. local dev or callers that
// cannot post multipart form data directly to Cloudinary).
export async function uploadBufferToCloudinary(
  buffer: Buffer,
  mimeType: string,
  userId: string,
): Promise<{ url: string; publicId: string; mimeType: string } | null> {
  if (!isCloudinaryConfigured) return null;
  const signed = createCloudinaryUploadSignature(userId, mimeType);
  if (!signed) return null;

  const form = new FormData();
  const bytes = new Uint8Array(buffer);
  form.append(
    'file',
    new Blob([bytes.buffer as ArrayBuffer], { type: mimeType }),
    signed.fileName,
  );
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('folder', signed.folder);
  form.append('public_id', signed.publicId);
  form.append('signature', signed.signature);

  try {
    const response = await fetch(uploadEndpoint(), { method: 'POST', body: form });
    const payload = (await response.json().catch(() => null)) as
      | { secure_url?: string; public_id?: string; error?: { message?: string } }
      | null;
    if (!response.ok || !payload?.secure_url || !payload.public_id) {
      console.error(
        '[artelia] Cloudinary upload failed:',
        payload?.error?.message || `HTTP ${response.status}`,
      );
      return null;
    }
    if (!isOwnedCloudinaryPublicId(payload.public_id, userId)) {
      console.error('[artelia] Cloudinary returned an unexpected public ID.');
      return null;
    }
    return {
      url: payload.secure_url,
      publicId: payload.public_id,
      mimeType,
    };
  } catch (err) {
    console.error('[artelia] Cloudinary upload failed:', err);
    return null;
  }
}

export async function destroyCloudinaryAsset(
  publicId: string,
  mimeType = '',
): Promise<boolean> {
  if (!isCloudinaryConfigured || !isSafeCloudinaryPublicId(publicId)) return false;

  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, timestamp: String(timestamp) };
  const form = new FormData();
  form.append('public_id', publicId);
  form.append('timestamp', params.timestamp);
  form.append('api_key', CLOUDINARY_API_KEY);
  form.append('signature', signParams(params));

  try {
    const response = await fetch(destroyEndpoint(mimeType), {
      method: 'POST',
      body: form,
    });
    const payload = (await response.json().catch(() => null)) as
      | { result?: string; error?: { message?: string } }
      | null;
    if (!response.ok || payload?.result !== 'ok') {
      console.error(
        '[artelia] Cloudinary destroy failed:',
        payload?.error?.message || payload?.result || `HTTP ${response.status}`,
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error('[artelia] Cloudinary destroy failed:', err);
    return false;
  }
}

export async function destroyCloudinaryAssets(
  items: Array<{ publicId: string; mimeType?: string }>,
): Promise<void> {
  if (!isCloudinaryConfigured || items.length === 0) return;
  const safe = items.filter((item) => item?.publicId && isSafeCloudinaryPublicId(item.publicId));
  await Promise.allSettled(
    safe.map((item) => destroyCloudinaryAsset(item.publicId, item.mimeType || '')),
  );
}
