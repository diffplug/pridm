// Serves the built page and the /api routes as a Dor Tool: on loopback, under
// an address no other page can guess, since it shows code from private repos.
// See specs/stack.md#as-a-dor-tool.

import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { reply, resolveInside, startToolServer, type ToolServer } from '@dor-tools/scaffold/server';
import { HttpError, pathSegments } from '@dor-tools/scaffold/shared';
import type { Route } from '../ui/route.ts';
import { handle } from './api.ts';

// Inline scripts are for Dormouse, which adds one to carry its theme to the page.
// Inline styles are for Monaco. Images in a rendered markdown diff can be from anywhere.
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf',
};

export function startPridm(dist: string, { go, release }: { go?: (route: Route) => void; release?: () => Promise<void> } = {}): Promise<ToolServer> {
  return startToolServer({
    csp: CSP,
    post: true,
    unavailable: 'Something went wrong in pridm',
    release,
    route: async (req, res, prefix) => {
      const path = req.url!.slice(prefix.length).split('?')[0]!;
      if (path.startsWith('api/')) return handle(req, res, path.slice('api'.length), go);
      if (req.method === 'POST') throw new HttpError(404);
      const segments = pathSegments(path || 'index.html', { strict: true });
      const file = segments && resolveInside(dist, segments);
      const type = file && TYPES[extname(file)];
      if (!type) throw new HttpError(404);
      const body = await readFile(file).catch(() => {
        throw new HttpError(404);
      });
      reply(res, 200, body, type);
    },
  });
}
