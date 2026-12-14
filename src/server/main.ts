// `dor tool pridm`: builds the page if its source changed, serves it, and tells
// Dormouse where it is. Outside Dormouse, open the address it prints.

import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { announceTool, tellHost } from '@dor-tools/scaffold/server';
import { toolAnnouncement } from '@dor-tools/scaffold/shared';
import { build } from 'vite';
import type { DeltaId } from '../types.ts';
import { routeHash } from '../ui/route.ts';
import { startPridm } from './tool.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const dist = join(root, 'dist');

// What the page is built from. bun.lock stands for node_modules.
const SOURCES = ['index.html', 'vite.config.ts', 'bun.lock', 'src'];

function newest(path: string): number {
  const stat = statSync(path);
  if (!stat.isDirectory()) return stat.mtimeMs;
  // A folder's own time changes when a file in it is deleted or renamed.
  return Math.max(stat.mtimeMs, ...readdirSync(path).map((name) => newest(join(path, name))));
}

const page = join(dist, 'index.html');
if (!existsSync(page) || statSync(page).mtimeMs < Math.max(...SOURCES.map((s) => newest(join(root, s))))) {
  await build({ root, logLevel: 'warn', build: { chunkSizeWarningLimit: Infinity } });
}

// Announcing a new path makes Dormouse move the page there. It ignores a path
// it was already told, so `n` makes each one new: asking for the same delta
// again works after you've clicked away from it.
let n = 0;
const go = (id: DeltaId) => {
  const path = `${tool.prefix}?n=${++n}${routeHash({ page: 'delta', id, open: [] })}`;
  tellHost((key) => toolAnnouncement({ port: tool.port, path }, key, { title: 'pridm' }));
};

// Exits at once when stopped, rather than waiting on a git fetch.
const tool = await startPridm(dist, { go, release: async () => process.exit(0) });
announceTool({ ...tool, path: tool.prefix }, 'pridm');
console.log(`pridm is at http://127.0.0.1:${tool.port}${tool.prefix}`);
