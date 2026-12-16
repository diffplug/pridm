// A link with data-pr opens that PR in a Dormouse pane of its own: a click
// previews it, and a double click keeps it open (src/server/panes.ts). Where
// that can't be done, the link goes where its href says, in this page.

import { api } from './api.ts';
import { followRoute } from './route.ts';

export function openPrsInPanes(doc: Document = document): void {
  // Before keepLinksInPage's listener, which leaves a click this one took.
  doc.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[data-pr]') as HTMLAnchorElement | null;
    if (!a) return;
    e.preventDefault();
    const href = new URL(a.getAttribute('href')!, doc.location.href);
    // A double click's second click keeps open what its first previewed.
    api
      .openPr(a.dataset.pr!, e.detail < 2)
      .then((answer) => {
        if (answer.opened) return;
        console.info(`pridm: showing ${a.dataset.pr} here: ${answer.why}`);
        followRoute(href.hash, doc);
      })
      .catch(() => followRoute(href.hash, doc));
  });
}
