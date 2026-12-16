// A review queue for spotless, and the review bar's states, for stories.

import type { PrStatus, QueueSummary, QueueView, ReviewState } from '../../types.ts';

const HEAD = 'b3e3dc7d1da62590fb6ff9a92150a13a646dffe7';
const OLD = '7f8e9f34c493f18b813800bd12e4ea23625f3f24';
const REPO = 'github.com/diffplug/spotless';

const status = (number: number, title: string, author: string, over: Partial<PrStatus> = {}): PrStatus => ({
  number, title, author, url: `https://${REPO}/pull/${number}`, state: 'open', headSha: HEAD, updatedAt: '2026-12-12T03:19:09Z',
  additions: 12, deletions: 3, ci: 'success', conflicting: false, yourReview: null, ...over,
});

export const queueView: QueueView = {
  viewer: 'nedtwigg',
  queue: {
    repo: REPO,
    writtenAt: '2026-12-15T17:30:00Z',
    writtenBy: 'claude',
    summary: 'Most of the queue is small: dependency bumps and focused fixes that pass CI. Clear those first, then the configuration cache work, which three PRs touch.',
    groups: [
      {
        title: 'Dependency bumps that pass CI',
        why: 'One-line version changes from Renovate. Quick to check and they shrink the queue.',
        prs: [
          { number: 3231, headSha: HEAD, advice: 'approve', note: 'Develocity 4.6.1 to 4.6.2, a patch release.' },
          { number: 3213, headSha: HEAD, advice: 'approve', note: 'Mockito 5.25.0. Test-only dependency.' },
          { number: 3232, headSha: OLD, advice: 'changes', note: 'JGit 8 needs Java 21, and CI fails on the Java 17 job. Ask Renovate to wait, or hold it until spotless drops 17.' },
        ],
      },
      {
        title: 'Configuration cache',
        why: 'Three PRs change how steps are serialized. Merge the regression test first, so the other two are checked against it.',
        prs: [
          { number: 3205, headSha: HEAD, advice: 'approve', note: 'Only adds a test for #3119. Check that it fails without the fix that was merged.' },
          { number: 3211, headSha: HEAD, advice: 'discuss', note: 'Predeclares P2 and Maven formatters so they work with the configuration cache. A new public DSL method: is it the shape you want?' },
          { number: 9999, headSha: HEAD, advice: 'close', note: 'A number GitHub no longer knows.' },
        ],
      },
      {
        title: 'Probably close',
        why: 'Stale, or outside what spotless should do.',
        prs: [{ number: 3208, headSha: HEAD, advice: 'close', note: 'Adds a 128-line CLAUDE.md that repeats CONTRIBUTING.md.' }],
      },
    ],
  },
  status: {
    3231: status(3231, 'Update plugin develocity to v4.6.2', 'renovate', { additions: 2, deletions: 2, state: 'merged', yourReview: { state: 'APPROVED', sha: HEAD } }),
    3213: status(3213, 'Update dependency org.mockito:mockito-core to v5.25.0', 'renovate', { additions: 1, deletions: 1, yourReview: { state: 'APPROVED', sha: HEAD } }),
    3232: status(3232, 'Update dependency org.eclipse.jgit:org.eclipse.jgit to v8', 'renovate', { additions: 1, deletions: 1, ci: 'failure' }),
    3205: status(3205, 'Add regression test for fenced Eclipse step under configuration cache (#3119)', 'Pankraz76', { additions: 119, deletions: 0, ci: 'pending' }),
    3211: status(3211, 'Support P2/Maven formatter predeclaration with configuration cache', 'bric3', { additions: 306, deletions: 76, conflicting: true, yourReview: { state: 'CHANGES_REQUESTED', sha: OLD } }),
    9999: null,
    3208: status(3208, 'Add CLAUDE.md with contributor guidance for AI coding agents', 'Pankraz76', { additions: 128, deletions: 0, state: 'closed' }),
  },
};

export const queueSummaries: QueueSummary[] = [{ repo: REPO, writtenAt: '2026-12-15T17:30:00Z', count: 36 }];

const place = (number: number, position: number, prev: number | null, next: number | null): ReviewState['queue'] => {
  const group = queueView.queue.groups.find((g) => g.prs.some((p) => p.number === number))!;
  return { repo: REPO, group: group.title, item: group.prs.find((p) => p.number === number)!, position, total: 36, prev, next };
};

const review = (pr: PrStatus, queue: ReviewState['queue']): ReviewState => ({ viewer: 'nedtwigg', pr, queue });

export const reviews = {
  // Nothing done yet, checks green.
  fresh: review(status(3205, 'Add regression test for fenced Eclipse step', 'Pankraz76'), place(3205, 4, 3232, 3211)),
  // Approved on the head you're looking at: merge is on.
  approved: review(status(3213, 'Update mockito', 'renovate', { yourReview: { state: 'APPROVED', sha: HEAD } }), place(3213, 2, 3231, 3232)),
  // Approved, then pushed to: merge is off until you approve again.
  approvedEarlier: review(status(3213, 'Update mockito', 'renovate', { yourReview: { state: 'APPROVED', sha: OLD } }), place(3213, 2, 3231, 3232)),
  // Checks failed, and the agent read an older head.
  failing: review(status(3232, 'Update jgit to v8', 'renovate', { ci: 'failure' }), place(3232, 3, 3213, 3205)),
  // Conflicts, and you asked for changes on an older head.
  conflicting: review(status(3211, 'Support P2/Maven predeclaration', 'bric3', { conflicting: true, yourReview: { state: 'CHANGES_REQUESTED', sha: OLD } }), place(3211, 5, 3205, 9999)),
  merged: review(status(3231, 'Update plugin develocity to v4.6.2', 'renovate', { state: 'merged', yourReview: { state: 'APPROVED', sha: HEAD } }), place(3231, 1, null, 3213)),
  // Someone else's PR that isn't in any queue.
  unqueued: review(status(3118, 'Add Java 27 into test matrix', 'Goooler'), null),
  // Your own, in a queue: no approve, request changes or merge.
  own: review(status(3236, 'Bump adocfmt', 'nedtwigg'), place(3205, 4, 3232, 3211)),
};

export const SEEN = HEAD;
export const SEEN_BEFORE_PUSH = OLD;
