import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { done, refusal } from '../src/shared/review.ts';
import { listQueues, placeIn, queueProblem, readQueue, validRepo, viewer, yourReview } from '../src/server/queues.ts';
import type { PrStatus, ReviewQueue } from '../src/types.ts';

const HEAD = 'b'.repeat(40);
const OLD = 'a'.repeat(40);

const pr = (over: Partial<PrStatus> = {}): PrStatus => ({
  number: 7, title: 'Fix it', url: 'https://github.com/o/r/pull/7', author: 'someone', state: 'open', headSha: HEAD,
  updatedAt: '', additions: 1, deletions: 1, ci: 'success', conflicting: false, yourReview: null, ...over,
});
const approved = { state: 'APPROVED' as const, sha: HEAD };

test('merge needs your approval on the head you saw, and green checks', () => {
  const merge = { action: 'merge' as const, sha: HEAD };
  expect(refusal(merge, pr(), 'me')).toBe("You haven't approved #7");
  expect(refusal(merge, pr({ yourReview: { state: 'APPROVED', sha: OLD } }), 'me')).toBe('You approved an earlier commit. Approve this one first');
  expect(refusal(merge, pr({ yourReview: approved, ci: 'failure' }), 'me')).toBe('Its checks failed');
  expect(refusal(merge, pr({ yourReview: approved, ci: 'pending' }), 'me')).toBe('Its checks are still running');
  expect(refusal(merge, pr({ yourReview: approved, ci: null }), 'me')).toBe('It has no checks');
  expect(refusal(merge, pr({ yourReview: approved, conflicting: true }), 'me')).toBe('#7 conflicts with its base');
  expect(refusal(merge, pr({ yourReview: approved, state: 'draft' }), 'me')).toBe('#7 is a draft');
  expect(refusal(merge, pr({ yourReview: approved }), 'me')).toBeNull();
});

test('nothing is done to a PR that moved past the head you saw', () => {
  for (const action of ['approve', 'request-changes', 'comment', 'close', 'merge'] as const) {
    expect(refusal({ action, sha: OLD, body: 'x' }, pr({ yourReview: approved }), 'me')).toBe('#7 was pushed to after you loaded it. Reload to see the new commits');
  }
});

test('approve, request changes, comment, close', () => {
  expect(refusal({ action: 'approve', sha: HEAD }, pr(), 'me')).toBeNull();
  expect(refusal({ action: 'approve', sha: HEAD }, pr({ author: 'me' }), 'me')).toBe("GitHub doesn't let you review your own PR");
  expect(refusal({ action: 'merge', sha: HEAD }, pr({ author: 'me' }), 'me')).toBe("You can't approve your own PR here, so merge it on GitHub");
  expect(refusal({ action: 'request-changes', sha: HEAD, body: '  ' }, pr(), 'me')).toBe('Say what to change');
  expect(refusal({ action: 'request-changes', sha: HEAD, body: 'Add a test' }, pr(), 'me')).toBeNull();
  expect(refusal({ action: 'comment', sha: HEAD }, pr(), 'me')).toBe('Write a comment first');
  expect(refusal({ action: 'close', sha: HEAD }, pr(), 'me')).toBeNull();
  expect(refusal({ action: 'close', sha: HEAD }, pr({ state: 'merged' }), 'me')).toBe('#7 is already merged');
});

test('a PR is done once settled, or reviewed by you since its last push', () => {
  expect(done(null)).toBe(true);
  expect(done(pr())).toBe(false);
  expect(done(pr({ state: 'closed' }))).toBe(true);
  expect(done(pr({ yourReview: approved }))).toBe(true);
  expect(done(pr({ yourReview: { state: 'CHANGES_REQUESTED', sha: HEAD } }))).toBe(true);
  expect(done(pr({ yourReview: { state: 'CHANGES_REQUESTED', sha: OLD } }))).toBe(false);
  expect(done(pr({ yourReview: { state: 'COMMENTED', sha: HEAD } }))).toBe(false);
});

test('a comment after an approval leaves the approval standing', () => {
  const r = (state: 'APPROVED' | 'COMMENTED' | 'CHANGES_REQUESTED', oid: string) => ({ state, commit: { oid } });
  expect(yourReview([r('APPROVED', OLD), r('COMMENTED', HEAD)])).toEqual({ state: 'APPROVED', sha: OLD });
  expect(yourReview([r('APPROVED', OLD), r('CHANGES_REQUESTED', HEAD)])).toEqual({ state: 'CHANGES_REQUESTED', sha: HEAD });
  expect(yourReview([r('COMMENTED', HEAD)])).toEqual({ state: 'COMMENTED', sha: HEAD });
  expect(yourReview([])).toBeNull();
});

const queue: ReviewQueue = {
  repo: 'github.com/o/r',
  writtenAt: '2026-12-15T12:00:00Z',
  groups: [
    { title: 'Bumps', prs: [{ number: 3, headSha: HEAD, advice: 'approve', note: '' }, { number: 1, headSha: HEAD, advice: 'approve', note: '' }] },
    { title: 'Features', prs: [{ number: 2, headSha: HEAD, advice: 'discuss', note: 'Big' }] },
  ],
};

test("a PR's place in its queue runs across groups", () => {
  expect(placeIn(queue, 1)).toEqual({ repo: 'github.com/o/r', group: 'Bumps', item: queue.groups[0]!.prs[1]!, position: 2, total: 3, prev: 3, next: 2 });
  expect(placeIn(queue, 3)).toMatchObject({ position: 1, prev: null, next: 1 });
  expect(placeIn(queue, 2)).toMatchObject({ group: 'Features', position: 3, prev: 1, next: null });
  expect(placeIn(queue, 9)).toBeNull();
});

test('what an agent got wrong in a queue', () => {
  expect(queueProblem(queue)).toBeNull();
  expect(queueProblem([])).toBe('writtenAt should be an ISO time');
  expect(queueProblem({ writtenAt: '' })).toBe('groups should be a list');
  const twice = { ...queue, groups: [...queue.groups, { title: 'Again', prs: [{ number: 3, headSha: HEAD, advice: 'close', note: '' }] }] };
  expect(queueProblem(twice)).toBe('#3 is in the queue twice');
  const advice = { ...queue, groups: [{ title: 'x', prs: [{ number: 4, headSha: HEAD, advice: 'merge', note: '' }] }] };
  expect(queueProblem(advice)).toBe('groups[0].prs[0].advice should be one of approve, changes, close, discuss');
});

test('a repo key never leaves the queues folder', () => {
  expect(validRepo('github.com/diffplug/spotless')).toBe(true);
  expect(validRepo('github.com/../../etc')).toBe(false);
  expect(validRepo('spotless')).toBe(false);
  expect(validRepo('github.com/o/r/../x')).toBe(false);
});

let home: string;
beforeAll(() => {
  home = mkdtempSync(join(tmpdir(), 'pridm-queues-'));
  process.env.PRIDM_HOME = home;
  mkdirSync(join(home, 'queues', 'github.com', 'o'), { recursive: true });
  writeFileSync(join(home, 'queues', 'github.com', 'o', 'r.json'), JSON.stringify({ ...queue, repo: 'ignored' }));
  writeFileSync(join(home, 'queues', 'github.com', 'o', 'broken.json'), '{');
});
afterAll(() => {
  delete process.env.PRIDM_HOME;
  rmSync(home, { recursive: true });
});

test('queues are found by their path, which names the repo', () => {
  expect(listQueues()).toEqual([
    { repo: 'github.com/o/r', writtenAt: '2026-12-15T12:00:00Z', count: 3 },
    { repo: 'github.com/o/broken', writtenAt: '', count: 0 },
  ]);
  expect(readQueue('github.com/o/r')?.repo).toBe('github.com/o/r');
  expect(readQueue('github.com/o/none')).toBeNull();
  expect(() => readQueue('github.com/o/broken')).toThrow("isn't JSON");
});

test('the signed-in login is looked up per host, and a failed lookup is retried', async () => {
  const calls: string[] = [];
  let fail = true;
  const exec = async (_cmd: string, args: string[]) => {
    const host = args[args.indexOf('--hostname') + 1];
    calls.push(host);
    if (host === 'retry.example' && fail) { fail = false; throw new Error('offline'); }
    return `${host}-user\n`;
  };
  expect(await viewer('one.example', exec)).toBe('one.example-user');
  expect(await viewer('two.example', exec)).toBe('two.example-user');
  expect(await viewer('one.example', exec)).toBe('one.example-user');
  expect(calls).toEqual(['one.example', 'two.example']);
  await expect(viewer('retry.example', exec)).rejects.toThrow('offline');
  expect(await viewer('retry.example', exec)).toBe('retry.example-user');
});
