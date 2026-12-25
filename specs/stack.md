# Stack

React + TypeScript, built with Vite and run with Bun. React is required because MDXEditor is a React component.

## Libraries

- **Vite** builds the page. While working on pridm, `dor ensure -- bun run dev` serves it with hot reload instead, and the `/api` routes through a small plugin.
- **`@dor-tools/scaffold`** serves the built page and `/api` as a Dor Tool. See [below](#as-a-dor-tool).
- **The server is long-lived.** One instance serves every project and stays running in its own Dormouse pane. `dor tool pridm` shows the one that's running instead of starting a second one.
- **`@monaco-editor/react`** for `DiffEditor`, with Monaco bundled from `monaco-editor` rather than the CDN it loads by default, so it works offline and in [Selfie](ui/storybook.md#selfie)'s renderer, which has no network. `src/ui/monaco.ts` sets it up: every language, the language services' workers, and no diagnostics, since a file shown without its project can't resolve its imports.
- **`@mdxeditor/editor`** in read-only rich-text mode for markdown.
- **`picomatch`** for category globs.
- **`diff`** (jsdiff) for the markdown merge.
- **`mdast-util-from-markdown`** to split markdown into blocks. MDXEditor already depends on it.
- **Storybook** (`@storybook/react-vite`), with **Selfie** for screenshot review. See [Storybook](ui/storybook.md).
- **Primer** (`@primer/primitives`, `@primer/octicons-react`, `@primer/react`). See [Design](ui/design.md).
- **`bun test`** for unit tests.

## Project layout

```
dormouse.yml               declares the Dor Tool
vite.config.ts             includes the /api plugin
.storybook/
src/
  types.ts                 the data model, shared by server and UI
  shared/                  pure code, used by both the server and the UI
    mdmerge.ts             builds the merged markdown (tested)
    words.ts               counts markdown changes in words (tested)
    classify.ts            puts paths into categories (tested)
    overview.ts            groups files into DeltaOverview / CategoryDiff (tested)
    fold.ts                which markdown blocks to show, and which to fold (tested)
    review.ts              which review actions a PR allows (tested)
    language.ts            Monaco language ids by file extension
  server/
    main.ts                `dor tool pridm [<PR>]`: build if needed, serve, announce
    show.ts                shows one change in the pridm that's already open
    panes.ts               opens a PR in a Dormouse pane of its own (tested)
    tool.ts                the Dor Tool's server: the built page and /api (tested)
    api.ts                 the /api routes, and the Vite plugin that serves them in dev
    exec.ts                run git / gh / dor, in parallel with a limit
    origin.ts              normalize remote URLs into RepoKeys (tested)
    config.ts              read ~/.pridm/categories.json and state.json; save pin and mute (tested)
    prs.ts                 your open PRs, from one GitHub GraphQL query
    queues.ts              review queues, PR standing, and review actions (tested)
    discover.ts            checkouts + PRs → BulkDelta[], and the join (tested)
    surfaces.ts            dor list → SurfaceRef[] per delta (not yet)
    sources/
      git.ts               file list and contents from a local clone
      github.ts            file list and contents from the GitHub API (not yet)
  ui/
    main.tsx               mounts the page
    App.tsx                the dashboard and delta pages
    route.ts               hash routing, with open categories in the URL (tested)
    api.ts                 fetch from /api
    panes.ts               PR links that open in panes of their own, else in the page
    theme.ts               Primer setup, Monaco theme, light/dark
    theme.css              Primer's CSS, with its variables set from Dormouse's theme
    monaco.ts              bundles the local monaco-editor and its workers
    stories.ts             dark twins, and waiting for diffs to draw
    components/            CategoryCounts, CategorySection, CodeDiffView, Dashboard,
                           DeltaRow, DeltaView, ExpandBar, FileDiffView, FocusButtons,
                           MarkdownDiffView, Nav, PlusMinus, QueueList, ReviewBar
    fixtures/              typed example data for stories
      real/self.json       pridm's own history, from its first commit to a pinned one, as a
                           delta; `bun run fixture:self`
scripts/
  fixture-self.ts          builds real/self.json with the server's git code
test/
```

## API

| Route | Returns |
| --- | --- |
| `GET /api/deltas` | `DeltaList`: `DeltaSummary[]` plus warnings |
| `GET /api/deltas/:id` | `DeltaOverview` |
| `GET /api/deltas/:id/:category` | `CategoryDiff` |
| `POST /api/focus/:id` | body `{"focus": "pinned" \| "normal" \| "muted"}`; saved in `~/.pridm/state.json` |
| `GET /api/queues` | `QueueSummary[]`: every queue in `~/.pridm/queues` |
| `GET /api/queues/:repo` | `QueueView`: a queue, with where each PR stands on GitHub |
| `GET /api/review/:repo/:number` | `ReviewState`: one PR's standing, and its place in its queue |
| `POST /api/review/:repo/:number` | body `ReviewRequest`; approves, requests changes, comments, closes, or merges. See [Review queues](architecture/queues.md#acting-on-a-pr) |
| `POST /api/open` | body `{"id": "<repo>#<number>", "preview": boolean}`; `OpenAnswer`. Opens a PR in a Dormouse pane of its own. See [Review queues](architecture/queues.md#in-panes-of-their-own) |
| `POST /api/show` | body `{"target": "<any PR's URL or number, a branch, or empty>", "cwd": "...", "queue"?: true}`; moves the Tool's page to that delta, or with `queue`, to the review queue of the repo `target` names or of `cwd`'s checkout. Only as a Dor Tool |

Ids contain `/` and `:`, so they're URL-encoded.

## As a Dor Tool

`dormouse.yml` declares `pridm`, which runs `src/server/main.ts` on Node. It follows the [Dor Tool protocol](https://dor.tools/protocol/), 0.2, through `@dor-tools/scaffold`:

- **It builds the page when its source is newer than `dist/`**, which takes about 8 seconds, and otherwise starts at once. After editing pridm, restart the Tool to see the change, or use `bun run dev`.
- **Every address is under a random path, made fresh each run**, and a request from another site is refused, because the page shows code from private repos. So the page only uses relative addresses (`base: './'` in `vite.config.ts`, `api/…` in `src/ui/api.ts`). The guard allows `GET` and `POST` only.
- **It announces its port under the run's key**, `DOR_TOOL_KEY`. Importing the scaffold takes the key out of the environment, so `git` and `gh` never inherit it; `exec.ts` reads the environment when it runs a command, not when it loads.
- **One pridm per Workspace, reused for every change.** `show.ts` finds it with `dor list`, or starts it, and posts to `/api/show`. The server then announces a new `path`, and Dormouse moves the page there. `dor tool pridm <PR>` can't do this: when the Tool is already running, Dormouse shows it and drops the arguments. A queue's PRs are the exception: each opens in a pridm of its own ([Review queues](architecture/queues.md#in-panes-of-their-own)).
- **Colors follow Dormouse's theme**, or light and dark follow the system's outside it. See [Design](ui/design.md#dormouses-theme).
- **It doesn't report unsaved changes or announce `save`**: pins and mutes are saved as they're made. It doesn't announce `dehydrate` either, so Dormouse never stops it while it's out of sight.

## Pitfalls

- Node runs the server's TypeScript by removing the types, so it can't have enums or constructor parameter properties. `erasableSyntaxOnly` in `tsconfig.json` checks this.
- Each Monaco `DiffEditor` is two editors, so an expanded category with many files gets heavy. Mount each one only when it scrolls into view.
- Monaco needs an explicit height. Size each editor to its content.
- Monaco only takes `#rrggbb` colors, and a production build minifies Primer's `#ffffff` to `#fff`. `theme.ts` expands them, or Monaco throws.
- Monaco colors lines lazily, so a diff can paint before its colors. `CodeDiffView` waits for the language's colors before mounting, colors every line at once, and is marked `data-diff-pending` until the diff is drawn.
- MDXEditor needs its stylesheet imported (`@mdxeditor/editor/style.css`) and a plugin for every kind of block it should render: headings, lists, quotes, tables, code blocks, links, thematic breaks, frontmatter.
