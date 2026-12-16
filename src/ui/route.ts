// Hash routing:
//   #/                                the dashboard
//   #/project/<repo>                  the dashboard, with only that project's deltas
//   #/queue/<repo>                    that repo's review queue
//   #/delta/<id>?open=spec,test       one delta, with those categories open
// Keeping open categories in the URL means a reload or a shared link keeps them.

import { useEffect, useState } from 'react';
import type { Category, DeltaId, RepoKey } from '../types.ts';

export type Route = { page: 'dashboard'; repo?: RepoKey } | { page: 'queue'; repo: RepoKey } | { page: 'delta'; id: DeltaId; open: Category[] };

export function parseRoute(hash: string): Route {
  const project = /^#\/project\/([^?]+)/.exec(hash);
  if (project) return { page: 'dashboard', repo: decodeURIComponent(project[1]!) };
  const queue = /^#\/queue\/([^?]+)/.exec(hash);
  if (queue) return { page: 'queue', repo: decodeURIComponent(queue[1]!) };
  const m = /^#\/delta\/([^?]+)(?:\?(.*))?$/.exec(hash);
  if (!m) return { page: 'dashboard' };
  const open = new URLSearchParams(m[2] ?? '').get('open');
  return { page: 'delta', id: decodeURIComponent(m[1]!), open: open ? open.split(',').filter(Boolean) : [] };
}

export function routeHash(route: Route): string {
  if (route.page === 'dashboard') return route.repo ? `#/project/${encodeURIComponent(route.repo)}` : '#/';
  if (route.page === 'queue') return `#/queue/${encodeURIComponent(route.repo)}`;
  const open = route.open.length ? `?open=${route.open.map(encodeURIComponent).join(',')}` : '';
  return `#/delta/${encodeURIComponent(route.id)}${open}`;
}

export function useRoute(): [Route, (r: Route, replace?: boolean) => void] {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = (r: Route, replace = false) => {
    const hash = routeHash(r);
    if (replace) history.replaceState(null, '', hash);
    else history.pushState(null, '', hash);
    setRoute(r);
  };
  return [route, navigate];
}

// What a click on a link does. A route of this page stays here. Anything
// else would take the whole page away, and in a Dormouse pane, to somewhere
// it can't follow, so a web address opens as a new tab, which Dormouse offers
// in a webview, and a relative link from a rendered file goes nowhere.
export function linkTarget(href: string, here: string): 'route' | 'new-tab' | 'nowhere' {
  const url = new URL(href, here);
  const page = new URL(here);
  if (url.origin === page.origin && url.pathname === page.pathname && url.search === page.search) return 'route';
  if (url.origin !== page.origin && (url.protocol === 'https:' || url.protocol === 'http:')) return 'new-tab';
  return 'nowhere';
}

// Applies linkTarget to every click on a link in the page. A route is
// followed with pushState, not as a hash link: in WebKit, which Dormouse's
// panes are on macOS, a hash change fires the frame's load event as if a new
// page had loaded, and Dormouse then says it can't follow the page.
export function keepLinksInPage(doc: Document = document): void {
  doc.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    const url = new URL(a.getAttribute('href')!, doc.location.href);
    const target = linkTarget(url.href, doc.location.href);
    e.preventDefault();
    if (target === 'route') followRoute(url.hash, doc);
    else if (target === 'new-tab') window.open(url.href, '_blank', 'noopener');
  });
}

// Goes to a route of this page, as a click on its link would.
export function followRoute(hash: string, doc: Document = document): void {
  if (hash === doc.location.hash) return;
  history.pushState(null, '', hash || '#/');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
