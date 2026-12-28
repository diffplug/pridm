import { afterAll, beforeAll, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileStats } from '../src/server/sources/git.ts';

// A checkout whose user config changes diff's path prefixes, with an edited
// markdown file whose name has a space, one with an upper-case extension, and
// two untracked files.
let repo: string;
beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), 'pridm-filestats-'));
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: repo });
  git('init', '-q', '-b', 'main');
  git('config', 'diff.mnemonicPrefix', 'true');
  writeFileSync(join(repo, 'meeting notes.md'), 'hello world\n');
  writeFileSync(join(repo, 'plain.md'), 'one\n');
  writeFileSync(join(repo, 'GUIDE.MD'), 'one\n');
  git('add', '.');
  git('commit', '-qm', 'one');
  writeFileSync(join(repo, 'meeting notes.md'), 'hello there world\n');
  writeFileSync(join(repo, 'plain.md'), 'one two\n');
  writeFileSync(join(repo, 'GUIDE.MD'), 'one two\n');
  writeFileSync(join(repo, 'new.txt'), 'a\nb\n');
  writeFileSync(join(repo, 'unterminated.txt'), 'a\nb');
});
afterAll(() => rmSync(repo, { recursive: true }));

test('counts match git: words in any markdown name, lines in untracked files', async () => {
  const stats = await fileStats({ cwd: repo, base: 'HEAD' }, {} as never);
  const by = Object.fromEntries(stats.map((s) => [s.path, s]));
  expect(by['meeting notes.md']!.words).toEqual({ added: 1, removed: 0 });
  expect(by['plain.md']!.words).toEqual({ added: 1, removed: 0 });
  expect(by['GUIDE.MD']!.words).toEqual({ added: 1, removed: 0 });
  expect(by['new.txt']!.additions).toBe(2);
  expect(by['unterminated.txt']!.additions).toBe(2);
});
