// Opens a PR in a Dormouse pane of its own: another pridm, started on that PR.
// A single click previews it in the pane its repo's previews share, which the
// next preview replaces; a double click keeps it open. See
// specs/architecture/queues.md -> In panes of their own.
//
// It needs a dor that knows `dor tool --slot`. Outside Dormouse, or with an
// older one, it says why not, and the page shows the PR itself.

import { fileURLToPath } from 'node:url';
import type { DeltaId, OpenAnswer } from '../types.ts';
import { numberedId, parseNumberedId } from './discover.ts';
import { run } from './exec.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const dor = (args: string[]) => run('dor', args, root);

// Why this pridm can't open panes, or null when it can. Asked once.
let cannot: Promise<string | null> | undefined;
const whyNot = () =>
  (cannot ??= (async () => {
    if (!process.env.DORMOUSE_SURFACE_ID) return "pridm isn't running in a Dormouse pane";
    const help = await dor(['tool', '--help']).catch(() => '');
    return help.includes('--slot') ? null : "This Dormouse can't preview a Tool in a pane of its own yet";
  })());

// Started as this pridm was, so the new one is the same Tool: Dormouse counts
// the user file's pridm and a project's as two.
let scope: Promise<string[]> | undefined;
const scopeArgs = () =>
  (scope ??= dor(['list', '--json'])
    .then((out) => {
      const me = (JSON.parse(out).surfaces as { id: string; tool_scope?: string }[]).find((s) => s.id === process.env.DORMOUSE_SURFACE_ID);
      return me?.tool_scope === 'user' ? ['--global'] : ['--cwd', root];
    })
    .catch(() => ['--cwd', root]));

export async function openPr(id: DeltaId, preview: boolean): Promise<OpenAnswer> {
  const pr = parseNumberedId(id);
  if (!pr) return { opened: false, why: `${id} isn't a PR` };
  const why = await whyNot();
  if (why) return { opened: false, why };
  const where = preview ? ['--preview', '--slot', pr.repo] : [];
  try {
    await dor(['tool', ...(await scopeArgs()), ...where, '--json', 'pridm', '--', numberedId(pr.repo, pr.number)]);
    return { opened: true };
  } catch (e) {
    const { stdout, message, signal } = e as Error & { stdout?: string; signal?: string | null };
    // Previous or Next in a preview replaces this very pane: Dormouse answers,
    // then interrupts this pridm, and its dor with it, maybe before it printed.
    if (signal === 'SIGINT') return { opened: true };
    try {
      return { opened: false, why: JSON.parse(stdout ?? '').error.message };
    } catch {
      return { opened: false, why: message };
    }
  }
}
