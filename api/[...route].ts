import type { IncomingMessage, ServerResponse } from 'http';
import { createApp } from '../server/app.ts';

// Vercel dynamic catch-all route: api/[...route].ts matches every /api/* path
// natively, so Express receives the original request URL without any rewrite.
// (vercel.json rewrites would hand the function the *destination* path instead.)
const appPromise = createApp();

// Vercel can run several requests concurrently inside one Fluid instance.
// Store hydration + flush is serialized so concurrent writes cannot clobber
// each other's JSON state.
let queue: Promise<void> = Promise.resolve();

function dispatch(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    res.on('finish', done);
    res.on('close', done);

    appPromise
      .then((app) => {
        app(req as never, res as never);
      })
      .catch((err) => {
        console.error('[artelia] Failed to start API:', err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Internal server error.' }));
        } else if (!res.writableEnded) {
          res.end();
        }
      });
  });
}

export default function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const task = queue.then(() => dispatch(req, res));
  queue = task.catch(() => {});
  return task;
}
