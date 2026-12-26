import 'dotenv/config';
import express from 'express';
import http from 'http';
import net from 'net';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { createApp, type BroadcastFn } from './app.ts';
import { store, verifySessionToken } from './store.ts';

function isPortAvailable(port: number, host?: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, host, () => {
      probe.close(() => resolve(true));
    });
  });
}

async function findAvailablePort(start: number, host?: string): Promise<number> {
  for (let port = start; port < start + 50; port += 1) {
    if (await isPortAvailable(port, host)) return port;
  }
  throw new Error(`No available port found starting from ${start}.`);
}

async function startServer() {
  // An explicit PORT always wins; otherwise fall back to the next free port so
  // `npm run dev` still works when another app is using 3000.
  const explicitPort = process.env.PORT ? Number(process.env.PORT) : null;
  const port = explicitPort ?? (await findAvailablePort(3000, '0.0.0.0'));
  // Vite binds its HMR WebSocket on the default dual-stack host, so probe
  // without a host to catch listeners on either IPv4 or IPv6.
  const hmrPort = await findAvailablePort(24678);

  const app = await createApp({
    broadcast: createBroadcast(),
    attachFrontend: async (expressApp) => {
      if (process.env.NODE_ENV === 'production') {
        const distDir = path.resolve(process.cwd(), 'dist');
        expressApp.use(express.static(distDir));
        expressApp.get('*', (_req, res) => {
          res.sendFile(path.join(distDir, 'index.html'));
        });
        return;
      }
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          ws: process.env.DISABLE_HMR === 'true' ? false : { port: hmrPort },
        },
        appType: 'spa',
      });
      expressApp.use(vite.middlewares);
    },
  });

  const server = http.createServer(app);
  attachWebSockets(server);

  server.listen(port, '0.0.0.0', () => {
    if (port !== 3000) {
      console.log('Port 3000 is already in use; using the next available port.');
    }
    console.log(`ARTÉLIA server listening on http://localhost:${port}`);
  });
}

function createBroadcast(): BroadcastFn {
  const socketsByUser = new Map<string, Set<WebSocket>>();
  broadcastRegistry = socketsByUser;
  return (participantIds, event) => {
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
  };
}

let broadcastRegistry: Map<string, Set<WebSocket>> | null = null;

function attachWebSockets(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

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

      const socketsByUser = broadcastRegistry;
      if (!socketsByUser) {
        ws.close(4002, 'Realtime unavailable');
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
}

startServer();
