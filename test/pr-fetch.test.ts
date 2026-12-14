import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect, numberedId, prOnlyDelta, type Checkout } from '../src/server/discover.ts';
import { git } from '../src/server/exec.ts';
import type { Pr } from '../src/server/prs.ts';
import { DEFAULT_CATEGORIES } from '../src/types.ts';

const REPO = 'github.com/o/r';
let dir: string;
let clone: Checkout;
let pr: Pr;

// A stacked PR whose base branch was deleted after the merge, read from a clone
// made before any of it existed.
beforeAll(async () => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'pridm-')));
  const origin = join(dir, 'origin');
  const commit = async (file: string) => {
    writeFileSync(join(origin, file), `${file}\n`);
    await git(origin, ['add', '.']);
    await git(origin, ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', file]);
    return (await git(origin, ['rev-parse', 'HEAD'])).trim();
  };
  await git(dir, ['init', '-q', '-b', 'main', origin]);
  await commit('main.ts');
  await git(dir, ['clone', '-q', origin, 'clone']);
  await git(origin, ['switch', '-qc', 'base']);
  const baseSha = await commit('base.ts');
  await git(origin, ['switch', '-qc', 'head']);
  const headSha = await commit('head.ts');
  await git(origin, ['update-ref', 'refs/pull/1/head', headSha]);
  await git(origin, ['switch', '-q', 'main']);
  await git(origin, ['branch', '-qD', 'base', 'head']);

  clone = { ...(await inspect(join(dir, 'clone'))), remotes: new Map([[REPO, 'origin']]) };
  pr = {
    repo: REPO, headRepo: REPO, repoUrl: `https://${REPO}`, number: 1, title: 'Head', url: `https://${REPO}/pull/1`, author: 'me',
    state: 'merged', updatedAt: '', headRef: 'head', headSha, baseRef: 'base', baseSha,
  };
});
afterAll(() => rmSync(dir, { recursive: true }));

test("a merged PR whose base branch is gone shows only its own changes", async () => {
  const d = await prOnlyDelta(pr, clone, DEFAULT_CATEGORIES, numberedId(REPO, 1));
  if (typeof d === 'string') throw new Error(d);
  expect(d.stats.map((f) => f.path)).toEqual(['head.ts']);
  expect(d.delta.id).toBe('github.com/o/r#1');
  expect(d.delta.pr?.state).toBe('merged');
});
