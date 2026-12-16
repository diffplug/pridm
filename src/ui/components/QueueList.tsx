import { AlertIcon, CheckCircleFillIcon, CommentIcon, DotFillIcon, FileDiffIcon, GitMergeIcon, GitPullRequestClosedIcon, XCircleFillIcon } from '@primer/octicons-react';
import type { Advice, CiState, PrStatus, QueueItem, QueueView } from '../../types.ts';
import { done } from '../../shared/review.ts';

// A repo's review queue: the agent's groups, in its order, each PR with the
// agent's advice and where it stands now. A PR you've dealt with is dimmed:
// merged, closed, or reviewed by you on its current head. Each row links to
// the PR in pridm: in a Dormouse pane of its own where it can be (data-pr; src/ui/panes.ts).
export interface QueueListProps {
  view: QueueView;
  hrefFor: (number: number) => string;
}

export function QueueList({ view, hrefFor }: QueueListProps) {
  const { queue, status } = view;
  const all = queue.groups.flatMap((g) => g.prs);
  const doneCount = all.filter((item) => done(status[item.number] ?? null)).length;
  return (
    <div className="pridm-queue">
      <header className="pridm-queue-header">
        <p className="pridm-muted">
          {doneCount} of {all.length} done · written {new Date(queue.writtenAt).toLocaleString()}
          {queue.writtenBy && ` by ${queue.writtenBy}`}
        </p>
        {queue.summary && <p>{queue.summary}</p>}
      </header>
      {queue.groups.map((g, i) => (
        <section key={i} className="pridm-queue-group">
          <h3 className="pridm-project-title">
            {g.title}
            <span className="pridm-muted">{g.prs.length}</span>
          </h3>
          {g.why && <p className="pridm-queue-why pridm-muted">{g.why}</p>}
          {g.prs.map((item) => (
            <QueueRow key={item.number} item={item} pr={status[item.number] ?? null} href={hrefFor(item.number)} id={`${queue.repo}#${item.number}`} />
          ))}
        </section>
      ))}
    </div>
  );
}

function QueueRow({ item, pr, href, id }: { item: QueueItem; pr: PrStatus | null; href: string; id: string }) {
  if (!pr)
    return (
      <div className="pridm-row" data-done="">
        <div className="pridm-row-main">
          <span className="pridm-row-title">#{item.number}</span>
          <div className="pridm-row-facts">GitHub doesn't know this PR.</div>
        </div>
      </div>
    );
  const facts: React.ReactNode[] = [
    <span key="n">#{pr.number}</span>,
    <span key="a">{pr.author}</span>,
    <span key="size">
      <span className="pridm-additions">+{pr.additions}</span> <span className="pridm-deletions">−{pr.deletions}</span>
    </span>,
  ];
  if (pr.state === 'draft') facts.push(<span key="draft">draft</span>);
  if (pr.headSha !== item.headSha && pr.state !== 'merged' && pr.state !== 'closed')
    facts.push(
      <span key="moved" className="pridm-attention">
        pushed to since the agent read it
      </span>,
    );
  return (
    <div className="pridm-row pridm-queue-row" data-done={done(pr) ? '' : undefined}>
      <div className="pridm-row-main">
        <a className="pridm-row-title" href={href} data-pr={id}>
          {pr.title}
        </a>
        <div className="pridm-row-facts">
          {facts.map((f, i) => (
            <span key={i}>
              {i > 0 && <span className="pridm-muted"> · </span>}
              {f}
            </span>
          ))}
        </div>
        <p className="pridm-queue-note">
          <AdviceBadge advice={item.advice} /> {item.note}
        </p>
      </div>
      <div className="pridm-queue-status">
        <Standing pr={pr} />
        <CiBadge ci={pr.ci} conflicting={pr.conflicting} />
      </div>
    </div>
  );
}

const ADVICE: Record<Advice, { label: string; tone: Tone }> = {
  approve: { label: 'Approve', tone: 'success' },
  changes: { label: 'Needs changes', tone: 'attention' },
  close: { label: 'Close', tone: 'danger' },
  discuss: { label: 'Your call', tone: 'accent' },
};

type Tone = 'success' | 'attention' | 'danger' | 'accent' | 'done' | 'muted';

export function AdviceBadge({ advice }: { advice: Advice }) {
  const { label, tone } = ADVICE[advice];
  return (
    <span className="pridm-badge" data-tone={tone} title="The agent's advice">
      {label}
    </span>
  );
}

export function CiBadge({ ci, conflicting }: { ci: CiState | null; conflicting: boolean }) {
  return (
    <span className="pridm-ci">
      {conflicting && (
        <span className="pridm-badge" data-tone="danger">
          <AlertIcon size={12} /> conflicts
        </span>
      )}
      {ci === 'success' && (
        <span className="pridm-badge" data-tone="success">
          <CheckCircleFillIcon size={12} /> checks
        </span>
      )}
      {ci === 'failure' && (
        <span className="pridm-badge" data-tone="danger">
          <XCircleFillIcon size={12} /> checks
        </span>
      )}
      {ci === 'pending' && (
        <span className="pridm-badge" data-tone="attention">
          <DotFillIcon size={12} /> checks
        </span>
      )}
    </span>
  );
}

// Merged or closed; else your review, and whether it's on the PR's current head.
export function Standing({ pr }: { pr: PrStatus }) {
  if (pr.state === 'merged')
    return (
      <span className="pridm-badge" data-tone="done">
        <GitMergeIcon size={12} /> merged
      </span>
    );
  if (pr.state === 'closed')
    return (
      <span className="pridm-badge" data-tone="muted">
        <GitPullRequestClosedIcon size={12} /> closed
      </span>
    );
  const r = pr.yourReview;
  if (!r) return null;
  const stale = r.sha !== pr.headSha;
  const label = { APPROVED: 'you approved', CHANGES_REQUESTED: 'you asked for changes', COMMENTED: 'you commented', DISMISSED: 'your review was dismissed', PENDING: 'your review is pending' }[r.state];
  const tone: Tone = stale ? 'muted' : r.state === 'APPROVED' ? 'success' : r.state === 'CHANGES_REQUESTED' ? 'attention' : 'muted';
  return (
    <span className="pridm-badge" data-tone={tone} title={stale ? `On ${r.sha.slice(0, 7)}, before the latest push` : undefined}>
      {r.state === 'APPROVED' ? <CheckCircleFillIcon size={12} /> : r.state === 'CHANGES_REQUESTED' ? <FileDiffIcon size={12} /> : <CommentIcon size={12} />} {label}
      {stale && ', then it changed'}
    </span>
  );
}
