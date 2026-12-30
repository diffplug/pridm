import { useEffect, useState } from 'react';
import type { Category, CategoryDiff, DeltaId, DeltaList, DeltaOverview, Focus, RepoKey, ReviewAction, ReviewState } from '../types.ts';
import { api, patchCached, useLoad, type Loaded } from './api.ts';
import { routeHash, useRoute } from './route.ts';
import { Dashboard } from './components/Dashboard.tsx';
import { DeltaView, withCollapsed } from './components/DeltaView.tsx';
import { Nav, RefreshButton, repoName } from './components/Nav.tsx';
import { QueueList } from './components/QueueList.tsx';
import { ReviewBar } from './components/ReviewBar.tsx';

export function App() {
  const [route, navigate] = useRoute();
  // The files collapsed in each delta, by path. Every file starts expanded. Kept
  // here, so they're still collapsed when you close and reopen a section, or
  // leave the delta and come back.
  const [collapsed, setCollapsed] = useState<Record<DeltaId, ReadonlySet<string>>>({});
  return (
    <main className="pridm-app">
      {route.page === 'dashboard' ? (
        <DashboardPage repo={route.repo} />
      ) : route.page === 'queue' ? (
        <QueuePage repo={route.repo} />
      ) : (
        // Keyed by id, so going to another delta (e.g. by the review bar's previous
        // and next) starts without this one's diffs, and one still loading can't land there.
        <DeltaPage
          key={route.id}
          id={route.id}
          open={route.open}
          setOpen={(open) => navigate({ ...route, open }, true)}
          collapsed={collapsed[route.id] ?? NONE}
          onCollapse={(paths, on) => setCollapsed((all) => ({ ...all, [route.id]: withCollapsed(all[route.id] ?? NONE, paths, on) }))}
        />
      )}
    </main>
  );
}

const NONE: ReadonlySet<string> = new Set();

// Pin and mute show at once; they're saved in the background, and undone if
// saving fails.
function useFocus(): [Record<DeltaId, Focus>, (id: DeltaId, focus: Focus) => void, string | null] {
  const [overrides, setOverrides] = useState<Record<DeltaId, Focus>>({});
  const [error, setError] = useState<string | null>(null);
  const change = (id: DeltaId, focus: Focus) => {
    setOverrides((o) => ({ ...o, [id]: focus }));
    setError(null);
    api.setFocus(id, focus).then(
      () => {
        // Keep the cached pages in step, so they don't show the old setting on the next visit.
        patchCached<DeltaList>(DELTAS, (list) => ({ ...list, deltas: list.deltas.map((s) => (s.delta.id === id ? { ...s, focus } : s)) }));
        patchCached<DeltaOverview>(id, (o) => ({ ...o, focus }));
      },
      (e: Error) => {
        setOverrides(({ [id]: _, ...rest }) => rest);
        setError(`Couldn't save: ${e.message}`);
      },
    );
  };
  return [overrides, change, error];
}

// The cache key of the dashboard's list. No delta id can equal it: they all contain ':' or '@'.
const DELTAS = 'deltas';

// With `repo`, only that project's deltas.
function DashboardPage({ repo }: { repo?: RepoKey }) {
  // Kept across page reloads: the listing is the slow load, and it's refreshed behind anyway.
  const [summaries, reload, busy] = useLoad(DELTAS, api.deltas, { persist: true });
  const [queues] = useLoad('queues', api.queues);
  const [focus, setFocus, focusError] = useFocus();
  // Refresh when you come back to the tab, so it reflects work done elsewhere.
  useEffect(() => {
    const onFocus = () => reload();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  });
  const crumbs = repo ? [{ label: repoName(repo) }] : [];
  if (summaries.state === 'loading')
    return (
      <>
        <Nav crumbs={crumbs} />
        <p className="pridm-muted">Looking through your checkouts and PRs…</p>
      </>
    );
  if (summaries.state === 'error')
    return (
      <>
        <Nav crumbs={crumbs}>
          <RefreshButton onRefresh={reload} refreshing={busy} />
        </Nav>
        <p className="pridm-attention">Couldn't load deltas: {summaries.error}</p>
      </>
    );
  const shown = summaries.value.deltas.filter((s) => !repo || s.delta.repo === repo);
  const count = shown.length;
  return (
    <>
      <Nav crumbs={crumbs}>
        <span className="pridm-muted">
          {count} {count === 1 ? 'delta' : 'deltas'}
        </span>
        <RefreshButton onRefresh={reload} refreshing={busy} />
      </Nav>
      {[...summaries.value.warnings, ...(focusError ? [focusError] : [])].map((w) => (
        <p key={w} className="pridm-warning">
          {w}
        </p>
      ))}
      {repo && count === 0 ? (
        <p className="pridm-muted">
          No changes in {repoName(repo)}. <a href={routeHash({ page: 'dashboard' })}>See every project</a>
        </p>
      ) : (
        <Dashboard
          summaries={shown.map((s) => ({ ...s, focus: focus[s.delta.id] ?? s.focus }))}
          queues={queues.state === 'done' ? queues.value.filter((q) => !repo || q.repo === repo) : []}
          onFocus={setFocus}
        />
      )}
    </>
  );
}

interface DeltaPageProps {
  id: DeltaId;
  open: Category[];
  setOpen: (open: Category[]) => void;
  collapsed: ReadonlySet<string>;
  onCollapse: (paths: string[], collapsed: boolean) => void;
}

function DeltaPage({ id, open, setOpen, collapsed, onCollapse }: DeltaPageProps) {
  const [overview] = useLoad(id, () => api.overview(id));
  // A PR's review, loaded here because its place in a queue is also a crumb.
  const pr = overview.state === 'done' ? overview.value.delta.pr : null;
  const repo = overview.state === 'done' ? overview.value.delta.repo : '';
  const [review] = useLoad(pr ? reviewKey(repo, pr.number) : 'review:none', () => (pr ? api.review(repo, pr.number) : Promise.resolve(null)));
  const [focus, setFocus, focusError] = useFocus();
  const [diffs, setDiffs] = useState<Partial<Record<Category, CategoryDiff>>>({});

  // Load the diffs of every open category that isn't loaded yet, including the
  // ones opened by the URL.
  useEffect(() => {
    for (const category of open) {
      if (diffs[category]) continue;
      api.diff(id, category).then((d) => setDiffs((prev) => ({ ...prev, [category]: d })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, open.join(',')]);

  if (overview.state === 'loading')
    return (
      <>
        <Nav />
        <p className="pridm-muted">Loading…</p>
      </>
    );
  if (overview.state === 'error')
    return (
      <>
        <Nav />
        <p className="pridm-attention">
          Couldn't load {id}: {overview.error} <a href={routeHash({ page: 'dashboard' })}>Back to the dashboard</a>
        </p>
      </>
    );
  const { delta } = overview.value;
  return (
    <>
      <Nav
        crumbs={[
          { label: repoName(delta.repo), href: routeHash({ page: 'dashboard', repo: delta.repo }) },
          ...(review.state === 'done' && review.value?.queue ? [{ label: 'Review queue', href: routeHash({ page: 'queue', repo: delta.repo }) }] : []),
          { label: delta.title },
        ]}
      />
      {focusError && <p className="pridm-warning">{focusError}</p>}
      {delta.pr && <Review key={id} loaded={review} repo={delta.repo} number={delta.pr.number} seenSha={delta.pr.headSha} />}
      <DeltaView
        overview={{ ...overview.value, focus: focus[id] ?? overview.value.focus }}
        open={open}
        diffs={diffs}
        onToggle={(category, isOpen) => setOpen(isOpen ? [...open, category] : open.filter((c) => c !== category))}
        collapsed={collapsed}
        onCollapse={onCollapse}
        onFocus={overview.value.focus && ((f) => setFocus(id, f))}
      />
    </>
  );
}

// A PR in pridm is opened by its number, which works for anyone's PR.
const prHref = (repo: RepoKey, number: number) => routeHash({ page: 'delta', id: `${repo}#${number}`, open: [] });

function QueuePage({ repo }: { repo: RepoKey }) {
  const [view, reload, busy] = useLoad(`queue:${repo}`, () => api.queue(repo));
  useEffect(() => {
    const onFocus = () => reload();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  });
  const crumbs = [{ label: repoName(repo), href: routeHash({ page: 'dashboard', repo }) }, { label: 'Review queue' }];
  return (
    <>
      <Nav crumbs={crumbs}>
        <RefreshButton onRefresh={reload} refreshing={busy} />
      </Nav>
      {view.state === 'loading' && <p className="pridm-muted">Asking GitHub where each PR stands…</p>}
      {view.state === 'error' && <p className="pridm-attention">Couldn't load the queue: {view.error}</p>}
      {view.state === 'done' && <QueueList view={view.value} hrefFor={(n) => prHref(repo, n)} />}
    </>
  );
}

// The review bar of one PR. What GitHub says now, kept up to date after each action.
const reviewKey = (repo: RepoKey, number: number) => `review:${repo}#${number}`;

function Review({ loaded, repo, number, seenSha }: { loaded: Loaded<ReviewState | null>; repo: RepoKey; number: number; seenSha: string }) {
  const [acted, setActed] = useState<ReviewState | null>(null);
  const [busy, setBusy] = useState<ReviewAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (loaded.state === 'loading' || (loaded.state === 'done' && !loaded.value)) return <p className="pridm-muted pridm-review-loading">Asking GitHub where #{number} stands…</p>;
  if (loaded.state === 'error') return <p className="pridm-warning">Couldn't load #{number}'s reviews: {loaded.error}</p>;
  const state = acted ?? loaded.value!;
  const onAct = async (action: ReviewAction, body: string) => {
    setBusy(action);
    setError(null);
    try {
      const next = await api.act(repo, number, { action, sha: seenSha, body });
      setActed(next);
      patchCached<ReviewState>(reviewKey(repo, number), () => next);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  };
  return (
    <ReviewBar
      state={state}
      seenSha={seenSha}
      busy={busy}
      error={error}
      onAct={onAct}
      hrefFor={(n) => prHref(repo, n)}
      queueHref={state.queue ? routeHash({ page: 'queue', repo }) : undefined}
    />
  );
}
