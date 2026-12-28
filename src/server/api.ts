// The /api routes, served by the Dor Tool (tool.ts), and by Vite's dev server.
// See specs/stack.md#api.
//
//   GET /api/deltas                  DeltaList
//   GET /api/deltas/:id              DeltaOverview
//   GET /api/deltas/:id/:category    CategoryDiff
//   POST /api/focus/:id              body {"focus": "pinned" | "normal" | "muted"}
//   POST /api/show                   body {"target": "...", "cwd": "...", "queue"?: true}, only as a Dor Tool
//   GET /api/queues                  QueueSummary[]
//   GET /api/queues/:repo            QueueView
//   GET /api/review/:repo/:number    ReviewState
//   POST /api/review/:repo/:number   body ReviewRequest; answers the new ReviewState
//   POST /api/open                   body {"id": "<PR delta id>", "preview": boolean}; answers OpenAnswer
//
// Ids contain "/" and ":", so they're URL-encoded. The server is long-lived:
// it remembers how to re-read each delta from the last listing, but every
// request reads git fresh, so what you see is always the current state.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { BulkDelta, CategoryDiff, DeltaId, DeltaList, DeltaOverview, DeltaSummary, Focus, RepoKey } from '../types.ts';
import { sectionOrder } from '../shared/classify.ts';
import { buildOverview, categoryDiff, categoryStats } from '../shared/overview.ts';
import { categoryConfig, setFocus, state } from './config.ts';
import {
  cloneFor, findDelta, inspect, localDelta, notCloned, numberedId, parseNumberedId, plan, prOnlyDelta, prsNamed, scan, unavailableDelta,
  type Checkout, type LocalDelta,
} from './discover.ts';
import { onePr, openPrs, type Pr } from './prs.ts';
import { act, listQueues, QueueError, queueView, readQueue, reviewState } from './queues.ts';
import { normalizeOrigin } from './origin.ts';
import { openPr } from './panes.ts';
import type { Route } from '../ui/route.ts';
import { fileChange, fileStats } from './sources/git.ts';

// How to re-read each delta from the last listing.
let readers = new Map<DeltaId, () => Promise<LocalDelta | string | null>>();

async function deltas(): Promise<DeltaList> {
  const s = state();
  const config = categoryConfig();
  const warnings: string[] = [];
  const [checkouts, prs] = await Promise.all([
    scan(s.scanRoots),
    openPrs().catch((e: Error & { stderr?: string }): Pr[] => {
      warnings.push(`Couldn't load your PRs, so only local checkouts are shown: ${(e.stderr || e.message).trim()}`);
      return [];
    }),
  ]);

  const next = new Map<DeltaId, () => Promise<LocalDelta | string | null>>();
  const results = await Promise.all(
    plan(checkouts, prs).map(async (p): Promise<DeltaSummary | null> => {
      if (p.kind === 'unavailable') {
        return { delta: unavailableDelta(p.pr), focus: 'normal', categories: [], unavailable: p.reason };
      }
      // The listing reuses the checkout it just scanned; later re-reads inspect it again.
      let scanned: typeof p | null = p;
      const read =
        p.kind === 'local'
          ? async () => {
              const co = scanned?.kind === 'local' ? scanned.checkout : await inspect(p.checkout.top);
              scanned = null;
              return localDelta(co, config, p.pr);
            }
          : () => prOnlyDelta(p.pr, p.clone, config);
      const d = await read().catch((e: Error) => e.message);
      if (d === null) return null;
      if (typeof d === 'string') {
        if (p.kind === 'local' && !p.pr) {
          // A checkout with no PR has no row to say why, so the dashboard warns instead.
          warnings.push(`Couldn't read ${p.checkout.top}: ${d.trim()}`);
          return null;
        }
        return { delta: unavailableDelta(p.pr!), focus: 'normal', categories: [], unavailable: d };
      }
      next.set(d.delta.id, read);
      return { delta: d.delta, focus: s.focus[d.delta.id] ?? 'normal', categories: categoryStats(d.stats, sectionOrder(d.globs)) };
    }),
  );
  readers = next;

  const updated = (d: DeltaSummary) => [d.delta.local?.updatedAt ?? '', d.delta.pr?.updatedAt ?? ''].sort().pop()!;
  const list = results.filter((d): d is DeltaSummary => d !== null);
  // Openable deltas first, newest first; then the ones that can't be opened.
  list.sort((a, b) => Number(!!a.unavailable) - Number(!!b.unavailable) || updated(b).localeCompare(updated(a)));
  return { deltas: list, warnings };
}

// Re-reads one delta, so it reflects edits made since the last listing.
async function fresh(id: DeltaId): Promise<LocalDelta> {
  const numbered = parseNumberedId(id);
  if (numbered) return freshPr(numbered.repo, numbered.number);
  if (!readers.has(id)) await deltas();
  const read = readers.get(id);
  if (!read) throw new HttpError(404, `It isn't in your checkouts or open PRs any more. Maybe it was merged, or its checkout moved to another branch.`);
  const d = await read();
  if (d === null) throw new HttpError(404, `It has no changes any more. Maybe it was merged.`);
  if (typeof d === 'string') throw new HttpError(503, d);
  return d;
}

// A PR that isn't in the listing: merged, closed, or someone else's. A merged or
// closed PR doesn't change, so it's only looked up once.
const settled = new Map<DeltaId, { pr: Pr; clone: Checkout }>();

async function freshPr(repo: RepoKey, number: number): Promise<LocalDelta> {
  const id = numberedId(repo, number);
  const { pr, clone } = settled.get(id) ?? (await lookUp(repo, number));
  const d = await prOnlyDelta(pr, clone, categoryConfig(), id);
  if (typeof d === 'string') throw new HttpError(503, d);
  if (pr.state === 'merged' || pr.state === 'closed') settled.set(id, { pr, clone });
  return d;
}

async function lookUp(repo: RepoKey, number: number): Promise<{ pr: Pr; clone: Checkout }> {
  const [pr, checkouts] = await Promise.all([onePr(repo, number), scan(state().scanRoots)]);
  if (!pr) throw new HttpError(404, `There's no PR #${number} in ${repo}, or you can't see it.`);
  const clone = cloneFor(checkouts, repo);
  if (!clone) throw new HttpError(404, `${notCloned(repo)}.`);
  return { pr, clone };
}

async function overview(id: DeltaId): Promise<DeltaOverview> {
  const d = await fresh(id);
  const o = buildOverview(d.delta, d.stats, sectionOrder(d.globs));
  // Pinning and muting are for the dashboard, which doesn't list these.
  return parseNumberedId(id) ? o : { ...o, focus: state().focus[id] ?? 'normal' };
}

const FOCUSES: Focus[] = ['pinned', 'normal', 'muted'];

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}') as Record<string, unknown>;
}

async function focus(id: DeltaId, req: IncomingMessage): Promise<{ id: DeltaId; focus: Focus }> {
  const f = (await readBody(req)).focus;
  if (!FOCUSES.includes(f as Focus)) throw new HttpError(400, `focus must be one of ${FOCUSES.join(', ')}`);
  setFocus(id, f as Focus);
  return { id, focus: f as Focus };
}

async function diff(id: DeltaId, category: string): Promise<CategoryDiff> {
  const d = await fresh(id);
  const stats = await fileStats(d.range, d.globs);
  const files = await Promise.all(stats.filter((f) => f.category === category).map((f) => fileChange(d.range, f)));
  return categoryDiff(id, category, files);
}

// Finds the delta that show.ts asks for, and moves the page to it. With
// `queue`, the review queue of the repo `target` names, or of the checkout.
async function show(req: IncomingMessage, go: (route: Route) => void): Promise<{ id: DeltaId; title: string }> {
  const { target, cwd, queue } = await readBody(req);
  if (typeof target !== 'string' || typeof cwd !== 'string') throw new HttpError(400, 'target and cwd must be strings');
  if (queue) {
    const repo = (target && (normalizeOrigin(target) ?? target)) || (await inspect(cwd).catch(() => null))?.repo;
    if (!repo) throw new HttpError(400, `Name a repo, or run this in a checkout of one`);
    if (!readQueue(repo)) throw new HttpError(404, `There's no review queue for ${repo}. See specs/architecture/queues.md`);
    go({ page: 'queue', repo });
    return { id: repo, title: `the review queue of ${repo}` };
  }
  // Only a PR's URL makes sense outside a checkout.
  const [here, list] = await Promise.all([inspect(cwd).catch(() => null), deltas()]);
  const found = findDelta(list.deltas, target, here);
  if (found?.unavailable) throw new HttpError(404, found.unavailable);
  const delta = found?.delta ?? (await unlisted(target, here));
  if (!delta) throw new HttpError(404, [`${target || cwd} isn't a PR, or a checkout with changes.`, ...list.warnings].join('\n'));
  go({ page: 'delta', id: delta.id, open: [] });
  return { id: delta.id, title: delta.title };
}

async function open(req: IncomingMessage) {
  const { id, preview } = await readBody(req);
  if (typeof id !== 'string' || typeof preview !== 'boolean') throw new HttpError(400, 'id must be a string and preview a boolean');
  return openPr(id, preview);
}

async function unlisted(target: string, here: Parameters<typeof prsNamed>[1]): Promise<BulkDelta | null> {
  let missing: unknown = null;
  for (const { repo, number } of prsNamed(target, here)) {
    try {
      return (await freshPr(repo, number)).delta;
    } catch (e) {
      missing ??= e;
    }
  }
  if (missing) throw missing;
  return null;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// `path` is what follows /api, one of the routes at the top of this file.
// `go` moves the page to a delta, where something can.
export async function handle(req: IncomingMessage, res: ServerResponse, path: string, go?: (route: Route) => void): Promise<void> {
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  let body: unknown;
  try {
    if (req.method === 'POST' && parts[0] === 'focus' && parts.length === 2) body = await focus(parts[1]!, req);
    else if (req.method === 'POST' && path === '/show' && go) body = await show(req, go);
    else if (req.method === 'POST' && path === '/open') body = await open(req);
    else if (req.method === 'GET' && path === '/queues') body = listQueues();
    else if (req.method === 'GET' && parts[0] === 'queues' && parts.length === 2) body = await queueView(parts[1]!);
    else if (parts[0] === 'review' && parts.length === 3) {
      const number = Number(parts[2]);
      if (!Number.isInteger(number)) throw new HttpError(400, `${parts[2]} isn't a PR number`);
      if (req.method === 'GET') body = await reviewState(parts[1]!, number);
      else if (req.method === 'POST') body = await act(parts[1]!, number, await readBody(req));
      else throw new HttpError(404, `No route ${req.method} ${path}`);
    }
    else if (req.method !== 'GET' || parts[0] !== 'deltas' || parts.length > 3) throw new HttpError(404, `No route ${req.method} ${path}`);
    else if (parts.length === 1) body = await deltas();
    else if (parts.length === 2) body = await overview(parts[1]!);
    else body = await diff(parts[1]!, parts[2]!);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  } catch (e) {
    res.statusCode = e instanceof HttpError || e instanceof QueueError ? e.status : 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
  }
}

export function pridmApi(): Plugin {
  return {
    name: 'pridm-api',
    configureServer(server) {
      server.middlewares.use('/api', (req, res) => void handle(req, res, (req.url ?? '/').split('?')[0]!));
    },
  };
}
