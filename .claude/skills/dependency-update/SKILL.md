---
name: dependency-update
description: Open the PRs that update pridm's npm dependencies and GitHub Actions pins, either the one weekly routine PR or the fix for a published advisory. Use for "update dependencies", "bump X", a `bun audit` finding, or a security alert, by hand or from tend.
---

# Update dependencies

No other bot updates dependencies here, so this file is the whole policy. Skip a package an open PR already updates, unless that PR is the routine one (**Routine**, step 3). Never merge.

- **Release age**: at least one day, which `minimumReleaseAge` in `bunfig.toml` enforces for npm. Never lower it or pass a flag that skips it.
- **Majors**: report them, never open them.

## Security

1. Run `bun audit`. It needs no Dependabot alerts, which may be off for this repository.
2. Find every copy in the vulnerable range with `bun why <pkg>`, not only the one the audit names.
3. If the consumers' ranges admit the fix, update the lockfile. Otherwise add the package to `overrides` in `package.json`. Bun applies an override to every copy, so check that each consumer works with that version. `package.json` holds no comments, so give the advisory's ID in the PR.
4. Say in the PR whether pridm's page or server reaches the vulnerable code, or only its build tools do.

**Monaco bundles its own DOMPurify** in `esm/vs/base/browser/dompurify/` and never imports the npm package. Overriding `dompurify` would silence `bun audit` while the vulnerable copy still ships, so never add that override. Keep one tracking issue open instead, naming the advisories and the version Monaco bundles, which is in the header of `dompurify.js` there. Each run, compare that version with the advisories, both as installed and in Monaco's latest release. When a release bundles a fixed copy, open its update as a security PR that closes the issue.

Open one PR per run for all advisories, unless one needs a migration. When a fix is too young, leave it for the next run. When no fix exists, or it needs a maintainer's decision, file or update one tracking issue.

## Routine

1. List candidates with `bun outdated`. Compare any `overrides` with their latest releases, and delete one that nothing needs any more.
2. Read the release notes between the two versions for every direct dependency. Projects publish security fixes there that raise no advisory. Put such a fix in its own PR, opened first.
3. Open one PR for the rest of the run. Name its branch `deps/routine-<date>`, and no other PR's: that prefix is how the next run knows it. If one is still open, rebuild its branch from `main` and force-push it instead of opening another, keeping a maintainer's changes: a group they dropped stays out.
4. Give each of these with an update its own commit, so each can be reviewed and dropped alone, and put every other patch and minor in one more:
   - `storybook` and `@storybook/*`, at one version.
   - `vite` and `@vitejs/*`.
   - `@mdxeditor/editor`.
   - `monaco-editor` and `@monaco-editor/react`.
   - `@primer/*`, which changes how every page looks.
   - GitHub Actions in `selfie.yml` and `setup:` in `.config/tend.yaml`, whose pin is a commit SHA at least a day old. Leave the `diffplug/selfie` pin alone: it matches the release app.selfie.dev runs. Leave `tend-*.yaml` to tend, which generates them: after changing `setup:`, run `uvx tend@latest init`.
5. Keep `react`, `react-dom`, and their `@types` in one commit, whichever it is.
6. When an update fails a check, drop its package or group from the PR, and give the failure in the PR body. Drop one by regenerating the lockfile without it, never by reverting its commit alone: groups share lockfile entries.
7. List pending majors in the run's summary, each with what it would take.

## Making the change

- **Where a range already admits the release**: `bun update <pkgs>`, which also raises the range in `package.json`. For an exact pin, edit `package.json` and run `bun install`. Never edit `bun.lock` by hand, and never pass `--latest`, which crosses majors.
- Read the `bun.lock` diff before committing: every changed package must be one you meant to move, or a dependency of one.
- **Merging `main` into a dependency PR**: resolve `package.json` by hand, keeping the newer version of every package its body lists, take `main`'s `bun.lock`, then run `bun install`. Then run `bun update <pkg>` for each listed package that is only transitive and still below its listed version, which leaves `package.json` alone. Bun takes the newest release a range admits, so put the version each package lands on in the PR body. Re-resolving `main`'s lockfile alone leaves a bump of a package `package.json` does not name at the old version wherever the range still admits it, and CI stays green. Before pushing, check that every listed package is at its listed version or newer, and that the lockfile diff against `main` moves nothing backwards.
- **Run `bun run build`, `bun test`, and `bun run build-storybook` yourself**, and give the results in the PR. CI runs only Selfie, so nothing else catches a type error or a failing test.
- **Selfie compares every story with its approved image.** When a story changes, name it in the PR and say which update changed it. Leave approving it to a maintainer.

The PR body lists each package with its old and new version, and anything in the release notes that affects how we use it.
