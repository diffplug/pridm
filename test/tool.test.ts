import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { ToolServer } from '@dor-tools/scaffold/server';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { state } from '../src/server/config.ts';
import { startPridm } from '../src/server/tool.ts';

let home: string;
let tool: ToolServer;
let origin: string;
let page: string;
beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'pridm-'));
  process.env.PRIDM_HOME = home;
  const dist = join(home, 'dist');
  mkdirSync(join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dist, 'index.html'), '<p>page</p>');
  writeFileSync(join(dist, 'assets', 'a.js'), 'a');
  writeFileSync(join(home, 'outside.js'), 'secret');
  tool = await startPridm(dist);
  origin = `http://127.0.0.1:${tool.port}`;
  page = origin + tool.prefix;
});
afterAll(async () => {
  await tool.close();
  delete process.env.PRIDM_HOME;
  rmSync(home, { recursive: true });
});

const focus = (from: string | undefined) =>
  fetch(`${page}api/focus/${encodeURIComponent('github.com/o/r:a')}`, {
    method: 'POST',
    body: '{"focus":"pinned"}',
    headers: from ? { Origin: from } : {},
  });

test('serves the page and its files', async () => {
  expect(await (await fetch(page)).text()).toBe('<p>page</p>');
  const js = await fetch(`${page}assets/a.js`);
  expect(js.headers.get('content-type')).toStartWith('text/javascript');
  expect((await fetch(`${page}assets/b.js`)).status).toBe(404);
});

test('nothing is served without the unguessable path', async () => {
  for (const path of ['/', '/index.html', '/api/deltas']) expect((await fetch(origin + path)).status).toBe(403);
});

test('only files in dist are served', async () => {
  for (const path of ['..%2foutside.js', '%2e%2e/outside.js', 'assets', 'assets//a.js']) {
    const res = await fetch(page + path);
    expect(res.status).not.toBe(200);
  }
});

test('only its own page can pin', async () => {
  expect((await focus('http://localhost:1')).status).toBe(403);
  expect((await focus(undefined)).status).toBe(403);
  expect(state().focus).toEqual({});
  expect((await focus(origin)).status).toBe(200);
  expect(state().focus).toEqual({ 'github.com/o/r:a': 'pinned' });
});
