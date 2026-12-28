// Review queues: a repo's PRs in the order an agent suggests reviewing them,
// read from ~/.pridm/queues/<repo>.json, with where each PR stands now from
// GitHub; and the review actions you take on them. See specs/architecture/queues.md.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Advice, CiState, PrStatus, QueueSummary, QueueView, RepoKey, ReviewAction, ReviewEvent, ReviewQueue, ReviewRequest, ReviewState } from '../types.ts';
import { refusal } from '../shared/review.ts';
import { dir } from './config.ts';
import { run } from './exec.ts';

export class QueueError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ─── Reading queues ──────────────────────────────────────────

const queuesDir = () => join(dir(), 'queues');

// "github.com/diffplug/spotless": a host, then at least one more segment, none of them "." or "..".
export function validRepo(repo: string): boolean {
  return /^[\w.-]+(\/[\w.-]+)+$/.test(repo) && !repo.split('/').some((s) => s === '.' || s === '..');
}

const queueFile = (repo: RepoKey) => join(queuesDir(), ...repo.split('/')) + '.json';

export function listQueues(): QueueSummary[] {
  const found: QueueSummary[] = [];
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.json')) {
        const repo = relative(queuesDir(), path).slice(0, -'.json'.length).split(sep).join('/');
        try {
          const q = readQueue(repo)!;
          found.push({ repo, writtenAt: q.writtenAt, count: q.groups.reduce((n, g) => n + g.prs.length, 0) });
        } catch {
          // a broken file still shows, so its page can say what's wrong with it
          found.push({ repo, writtenAt: '', count: 0 });
        }
      }
    }
  };
  if (existsSync(queuesDir())) walk(queuesDir());
  return found.sort((a, b) => b.writtenAt.localeCompare(a.writtenAt));
}

// Null if there's no queue for the repo. Throws if its file isn't a queue.
export function readQueue(repo: RepoKey): ReviewQueue | null {
  if (!validRepo(repo)) throw new QueueError(400, `${repo} isn't a repo`);
  const path = queueFile(repo);
  if (!existsSync(path)) return null;
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new QueueError(500, `${path} isn't JSON: ${(e as Error).message}`);
  }
  const problem = queueProblem(json);
  if (problem) throw new QueueError(500, `${path}: ${problem}`);
  return { ...(json as ReviewQueue), repo };
}

const ADVICE: Advice[] = ['approve', 'changes', 'close', 'discuss'];

// What's wrong with a queue an agent wrote, or null if nothing is. Pure, so it's tested.
export function queueProblem(json: unknown): string | null {
  const q = json as Partial<ReviewQueue>;
  if (typeof q !== 'object' || q === null) return 'it should be an object';
  if (typeof q.writtenAt !== 'string') return 'writtenAt should be an ISO time';
  if (!Array.isArray(q.groups)) return 'groups should be a list';
  const seen = new Set<number>();
  for (const [i, g] of q.groups.entries()) {
    if (typeof g?.title !== 'string') return `groups[${i}].title should be a string`;
    if (!Array.isArray(g.prs)) return `groups[${i}].prs should be a list`;
    for (const [j, pr] of g.prs.entries()) {
      const at = `groups[${i}].prs[${j}]`;
      if (!Number.isInteger(pr?.number)) return `${at}.number should be a PR number`;
      if (seen.has(pr.number)) return `#${pr.number} is in the queue twice`;
      seen.add(pr.number);
      if (typeof pr.headSha !== 'string') return `${at}.headSha should be the commit the agent read`;
      if (!ADVICE.includes(pr.advice)) return `${at}.advice should be one of ${ADVICE.join(', ')}`;
      if (typeof pr.note !== 'string') return `${at}.note should be a string`;
    }
  }
  return null;
}

// The queue's PRs in order, as one list.
export const queueOrder = (q: ReviewQueue): number[] => q.groups.flatMap((g) => g.prs.map((p) => p.number));

// ─── Where PRs stand ─────────────────────────────────────────

function ownerName(repo: RepoKey): { host: string; owner: string; name: string } {
  const [host, owner, name] = repo.split('/');
  if (!host || !owner || !name) throw new QueueError(400, `${repo} isn't a GitHub repo`);
  return { host, owner, name };
}

// The signed-in login on each host, looked up once. A failed lookup is dropped so it's retried.
const viewerLogins = new Map<string, Promise<string>>();

export function viewer(host: string, exec: typeof run = run): Promise<string> {
  let login = viewerLogins.get(host);
  if (!login) {
    login = exec('gh', ['api', '--hostname', host, 'user', '-q', '.login'], process.cwd()).then(
      (s) => s.trim(),
      (e) => {
        if (viewerLogins.get(host) === login) viewerLogins.delete(host);
        throw e;
      },
    );
    viewerLogins.set(host, login);
  }
  return login;
}

interface Node {
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'MERGED' | 'CLOSED';
  isDraft: boolean;
  updatedAt: string;
  additions: number;
  deletions: number;
  author: { login: string } | null;
  headRefOid: string;
  mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
  reviews: { nodes: { state: ReviewEvent; commit: { oid: string } | null }[] };
  commits: { nodes: { commit: { statusCheckRollup: { state: string } | null } }[] };
}

const FIELDS = (login: string) => `
  number title url state isDraft updatedAt additions deletions author { login } headRefOid mergeable
  reviews(last: 50, author: ${JSON.stringify(login)}) { nodes { state commit { oid } } }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }`;

interface Repo {
  mergeCommitAllowed: boolean;
  squashMergeAllowed: boolean;
  rebaseMergeAllowed: boolean;
}

// Every PR named, in one query. A number GitHub doesn't know comes back null.
async function statuses(repo: RepoKey, numbers: number[]): Promise<{ viewer: string; repo: Repo; status: Record<number, PrStatus | null> }> {
  const { host, owner, name } = ownerName(repo);
  const login = await viewer(host);
  const prs = numbers.map((n) => `pr${n}: pullRequest(number: ${n}) { ${FIELDS(login)} }`).join('\n');
  const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
    mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed
    ${prs}
  } }`;
  let out: string;
  try {
    out = await run('gh', ['api', 'graphql', '--hostname', host, '-f', `query=${query}`, '-f', `owner=${owner}`, '-f', `name=${name}`], process.cwd());
  } catch (e) {
    // A missing PR fails the command, but the others are still in its output.
    out = (e as { stdout?: string }).stdout ?? '';
    if (!out.includes('"data"')) throw new QueueError(502, `Couldn't ask GitHub about ${repo}: ${((e as { stderr?: string }).stderr || (e as Error).message).trim()}`);
  }
  const data = (JSON.parse(out) as { data: { repository: (Repo & Record<string, Node | null>) | null } }).data.repository;
  if (!data) throw new QueueError(404, `GitHub has no ${repo}, or you can't see it`);
  const status: Record<number, PrStatus | null> = {};
  for (const n of numbers) status[n] = data[`pr${n}`] ? toStatus(data[`pr${n}`] as Node) : null;
  return { viewer: login, repo: data, status };
}

export function toStatus(n: Node): PrStatus {
  return {
    number: n.number,
    title: n.title,
    url: n.url,
    author: n.author?.login ?? '',
    state: n.state === 'MERGED' ? 'merged' : n.state === 'CLOSED' ? 'closed' : n.isDraft ? 'draft' : 'open',
    headSha: n.headRefOid,
    updatedAt: n.updatedAt,
    additions: n.additions,
    deletions: n.deletions,
    ci: ciState(n.commits.nodes[0]?.commit.statusCheckRollup?.state),
    conflicting: n.mergeable === 'CONFLICTING',
    yourReview: yourReview(n.reviews.nodes),
  };
}

function ciState(rollup: string | undefined): CiState | null {
  if (!rollup) return null;
  if (rollup === 'SUCCESS') return 'success';
  if (rollup === 'FAILURE' || rollup === 'ERROR') return 'failure';
  return 'pending';
}

// Your latest approval or request for changes: a comment afterwards doesn't undo
// either. Only comments, if you've done nothing else. Pure, so it's tested.
export function yourReview(reviews: Node['reviews']['nodes']): PrStatus['yourReview'] {
  const latest = (states: ReviewEvent[]) => reviews.findLast((r) => states.includes(r.state));
  const r = latest(['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED']) ?? latest(['COMMENTED']);
  return r ? { state: r.state, sha: r.commit?.oid ?? '' } : null;
}

export async function queueView(repo: RepoKey): Promise<QueueView> {
  const queue = readQueue(repo);
  if (!queue) throw new QueueError(404, `There's no review queue for ${repo}. Ask an agent to write one: see specs/architecture/queues.md`);
  const { viewer, status } = await statuses(repo, queueOrder(queue));
  return { queue, viewer, status };
}

export async function reviewState(repo: RepoKey, number: number): Promise<ReviewState> {
  const queue = readQueue(repo);
  const { viewer, status } = await statuses(repo, [number]);
  const pr = status[number];
  if (!pr) throw new QueueError(404, `There's no PR #${number} in ${repo}, or you can't see it`);
  return { viewer, pr, queue: queue && placeIn(queue, number) };
}

// Where a PR is in its queue, and which come before and after it. Pure, so it's tested.
export function placeIn(queue: ReviewQueue, number: number): ReviewState['queue'] {
  const order = queueOrder(queue);
  const i = order.indexOf(number);
  if (i < 0) return null;
  const group = queue.groups.find((g) => g.prs.some((p) => p.number === number))!;
  return {
    repo: queue.repo,
    group: group.title,
    item: group.prs.find((p) => p.number === number)!,
    position: i + 1,
    total: order.length,
    prev: order[i - 1] ?? null,
    next: order[i + 1] ?? null,
  };
}

// ─── Acting on a PR ──────────────────────────────────────────

const ACTIONS: ReviewAction[] = ['approve', 'request-changes', 'comment', 'close', 'merge'];

export async function act(repo: RepoKey, number: number, req: Partial<ReviewRequest>): Promise<ReviewState> {
  if (!ACTIONS.includes(req.action as ReviewAction)) throw new QueueError(400, `action must be one of ${ACTIONS.join(', ')}`);
  if (typeof req.sha !== 'string') throw new QueueError(400, 'sha must be the head you were looking at');
  if (req.body !== undefined && typeof req.body !== 'string') throw new QueueError(400, 'body must be a string');
  const request = req as ReviewRequest;
  const { host, owner, name } = ownerName(repo);
  const { viewer, repo: settings, status } = await statuses(repo, [number]);
  const pr = status[number];
  if (!pr) throw new QueueError(404, `There's no PR #${number} in ${repo}, or you can't see it`);
  const no = refusal(request, pr, viewer);
  if (no) throw new QueueError(409, no);

  const body = request.body?.trim() ?? '';
  const gh = (...args: string[]) =>
    run('gh', ['api', '--hostname', host, ...args], process.cwd()).catch((e: Error & { stderr?: string; stdout?: string }) => {
      const message = (e.stderr || e.stdout || e.message).trim();
      throw new QueueError(502, `GitHub refused: ${message}`);
    });
  const path = `repos/${owner}/${name}`;
  const review = (event: string) =>
    gh('-X', 'POST', `${path}/pulls/${number}/reviews`, '-f', `commit_id=${request.sha}`, '-f', `event=${event}`, ...(body ? ['-f', `body=${body}`] : []));
  const comment = () => gh('-X', 'POST', `${path}/issues/${number}/comments`, '-f', `body=${body}`);

  switch (request.action) {
    case 'approve':
      await review('APPROVE');
      break;
    case 'request-changes':
      await review('REQUEST_CHANGES');
      break;
    case 'comment':
      await comment();
      break;
    case 'close':
      if (body) await comment();
      await gh('-X', 'PATCH', `${path}/pulls/${number}`, '-f', 'state=closed');
      break;
    case 'merge': {
      const method = settings.mergeCommitAllowed ? 'merge' : settings.squashMergeAllowed ? 'squash' : 'rebase';
      // `sha` makes GitHub refuse if the head moved since the check above.
      await gh('-X', 'PUT', `${path}/pulls/${number}/merge`, '-f', `sha=${request.sha}`, '-f', `merge_method=${method}`);
      break;
    }
  }
  return reviewState(repo, number);
}
