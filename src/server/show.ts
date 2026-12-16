// Shows one change in the pridm that's open in this Dormouse Workspace, or
// opens one if there's none. It never opens a second.
//
//   node src/server/show.ts [<PR URL> | <PR number> | <branch>]
//   node src/server/show.ts --queue [<repo URL> | <repo key>]
//
// A number or a branch is in the repo of the folder you run it from. With
// nothing, it's the checkout you run it from. --queue shows a repo's review
// queue: the one named, or the checkout's.

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

interface Surface {
  id: string;
  tool_name?: string;
  view: string;
  url: string | null;
  command_line?: string;
}

const root = fileURLToPath(new URL('../..', import.meta.url));

// JSON from dor, which also reports its errors as JSON, on stdout.
function dor(...args: string[]): any {
  try {
    return JSON.parse(execFileSync('dor', [...args, '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch (e) {
    let message = (e as Error).message;
    try {
      message = JSON.parse((e as { stdout: string }).stdout).error.message;
    } catch {
      // not from dor: e.g. it isn't installed
    }
    return fail(`dor ${args[0]}: ${message}`);
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Only this Workspace's. By name, so it's found whether it came from this
// project's dormouse.yml or was imported into the user file. Not one a queue
// started on a single PR, whose command names it after main.ts.
const find = (): Surface | undefined =>
  (dor('list').surfaces as Surface[]).find((s) => s.tool_name === 'pridm' && !/main\.ts\s+\S/.test(s.command_line ?? ''));

let surface = find();
if (!surface) {
  // Dormouse counts the user file's pridm and this project's as two Tools, so start the
  // user file's if there is one: then `dor tool pridm` in any other project reuses it.
  const installed = (dor('tool', '--list', '--global').tools as { name: string }[]).some((t) => t.name === 'pridm');
  dor('tool', ...(installed ? ['--global'] : ['--cwd', root]), 'pridm');
}
else if (surface.view === 'minimized') dor('set', surface.id, '--view', 'paned');

// A new one may build the page first.
for (let i = 0; !surface?.url; i++) {
  if (i === 60) fail(`pridm${surface ? ` (${surface.id})` : ''} isn't serving yet. If its pane asks you to allow it, do that, then run this again.`);
  await sleep(500);
  surface = find();
}

const queue = process.argv.includes('--queue');
const args = process.argv.slice(2).filter((a) => a !== '--queue');
const base = new URL(surface.url);
const res = await fetch(new URL('api/show', base.origin + base.pathname), {
  method: 'POST',
  headers: { Origin: base.origin },
  body: JSON.stringify({ target: args[0] ?? '', cwd: process.cwd(), queue }),
}).catch((e: Error) => fail(`Couldn't reach pridm (${surface!.id}): ${e.message}`));
const body = (await res.json().catch(() => ({}))) as { title?: string; error?: string };
if (!res.ok) fail(body.error ?? `pridm (${surface.id}) answered ${res.status}`);
console.log(`Showing "${body.title}" in ${surface.id}`);
