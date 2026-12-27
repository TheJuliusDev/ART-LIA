import crypto from 'crypto';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import fs from 'fs';
import path from 'path';
import {
  getSupabasePublicUrl,
  isSupabaseServerConfigured,
  supabaseAdmin,
  supabaseAuth,
  USE_SUPABASE_AUTH,
  USE_SUPABASE_BACKEND,
} from './supabase.ts';
import {
  createCloudinaryUploadSignature,
  destroyCloudinaryAsset,
  destroyCloudinaryAssets,
  isCloudinaryConfigured,
  isOwnedCloudinaryPublicId,
  uploadBufferToCloudinary,
} from './cloudinary.ts';
import {
  signSessionToken,
  store,
  UPLOADS_DIR,
  verifySessionToken,
} from './store.ts';

interface AuthedRequest extends Request {
  userId?: string | null;
}

export type BroadcastFn = (
  participantIds: string[],
  event: { type: string; payload: unknown },
) => void;

export interface CreateAppOptions {
  broadcast?: BroadcastFn;
  // Attach the Vite middleware (dev) or the built static frontend (prod).
  // Vercel serves the frontend itself, so the serverless entry omits this.
  attachFrontend?: (app: Express) => void | Promise<void>;
}

const SESSION_COOKIE_NAME = 'artelia_session';

// Comma-separated list of origins allowed to call the API cross-origin
// (e.g. "https://art-lia.vercel.app"). Same-origin requests are always allowed.
const CORS_ORIGINS = new Set(
  String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
);

const ALLOWED_UPLOAD_MIME: Record<string, string> = {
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

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const isHttps =
    req.secure || String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const isHttps =
    req.secure || String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractAuthUserId(req: Request): {
  userId: string | null;
  viaCookie: boolean;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const userId = verifySessionToken(token);
    if (userId) return { userId, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const userId = verifySessionToken(cookieToken);
    if (userId) return { userId, viaCookie: true };
  }
  return { userId: null, viaCookie: false };
}

function isSafeMutationOrigin(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (CORS_ORIGINS.has(parsed.origin)) return true;
      return parsed.host === String(host);
    } catch {
      return false;
    }
  }
  return false;
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  req.userId = extractAuthUserId(req).userId;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const { userId, viaCookie } = extractAuthUserId(req);
  if (!userId || !store.getProfileById(userId)) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (viaCookie && req.method !== 'GET' && !isSafeMutationOrigin(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  req.userId = userId;
  next();
}

function matchesMimeSignature(mimeType: string, buf: Buffer): boolean {
  if (buf.byteLength < 4) return false;
  switch (mimeType) {
    case 'image/jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/png':
      return (
        buf.byteLength >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    case 'image/gif': {
      if (buf.byteLength < 6) return false;
      const head = buf.subarray(0, 6).toString('ascii');
      return head === 'GIF87a' || head === 'GIF89a';
    }
    case 'image/webp':
      return (
        buf.byteLength >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'video/mp4':
      return buf.byteLength >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'video/webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    case 'audio/mpeg':
      return (
        buf.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );
    case 'audio/wav':
      return (
        buf.byteLength >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WAVE'
      );
    case 'model/gltf-binary':
      return buf.subarray(0, 4).toString('ascii') === 'glTF';
    case 'application/pdf':
      return buf.byteLength >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

export async function createApp(options: CreateAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);

  const broadcastToParticipants: BroadcastFn =
    options.broadcast ?? (() => {});

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // CORS for a separately-hosted frontend (e.g. Vercel) calling this API.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Vary', 'Origin');
      if (CORS_ORIGINS.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With',
        );
        res.setHeader('Access-Control-Max-Age', '86400');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Body parsing. Vercel Node Functions may pre-parse JSON request bodies;
  // skip re-parsing when req.body is already a plain object. Local/dev uses
  // the normal Express JSON parser.
  app.use((req, res, next) => {
    const contentType = String(req.headers['content-type'] || '');
    if (
      contentType.includes('application/json') &&
      req.body &&
      typeof req.body === 'object' &&
      !Buffer.isBuffer(req.body)
    ) {
      next();
      return;
    }
    express.json({ limit: '15mb' })(req, res, next);
  });

  // Serverless persistence: hydrate the in-memory store from Supabase before
  // handling a request, then flush mutations back before the response ends.
  // Local development keeps using the JSON file store (USE_SUPABASE_BACKEND is
  // false) so it stays offline and fast.
  app.use((req, res, next) => {
    if (!USE_SUPABASE_BACKEND) {
      // On Vercel, file/memory persistence is ephemeral and would lose data.
      // Fail loudly so a misconfigured deployment is obvious.
      if (process.env.VERCEL && req.path !== '/api/health') {
        res.status(503).json({
          error:
            'Server storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel.',
        });
        return;
      }
      next();
      return;
    }
    if (req.path === '/api/health') {
      next();
      return;
    }
    void (async () => {
      try {
        await store.syncFromRemote();
      } catch (err) {
        console.error('[artelia] Supabase state load failed:', err);
        res.status(503).json({ error: 'Persistent storage is unavailable.' });
        return;
      }
      const originalEnd = res.end.bind(res);
      let ended = false;
      res.end = ((...args: Parameters<Response['end']>) => {
        if (ended) return res;
        ended = true;
        store
          .flushToRemote()
          .catch((err) =>
            console.error('[artelia] Supabase state save failed:', err),
          )
          .finally(() => originalEnd(...args));
        return res;
      }) as Response['end'];
      next();
    })();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'artelia-atelier',
      storage: USE_SUPABASE_BACKEND ? 'supabase' : 'file',
      supabase: isSupabaseServerConfigured,
      auth: USE_SUPABASE_AUTH ? 'supabase' : 'local',
      cloudinary: isCloudinaryConfigured,
    });
  });

  // Safe path-confined upload serving. In production media lives in Supabase
  // Storage, so legacy relative URLs are redirected to the public object.
  // `/api/uploads/:filename` is the Vercel-facing alias: /uploads/* is rewritten
  // there because serverless functions only live under /api.
  const serveUpload: express.RequestHandler = (req, res) => {
    const cleanName = path.basename(req.params.filename);
    if (USE_SUPABASE_BACKEND) {
      const publicUrl = getSupabasePublicUrl(`uploads/${cleanName}`);
      if (publicUrl) {
        res.redirect(302, publicUrl);
        return;
      }
    }
    const resolved = path.resolve(UPLOADS_DIR, cleanName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).end();
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  };
  app.get('/uploads/:filename', serveUpload);
  app.get('/api/uploads/:filename', serveUpload);

  app.get('/api/atelier', optionalAuth, (req: AuthedRequest, res) => {
    res.json(store.getSnapshot(req.userId ?? null));
  });

  app.get('/api/auth/me', optionalAuth, (req: AuthedRequest, res) => {
    if (!req.userId) {
      res.json({ session: null });
      return;
    }
    const profile = store.getProfileById(req.userId);
    if (!profile) {
      clearSessionCookie(req, res);
      res.json({ session: null });
      return;
    }
    res.json({
      session: {
        profile,
        token: signSessionToken(profile.id),
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/register', async (req, res) => {
    const body = req.body || {};

    // Production: credentials are owned by Supabase Auth. The service-role
    // admin client creates the confirmed user; the ARTÉLIA profile is stored
    // with the same id so login can map 1:1.
    if (USE_SUPABASE_AUTH && supabaseAdmin) {
      const pre = store.validateRegistration(body);
      if ('error' in pre) {
        res.status(400).json({ error: pre.error });
        return;
      }
      const password = String(body.password || '');
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: pre.email,
        password,
        email_confirm: true,
        user_metadata: {
          username: pre.username,
          display_name: pre.displayName,
        },
      });
      if (error || !data.user) {
        const duplicate = /already|exists|registered/i.test(error?.message || '');
        console.error('[artelia] Supabase Auth sign-up failed:', error?.message);
        res.status(400).json({
          error: duplicate
            ? 'An account with this email already exists.'
            : 'Could not create your account. Please try again.',
        });
        return;
      }
      const result = store.registerWithSupabaseIdentity(body, data.user.id);
      if ('error' in result) {
        await supabaseAdmin.auth.admin.deleteUser(data.user.id).catch(() => {});
        res.status(400).json({ error: result.error });
        return;
      }
      setSessionCookie(req, res, result.token);
      res.status(201).json(result);
      return;
    }

    const result = store.register(body);
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.status(201).json(result);
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = String(req.body?.email || '');
    const password = String(req.body?.password || '');

    if (USE_SUPABASE_AUTH && supabaseAuth) {
      const { data, error } = await supabaseAuth.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.user) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const profile = store.findProfileForAuthUser(data.user.id);
      if (!profile) {
        res.status(403).json({
          error:
            'This account is not linked to an ARTÉLIA profile yet. Please create an account instead.',
        });
        return;
      }
      const token = signSessionToken(profile.id);
      setSessionCookie(req, res, token);
      res.json({ profile, token });
      return;
    }

    const result = store.login(email, password);
    if ('error' in result) {
      res.status(401).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.json(result);
  });

  // Completes an OAuth (Google) sign-in initiated from the browser with
  // Supabase Auth. The browser finishes the Supabase redirect flow, then
  // posts the Supabase access token here. The token is verified with the
  // service-role client, the ARTÉLIA profile is linked or created, and the
  // normal session cookie is issued. The provider client secret never
  // touches this codebase; Supabase owns the OAuth exchange.
  app.post('/api/auth/oauth/session', async (req, res) => {
    const accessToken = String(req.body?.accessToken || '').trim();
    if (!accessToken) {
      res.status(400).json({ error: 'Missing OAuth access token.' });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({
        error: 'Supabase authentication is not configured on the server.',
      });
      return;
    }
    const { data, error: userError } = await supabaseAdmin.auth.getUser(
      accessToken,
    );
    if (userError || !data.user) {
      res.status(401).json({
        error: 'Your Google session expired or is invalid. Please try again.',
      });
      return;
    }
    const user = data.user;
    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    const email = String(user.email || '');
    const fallbackName = email.includes('@') ? email.split('@')[0] : '';
    const result = store.signInWithOAuthIdentity({
      id: user.id,
      email,
      displayName: String(
        meta.full_name || meta.name || fallbackName || 'New Artist',
      ),
      avatarUrl: String(meta.avatar_url || meta.picture || ''),
    });
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.json(result);
  });

  app.patch('/api/profiles/me', requireAuth, async (req: AuthedRequest, res) => {
    const result = store.updateProfile(req.userId!, req.body || {});
    if ('error' in result) {
      const status = result.error === 'Profile not found.' ? 404 : 400;
      res.status(status).json({ error: result.error });
      return;
    }
    if (result.orphanedMedia?.length) {
      await destroyCloudinaryAssets(result.orphanedMedia);
    }
    res.json({ profile: result.profile });
  });

  // Marks onboarding as completed for the authenticated user's profile.
  // Marks the flag on the database-backed profile record; the user must not
  // be able to set it through the generic profile PATCH.
  app.post('/api/profiles/me/onboarding/complete', requireAuth, (req: AuthedRequest, res) => {
    const result = store.completeOnboarding(req.userId!);
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/profiles/me/achievements', requireAuth, (req: AuthedRequest, res) => {
    const result = store.createAchievement(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/profiles/me/achievements/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.updateAchievement(
      req.userId!,
      String(req.params.id),
      req.body || {},
    );
    if ('error' in result) {
      const status = result.error.includes('own') ? 403 : 400;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.delete('/api/profiles/me/achievements/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.deleteAchievement(req.userId!, String(req.params.id));
    if ('error' in result) {
      const status = result.error.includes('own') ? 403 : 404;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/profiles/:id/follow', requireAuth, (req: AuthedRequest, res) => {
    const result = store.toggleFollow(req.userId!, String(req.params.id));
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/profiles/:id/block', requireAuth, (req: AuthedRequest, res) => {
    const result = store.toggleBlock(req.userId!, String(req.params.id));
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  // Issues a short-lived signed Cloudinary upload for the signed-in user. The
  // browser uploads directly to Cloudinary; the API secret never leaves the
  // server and the public_id is confined to the user's own folder.
  app.post('/api/uploads/sign', requireAuth, (req: AuthedRequest, res) => {
    const mimeType = String(req.body?.mimeType || '');
    if (!ALLOWED_UPLOAD_MIME[mimeType]) {
      res.status(400).json({
        error:
          'Unsupported file format. Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM, MP3, WAV, GLB, or PDF.',
      });
      return;
    }
    if (!isCloudinaryConfigured) {
      res.status(503).json({
        error:
          'Media storage is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to the server environment.',
      });
      return;
    }
    const signed = createCloudinaryUploadSignature(req.userId!, mimeType);
    if (!signed) {
      res.status(502).json({ error: 'Unable to prepare media storage.' });
      return;
    }
    res.status(201).json({ ...signed, mimeType });
  });

  // Server-side upload fallback for small files. Uses Cloudinary when configured
  // and the local disk only in local development.
  app.post('/api/upload', requireAuth, async (req: AuthedRequest, res) => {
    const { mimeType, dataBase64 } = req.body || {};
    const ext = ALLOWED_UPLOAD_MIME[String(mimeType || '')];
    if (!ext) {
      res.status(400).json({
        error:
          'Unsupported file format. Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM, MP3, WAV, GLB, or PDF.',
      });
      return;
    }
    if (typeof dataBase64 !== 'string' || !dataBase64) {
      res.status(400).json({ error: 'Missing file payload.' });
      return;
    }
    const base64Clean = dataBase64.includes(',')
      ? dataBase64.split(',').pop() || ''
      : dataBase64;
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
      return;
    }
    if (!matchesMimeSignature(String(mimeType), buffer)) {
      res.status(400).json({ error: 'File contents do not match the declared media type.' });
      return;
    }

    if (isCloudinaryConfigured) {
      const uploaded = await uploadBufferToCloudinary(
        buffer,
        String(mimeType),
        req.userId!,
      );
      if (!uploaded) {
        res.status(502).json({ error: 'Media storage upload failed.' });
        return;
      }
      res.status(201).json(uploaded);
      return;
    }

    if (USE_SUPABASE_BACKEND) {
      res.status(503).json({
        error:
          'Media storage is not configured. Add Cloudinary credentials to the server environment.',
      });
      return;
    }

    const fileName = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${fileName}`, mimeType });
  });

  // Explicit cleanup when a user removes media before saving. Only assets inside
  // the caller's own Cloudinary folder can be deleted.
  app.post('/api/uploads/delete', requireAuth, async (req: AuthedRequest, res) => {
    const publicId = String(req.body?.publicId || '');
    if (!isCloudinaryConfigured) {
      res.json({ deleted: false });
      return;
    }
    if (!isOwnedCloudinaryPublicId(publicId, req.userId!)) {
      res.status(403).json({ error: 'You can only delete your own media.' });
      return;
    }
    const deleted = await destroyCloudinaryAsset(
      publicId,
      String(req.body?.mimeType || ''),
    );
    res.json({ deleted });
  });

  app.post('/api/artworks', requireAuth, (req: AuthedRequest, res) => {
    const result = store.createArtwork(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/artworks/:id', requireAuth, async (req: AuthedRequest, res) => {
    const result = store.updateArtwork(req.userId!, String(req.params.id), req.body || {});
    if ('error' in result) {
      const status = result.error.includes('own')
        ? 403
        : result.error.includes('not found')
          ? 404
          : 400;
      res.status(status).json({ error: result.error });
      return;
    }
    if (result.orphanedMedia?.length) {
      await destroyCloudinaryAssets(result.orphanedMedia);
    }
    res.json({ artwork: result.artwork });
  });

  app.delete('/api/artworks/:id', requireAuth, async (req: AuthedRequest, res) => {
    const result = store.deleteArtwork(req.userId!, String(req.params.id));
    if ('error' in result) {
      const status = result.error.includes('own') ? 403 : 404;
      res.status(status).json({ error: result.error });
      return;
    }
    if (result.orphanedMedia?.length) {
      await destroyCloudinaryAssets(result.orphanedMedia);
    }
    res.json({ deleted: result.deleted });
  });

  app.post('/api/artworks/:id/like', requireAuth, (req: AuthedRequest, res) => {
    const result = store.toggleLike(req.userId!, String(req.params.id));
    if (!result) {
      res.status(404).json({ error: 'Artwork not found.' });
      return;
    }
    res.json(result);
  });

  app.post('/api/artworks/:id/comments', requireAuth, (req: AuthedRequest, res) => {
    const { body, isCritique } = req.body || {};
    const result = store.addComment(
      req.userId!,
      String(req.params.id),
      String(body || ''),
      Boolean(isCritique),
    );
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.post('/api/collections', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, initialArtworkId } = req.body || {};
    const result = store.createCollection(
      req.userId!,
      String(title || ''),
      String(description || ''),
      initialArtworkId ? String(initialArtworkId) : undefined,
    );
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.post('/api/collections/:id/items', requireAuth, (req: AuthedRequest, res) => {
    const { artworkId } = req.body || {};
    const result = store.toggleCollectionArtwork(
      req.userId!,
      String(req.params.id),
      String(artworkId || ''),
    );
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
    const { recipientId } = req.body || {};
    const result = store.openOrCreateConversation(req.userId!, String(recipientId || ''));
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    broadcastToParticipants(result.conversation.participantIds, {
      type: 'conversation:updated',
      payload: result.conversation,
    });
    res.status(201).json(result);
  });

  app.post('/api/conversations/:id/accept', requireAuth, (req: AuthedRequest, res) => {
    const conv = store.acceptConversation(req.userId!, String(req.params.id));
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    broadcastToParticipants(conv.participantIds, {
      type: 'conversation:updated',
      payload: conv,
    });
    res.json({ conversation: conv });
  });

  app.post('/api/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
    const result = store.sendMessage(req.userId!, String(req.params.id), req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    broadcastToParticipants(result.conversation.participantIds, {
      type: 'message:created',
      payload: {
        conversationId: result.conversation.id,
        message: result.message,
      },
    });
    res.status(201).json(result);
  });

  app.post('/api/commissions', requireAuth, (req: AuthedRequest, res) => {
    const result = store.createCommissionRequest(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    broadcastToParticipants(result.conversation.participantIds, {
      type: 'commission:created',
      payload: result,
    });
    res.status(201).json(result);
  });

  app.patch('/api/commissions/:id', requireAuth, (req: AuthedRequest, res) => {
    const { status } = req.body || {};
    const updated = store.updateCommissionStatus(req.userId!, String(req.params.id), status);
    if (!updated) {
      res.status(404).json({ error: 'Commission not found or unauthorized.' });
      return;
    }
    res.json({ commission: updated });
  });

  app.post('/api/opportunities', requireAuth, (req: AuthedRequest, res) => {
    const result = store.createOpportunity(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.post('/api/opportunities/:id/apply', requireAuth, (req: AuthedRequest, res) => {
    const { portfolioUrl, proposal } = req.body || {};
    const result = store.applyToOpportunity(
      req.userId!,
      String(req.params.id),
      String(portfolioUrl || ''),
      String(proposal || ''),
    );
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/preferences/feed', requireAuth, (req: AuthedRequest, res) => {
    const result = store.updateFeedPreferences(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/community/posts', requireAuth, (req: AuthedRequest, res) => {
    const result = store.createCommunityPost(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/community/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.updateCommunityPost(
      req.userId!,
      String(req.params.id),
      req.body || {},
    );
    if ('error' in result) {
      const status = result.error.includes('own')
        ? 403
        : result.error.includes('not found')
          ? 404
          : 400;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.delete('/api/community/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.deleteCommunityPost(req.userId!, String(req.params.id));
    if ('error' in result) {
      const status = result.error.includes('own') ? 403 : 404;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/community/posts/:id/react', requireAuth, (req: AuthedRequest, res) => {
    const result = store.toggleCommunityReaction(req.userId!, String(req.params.id));
    if ('error' in result) {
      const status = result.error.includes('not found') ? 404 : 400;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/community/posts/:id/comments', requireAuth, (req: AuthedRequest, res) => {
    const result = store.addCommunityComment(
      req.userId!,
      String(req.params.id),
      req.body || {},
    );
    if ('error' in result) {
      const status = result.error.includes('not found') ? 404 : 400;
      res.status(status).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.delete('/api/community/comments/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.deleteCommunityComment(req.userId!, String(req.params.id));
    if ('error' in result) {
      const status = result.error.includes('own') ? 403 : 404;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/community/collaborations', requireAuth, (req: AuthedRequest, res) => {
    const result = store.createCollaborationRequest(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/community/collaborations/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.updateCollaborationRequest(
      req.userId!,
      String(req.params.id),
      req.body || {},
    );
    if ('error' in result) {
      const status = result.error.includes('own')
        ? 403
        : result.error.includes('not found')
          ? 404
          : 400;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.delete('/api/community/collaborations/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.deleteCollaborationRequest(req.userId!, String(req.params.id));
    if ('error' in result) {
      const status = result.error.includes('own') ? 403 : 404;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
    const { targetType, targetId, reason } = req.body || {};
    const result = store.createReport(
      req.userId!,
      targetType,
      String(targetId || ''),
      String(reason || ''),
    );
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  if (options.attachFrontend) {
    await options.attachFrontend(app);
  }

  // Explicit error handler so a thrown route never leaves the Vercel Function
  // in an undefined state.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[artelia] Unhandled API error:', err);
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
