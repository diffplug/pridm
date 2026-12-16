// `dor tool pridm [<PR delta id>]`: builds the page if its source changed,
// serves it, and tells Dormouse where it is. Outside Dormouse, open the address
// it prints. Given a PR, as a queue opens one in a pane of its own (panes.ts),
// the page starts on it.

import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { announceTool, tellHost } from '@dor-tools/scaffold/server';
import { toolAnnouncement } from '@dor-tools/scaffold/shared';
import { build } from 'vite';
import { routeHash, type Route } from '../ui/route.ts';
import { parseNumberedId } from './discover.ts';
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
const go = (route: Route) => {
  const path = `${tool.prefix}?n=${++n}${routeHash(route)}`;
  tellHost((key) => toolAnnouncement({ port: tool.port, path }, key, { title: 'pridm' }));
};

// Exits at once when stopped, rather than waiting on a git fetch.
const tool = await startPridm(dist, { go, release: async () => process.exit(0) });
const pr = process.argv[2] ? parseNumberedId(process.argv[2]) : null;
if (process.argv[2] && !pr) console.error(`${process.argv[2]} isn't a PR, like github.com/owner/repo#123, so this shows the dashboard`);
announceTool({ ...tool, path: pr ? `${tool.prefix}${routeHash({ page: 'delta', id: process.argv[2]!, open: [] })}` : tool.prefix }, pr ? `pridm #${pr.number}` : 'pridm');
console.log(`pridm is at http://127.0.0.1:${tool.port}${tool.prefix}`);
