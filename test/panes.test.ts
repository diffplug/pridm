import { afterAll, expect, test } from 'bun:test';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A dor that knows --slot, says this pridm is the user file's, and fails a
// launch of the PR it's told to.
const dir = mkdtempSync(join(tmpdir(), 'pridm-panes-'));
const log = join(dir, 'log');
writeFileSync(
  join(dir, 'dor'),
  `#!/bin/sh
case "$*" in
  "tool --help") echo "  --slot key" ;;
  "list --json") echo '{"surfaces":[{"id":"surface:9","tool_scope":"user"}]}' ;;
  *"#13") echo '{"error":{"message":"pridm is waiting for approval"}}'; exit 1 ;;
  *) echo "$*" >> "${log}"; echo '{}' ;;
esac
`,
);
chmodSync(join(dir, 'dor'), 0o755);
process.env.PATH = `${dir}:${process.env.PATH}`;
process.env.DORMOUSE_SURFACE_ID = 'surface:9';
const { openPr } = await import('../src/server/panes.ts');
afterAll(() => rmSync(dir, { recursive: true }));

test('a click previews the PR in the pane its repo shares, and a double click keeps it open', async () => {
  expect(await openPr('github.com/o/r#12', true)).toEqual({ opened: true });
  expect(await openPr('github.com/o/r#12', false)).toEqual({ opened: true });
  expect(readFileSync(log, 'utf8').split('\n')).toEqual([
    'tool --global --preview --slot github.com/o/r --json pridm -- github.com/o/r#12',
    'tool --global --json pridm -- github.com/o/r#12',
    '',
  ]);
});

test("says why it couldn't, so the page shows the PR itself", async () => {
  expect(await openPr('github.com/o/r#13', true)).toEqual({ opened: false, why: 'pridm is waiting for approval' });
  expect(await openPr('github.com/o/r:some-branch', true)).toEqual({ opened: false, why: "github.com/o/r:some-branch isn't a PR" });
});
