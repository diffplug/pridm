import { expect, test } from 'bun:test';
import { findDelta } from '../src/server/discover.ts';
import type { DeltaSummary } from '../src/types.ts';

const delta = (repo: string, branch: string, pr?: number, prRepo = repo) =>
  ({
    delta: { id: `${repo}:${branch}`, repo, branch, pr: pr ? { number: pr, url: `https://${prRepo}/pull/${pr}` } : null },
  }) as DeltaSummary;

const UP = 'github.com/up/r';
const FORK = 'github.com/me/r';
const list = [delta(UP, 'a', 9), delta(FORK, 'b'), delta(FORK, 'c', 7, UP), delta('github.com/o/other', 'a', 9)];
const here = { id: `${FORK}:b`, repo: FORK, remotes: new Map([[FORK, 'origin'], [UP, 'upstream']]) };
const id = (target: string, from: typeof here | null = here) => findDelta(list, target, from)?.delta.id;

test("a PR's URL, from anywhere", () => {
  expect(id('https://github.com/o/other/pull/9', null)).toBe('github.com/o/other:a');
  expect(id('https://github.com/o/other/pull/9/files', null)).toBe('github.com/o/other:a');
  expect(id('https://github.com/o/other/pull/90', null)).toBeUndefined();
});

test("a PR's number, in this repo or the one it was forked from", () => {
  expect(id('7')).toBe(`${FORK}:c`);
  expect(id('#9')).toBe(`${UP}:a`);
  expect(id('8')).toBeUndefined();
  expect(id('9', null)).toBeUndefined();
});

test('a branch, or the checkout itself', () => {
  expect(id('c')).toBe(`${FORK}:c`);
  expect(id('')).toBe(`${FORK}:b`);
  expect(id('nope')).toBeUndefined();
});
