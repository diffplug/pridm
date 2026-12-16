# Review queues

For a repo with more open PRs than you can hold in your head. An agent reads them all, groups them, and puts them in the order to review them. pridm shows that order, opens each PR as a delta, and lets you approve, ask for changes, comment, close, and merge from the PR's page.

## The workflow

1. **An agent writes the queue.** Read-only on GitHub: it never reviews, comments, or merges. It writes `~/.pridm/queues/<repo>.json`, e.g. `~/.pridm/queues/github.com/diffplug/spotless.json`. Ask it again whenever the queue goes stale; the file is replaced whole.
2. **You go through it in pridm.** `node src/server/show.ts --queue <repo URL>` opens it in the pridm already open in your Workspace. The dashboard lists every queue at the top. A queue's page (`#/queue/<repo>`) shows the groups in order, each PR with the agent's advice and note, and where it stands now: CI, conflicts, your review, merged or closed. PRs you've dealt with are dimmed.
3. **You act on each PR from its page.** Clicking a PR opens it as a delta (`#/delta/<repo>#<number>`), with a review bar above the diff: the agent's note, Previous and Next through the queue, a message box, and the actions.

The repo must be cloned in your scan folders, as for any PR pridm opens.

## The file

`ReviewQueue` in [`src/types.ts`](../../src/types.ts). pridm only reads it, and checks it on every read (`queueProblem` in `src/server/queues.ts`): a mistake shows on the queue's page, naming the field.

```json
{
  "repo": "github.com/diffplug/spotless",
  "writtenAt": "2026-12-15T17:30:00Z",
  "writtenBy": "claude",
  "summary": "2-4 sentences: the overall picture and the strategy.",
  "groups": [
    {
      "title": "Dependency bumps that pass CI",
      "why": "Why these go together, and why at this point in the order.",
      "prs": [
        { "number": 3231, "headSha": "<headRefOid when read>", "advice": "approve", "note": "1-3 plain sentences: what it does, what to check." }
      ]
    }
  ]
}
```

- **The path names the repo**; the `repo` field is ignored.
- **`advice`** is `approve` (looks right), `changes` (worth having, with edits; say which), `close` (shouldn't be merged), or `discuss` (a judgment call only the maintainer can make).
- **`headSha`** is the head the agent read. When the PR has been pushed to since, pridm says the advice may be stale.
- **Each PR appears once.** The order is the groups' order, then the order inside each.

A good order clears quick, low-risk, green PRs first so the queue shrinks; puts PRs others depend on before them; merges in an order that minimizes rebases; and leaves design questions and likely closes for last.

## Acting on a PR

`POST /api/review/<repo>/<number>` with a `ReviewRequest`. The rules are in [`src/shared/review.ts`](../../src/shared/review.ts), which the server enforces and the page uses to say why a button is off.

- **Every action names the head you were looking at**, the head of the diff on the page, not GitHub's head when you click. If the PR was pushed to since the page loaded, every action is refused until you reload. So you never approve commits you haven't seen.
- **Approve and request changes** post a review on that commit (`commit_id`). Request changes needs a message. GitHub doesn't let you review your own PR.
- **Comment** posts a conversation comment. **Close** posts the message as a comment first, if there is one.
- **Merge needs your approval on the current head**, green checks, no conflicts, and not a draft. It's sent with `sha`, so GitHub refuses it if the head moved in between. A comment after your approval leaves the approval standing; a request for changes replaces it. It uses the repo's merge method: a merge commit if allowed, else squash, else rebase.

This matters because GitHub's own rules may be looser. Spotless keeps approvals after new pushes (`dismiss_stale_reviews: false`), and an admin can merge past required checks. pridm's Merge never does either.

The review bar shows on every PR that isn't yours, and on yours only when it's in a queue. Your own PRs can't be merged from pridm, since you can't approve them.
