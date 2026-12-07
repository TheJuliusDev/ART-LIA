import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  signSessionToken,
  store,
  UPLOADS_DIR,
  verifySessionToken,
} from './server/store.ts';

interface AuthedRequest extends Request {
  userId?: string | null;
}

const SESSION_COOKIE_NAME = 'artelia_session';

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
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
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
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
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
      return new URL(origin).host === String(host);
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  const socketsByUser = new Map<string, Set<WebSocket>>();

  function broadcastToParticipants(
    participantIds: string[],
    event: { type: string; payload: unknown },
  ) {
    const serialized = JSON.stringify(event);
    for (const pid of participantIds) {
      const set = socketsByUser.get(pid);
      if (!set) continue;
      for (const ws of set) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(serialized);
        }
      }
    }
  }

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    if (reqUrl.pathname !== '/ws') return;

    wss.handleUpgrade(request, socket, head, (ws) => {
      const token = reqUrl.searchParams.get('token') || undefined;
      const userId = verifySessionToken(token);
      if (!userId || !store.getProfileById(userId)) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      if (!socketsByUser.has(userId)) {
        socketsByUser.set(userId, new Set());
      }
      socketsByUser.get(userId)!.add(ws);

      ws.send(JSON.stringify({ type: 'presence:connected', payload: { userId } }));

      ws.on('close', () => {
        const set = socketsByUser.get(userId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) socketsByUser.delete(userId);
        }
      });
    });
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'artelia-atelier' });
  });

  // Safe path-confined upload serving
  app.get('/uploads/:filename', (req, res) => {
    const cleanName = path.basename(req.params.filename);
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
  });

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

  app.post('/api/auth/register', (req, res) => {
    const result = store.register(req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.status(201).json(result);
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const result = store.login(String(email || ''), String(password || ''));
    if ('error' in result) {
      res.status(401).json({ error: result.error });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.json(result);
  });

  app.post('/api/auth/switch-demo', (req, res) => {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SWITCH !== 'true') {
      res.status(403).json({ error: 'Quick profile switching is disabled in production.' });
      return;
    }
    const { profileId } = req.body || {};
    const result = store.switchDemoProfile(String(profileId || ''));
    if (!result) {
      res.status(404).json({ error: 'Demo profile not found.' });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.json(result);
  });

  app.patch('/api/profiles/me', requireAuth, (req: AuthedRequest, res) => {
    const result = store.updateProfile(req.userId!, req.body || {});
    if ('error' in result) {
      const status = result.error === 'Profile not found.' ? 404 : 400;
      res.status(status).json({ error: result.error });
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

  app.post('/api/upload', requireAuth, (req: AuthedRequest, res) => {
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

    const fileName = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${fileName}`, mimeType });
  });

  app.post('/api/artworks', requireAuth, (req: AuthedRequest, res) => {
    const result = store.createArtwork(req.userId!, req.body || {});
    if ('error' in result) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  app.patch('/api/artworks/:id', requireAuth, (req: AuthedRequest, res) => {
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
    res.json(result);
  });

  app.delete('/api/artworks/:id', requireAuth, (req: AuthedRequest, res) => {
    const result = store.deleteArtwork(req.userId!, String(req.params.id));
    if ('error' in result) {
      const status = result.error.includes('own') ? 403 : 404;
      res.status(status).json({ error: result.error });
      return;
    }
    res.json(result);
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

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`ARTÉLIA server listening on http://localhost:${port}`);
  });
}

startServer();
