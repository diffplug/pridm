# priδm

[![maintained with tend](https://img.shields.io/badge/maintained_with-tend-bba580?logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxNiAxNiI+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMCwxNikgc2NhbGUoMC4wMTI1LC0wLjAxMjUpIiBmaWxsPSIjZmZmIiBzdHJva2U9Im5vbmUiPjxwYXRoIGQ9Ik02ODAgMTEyOCBjNjIgLTk2IDY5IC0xNzggMjAgLTI0MSAtMTcgLTIyIC0yMCAtNDAgLTIwIC0xMzQgbDEgLTEwOCAyMSAyOCBjMTEgMTYgMzAgNDcgNDIgNzAgMTIgMjIgMzIgNDkgNDYgNTkgMzcgMjcgMTE0IDM4IDE4NCAyNyA5MyAtMTUgOTQgLTE4IDQ0IC03OSAtNzIgLTg4IC0xMDkgLTExMyAtMTc2IC0xMTcgLTMxIC0yIC02NCAxIC03MiA2IC0yMyAxNSAyMSA1NiAxMDcgOTggNDAgMjAgNzEgMzggNjkgNDAgLTYgNyAtODggLTE3IC0xMjYgLTM3IC00OSAtMjUgLTEwMCAtNzggLTEyMSAtMTI1IC0xNSAtMzMgLTE5IC02NiAtMTkgLTE4OCAwIC0xNTcgOCAtMTk1IDUwIC0yMzIgMTcgLTE2IDM2IC0yMCA4NSAtMTkgNjIgMSA2MyAxIDczIC0zMiA5IC0zMiA5IC0zMyAtMjIgLTQwIC01MCAtMTIgLTEzMiAtNyAtMTY0IDEwIC00MCAyMSAtNzkgNjkgLTkyIDExNCAtNSAyMCAtMTAgMTAyIC0xMCAxODIgMCA4MCAtNSAxNjIgLTExIDE4NCAtMjIgNzkgLTEzNSAxNjYgLTIzNCAxODEgLTM3IDYgLTM1IDMgMzAgLTI4IDc4IC0zOSAxNDQgLTkxIDEzMiAtMTA0IC01IC00IC0zNyAtOCAtNzEgLTggLTc3IDAgLTExNyAyNCAtMTgyIDEwOSAtNTIgNjggLTUxIDcwIDQyIDg1IDcxIDExIDE0MyAwIDE4MyAtMjkgMTYgLTExIDQwIC00MyA1NCAtNzMgMTMgLTI5IDMyIC01OSA0MSAtNjYgMTQgLTEyIDE2IC03IDE2IDU4IDAgNTkgNCA3NyAyMyAxMDIgMTkgMjYgMjMgNDYgMjUgMTMwIDMgNjcgMCA5OSAtNyA5OSAtNyAwIC0xMSAtMjMgLTEyIC01NyAwIC0zMiAtNiAtNzYgLTEyIC05NyBsLTEyIC00MCAtMjcgMzIgYy0zNCA0MSAtNDMgOTYgLTI0IDE1MSAxNCA0MSA3NSAxNDEgODYgMTQxIDMgMCAyMSAtMjQgNDAgLTUyeiIvPjwvZz48L3N2Zz4K)](https://github.com/max-sixty/tend)

One change goes in, separate bands come out.

priδm is a review dashboard for people with many changes in progress across many projects. It splits each change into categories so you can read the parts you care about first. The defaults are:

- **spec**: design docs, RFCs, markdown
- **prod**: production code
- **test**: tests
- **other**: everything else

You can define your own categories per repo. `other` is the only built-in one.

Every category is shown as an inline diff. Markdown is **rendered**, with insertions and deletions marked inside the rendered text, so spec changes read like a marked-up document instead of a raw patch.

priδm runs inside Dormouse and shows which Dormouse panes (agents, dev servers, browsers) are working on each change.

## Run it

priδm is a [Dor Tool](https://dor.tools). It needs Node 24 or later, [Bun](https://bun.sh), and `gh`, logged in. In a checkout, run `bun install`, then, in a Dormouse terminal:

```sh
dor tool pridm
```

Dormouse asks once whether to allow this project's `dormouse.yml`. To run it from any folder, import it into your user file, `~/.config/dormouse/dormouse.yml`:

```yaml
tools:
  pridm:
    from: /path/to/pridm
```

It runs whatever that checkout has checked out. Inside the checkout itself, use `dor tool --global pridm`: there, plain `dor tool pridm` is the project's own entry, which Dormouse counts as a separate Tool and opens in a second pane.

To go straight to one change, in the priδm already open in your Workspace (or a new one, if there's none):

```sh
node /path/to/pridm/src/server/show.ts https://github.com/diffplug/pridm/pull/9
```

It also takes a PR number or a branch, in the repo of the folder you run it from, and with nothing it shows the checkout you're in. Any PR you can read works, merged and closed ones included, as long as its repo is cloned in your scan folders.

For a repo with a pile of open PRs, have an agent write a [review queue](specs/architecture/queues.md): pridm then walks you through them in its order, and you approve, ask for changes, close, or merge from each PR's page. Merge only ever merges the commit you approved.

Without Dormouse, `bun run start` prints an address to open in a browser.

## Specs

- [**Implementation plan**](specs/plan.md): phases, time boxes, and what to cut if we run late
- **Architecture**
  - [Data model](specs/architecture/model.md): `BulkDelta`, ids, local vs. PR
  - [Categories](specs/architecture/categories.md): glob rules keyed by origin
  - [Discovery](specs/architecture/discovery.md): finding worktrees, PRs, and Dormouse surfaces
  - [Diffs](specs/architecture/diffs.md): Monaco for code, a merged document in MDXEditor for markdown
  - [Review queues](specs/architecture/queues.md): an agent orders a repo's PRs; you review and merge them in pridm
- **UI**
  - [Viewing a delta](specs/ui/viewing.md): collapsed categories and what loads when
  - [Design](specs/ui/design.md): Primer, and one set of diff colors for code and markdown
  - [Storybook](specs/ui/storybook.md): every component in every state
- [Stack](specs/stack.md): libraries, project layout, pitfalls

The types everything is built on are in [`src/types.ts`](src/types.ts).

## Credits

Thanks to [imbue](https://imbue.com/) for hosting the [Punk Software Hack Night](https://luma.com/Punk1 "Punk Software Hack Night")!

This was built by [nedshed.dev](https://nedshed.dev/) using [dormouse.sh](https://dormouse.sh/ "Dormouse.sh") as the terminal / agent manager and [selfie.dev](https://selfie.dev/) for snapshot diffing / feedback.
