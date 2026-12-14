// `dor tool pridm`: builds the page if its source changed, serves it, and tells
// Dormouse where it is. Outside Dormouse, open the address it prints.

import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { announceTool } from '@dor-tools/scaffold/server';
import { build } from 'vite';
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

// Exits at once when stopped, rather than waiting on a git fetch.
const tool = await startPridm(dist, async () => process.exit(0));
announceTool({ ...tool, path: tool.prefix }, 'pridm');
console.log(`pridm is at http://127.0.0.1:${tool.port}${tool.prefix}`);
