import { afterAll, beforeAll, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle } from '../src/server/api.ts';
import type { DeltaList } from '../src/types.ts';

// Two checkouts with changes, one of them missing an object git needs for its
// diff (as in an offline partial clone), and a gh that fails.
let home: string;
const path = process.env.PATH;
beforeAll(() => {
  home = mkdtempSync(join(tmpdir(), 'pridm-listing-'));
  const bin = join(home, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho offline >&2\nexit 1\n');
  chmodSync(join(bin, 'gh'), 0o755);
  process.env.PATH = `${bin}:${path}`;
  process.env.PRIDM_HOME = home;

  const roots = join(home, 'projects');
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
  for (const name of ['good', 'broken']) {
    const repo = join(roots, name);
    mkdirSync(repo, { recursive: true });
    git(repo, 'init', '-q', '-b', 'main');
    writeFileSync(join(repo, 'a.txt'), 'one\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-qm', 'one');
    git(repo, 'checkout', '-qb', 'work');
    writeFileSync(join(repo, 'a.txt'), 'two\n');
    git(repo, 'commit', '-qam', 'two');
  }
  const blob = git(join(roots, 'broken'), 'rev-parse', 'main:a.txt').trim();
  rmSync(join(roots, 'broken', '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
  writeFileSync(join(home, 'state.json'), JSON.stringify({ scanRoots: [roots] }));
});
afterAll(() => {
  process.env.PATH = path;
  delete process.env.PRIDM_HOME;
  rmSync(home, { recursive: true });
});

test("a checkout git can't read is a warning, not a failed dashboard", async () => {
  let status = 200;
  let body = '';
  const res = {
    set statusCode(s: number) { status = s; },
    setHeader() {},
    end(b: string) { body = b; },
  } as unknown as ServerResponse;
  await handle({ method: 'GET' } as never, res, '/deltas');
  expect(status).toBe(200);
  const list = JSON.parse(body) as DeltaList;
  expect(list.deltas.map((d) => d.delta.local?.path.split('/').pop())).toEqual(['good']);
  expect(list.warnings).toHaveLength(2);
  expect(list.warnings[0]).toStartWith("Couldn't load your PRs");
  expect(list.warnings[1]).toContain('/broken: ');
});
