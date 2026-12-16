import { useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon } from '@primer/octicons-react';
import type { ReviewAction, ReviewState } from '../../types.ts';
import { refusal } from '../../shared/review.ts';
import { AdviceBadge, CiBadge, Standing } from './QueueList.tsx';

// Reviewing one PR, under its header: the agent's advice if it's in a queue,
// where it stands, a box for a message, and the actions. Every action is on
// `seenSha`, the head of the diff on the page, so you only ever approve or
// merge what you've seen. Merge is off until you've approved that head and its
// checks pass, and says why.
export interface ReviewBarProps {
  state: ReviewState;
  seenSha: string;
  busy?: ReviewAction | null;
  error?: string | null;
  onAct: (action: ReviewAction, body: string) => Promise<boolean>; // true if it was done
  hrefFor: (number: number) => string; // another PR in the same queue
  queueHref?: string;
}

const LABELS: Record<ReviewAction, string> = {
  approve: 'Approve',
  'request-changes': 'Request changes',
  comment: 'Comment',
  close: 'Close',
  merge: 'Merge',
};

const VARIANTS: Partial<Record<ReviewAction, string>> = { approve: 'primary', merge: 'primary', close: 'danger' };

export function ReviewBar({ state, seenSha, busy = null, error = null, onAct, hrefFor, queueHref }: ReviewBarProps) {
  const [body, setBody] = useState('');
  const { pr, viewer, queue } = state;
  const settled = pr.state === 'merged' || pr.state === 'closed';
  const own = pr.author === viewer;
  const actions: ReviewAction[] = own ? ['comment', 'close'] : ['approve', 'request-changes', 'comment', 'close', 'merge'];
  const why = (action: ReviewAction) => refusal({ action, sha: seenSha, body }, pr, viewer);
  // Your own PRs are reviewed by others, so the bar is only for the ones in a queue.
  if (own && !queue) return null;

  return (
    <section className="pridm-review" aria-label="Review">
      {queue && (
        <div className="pridm-review-queue">
          <div className="pridm-review-where">
            {queueHref ? <a href={queueHref}>{queue.group}</a> : queue.group}
            <span className="pridm-muted">
              {' '}
              · {queue.position} of {queue.total}
            </span>
            <span className="pridm-review-steps">
              {queue.prev !== null && (
                <a href={hrefFor(queue.prev)} title={`#${queue.prev}`} data-pr={`${queue.repo}#${queue.prev}`}>
                  <ArrowLeftIcon size={14} /> Previous
                </a>
              )}
              {queue.next !== null && (
                <a href={hrefFor(queue.next)} title={`#${queue.next}`} data-pr={`${queue.repo}#${queue.next}`}>
                  Next <ArrowRightIcon size={14} />
                </a>
              )}
            </span>
          </div>
          <p className="pridm-queue-note">
            <AdviceBadge advice={queue.item.advice} /> {queue.item.note}
            {queue.item.headSha !== pr.headSha && !settled && <span className="pridm-attention"> It was pushed to since the agent read it.</span>}
          </p>
        </div>
      )}
      <div className="pridm-review-standing">
        <Standing pr={pr} />
        {!settled && <CiBadge ci={pr.ci} conflicting={pr.conflicting} />}
        {!settled && seenSha !== pr.headSha && (
          <span className="pridm-attention">It was pushed to after this page loaded. Reload to see the new commits before you act.</span>
        )}
      </div>
      {!settled && (
        <>
          <textarea
            className="pridm-review-body"
            placeholder={own ? 'A comment' : 'What to change, or a comment. Optional for approve and close.'}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            disabled={!!busy}
          />
          <div className="pridm-review-actions">
            {actions.map((action) => {
              const no = why(action);
              return (
                <button
                  key={action}
                  type="button"
                  className="pridm-button"
                  data-variant={VARIANTS[action]}
                  data-action={action}
                  disabled={!!busy || !!no}
                  title={no ?? undefined}
                  onClick={() => void onAct(action, body).then((ok) => ok && setBody(''))}
                >
                  {busy === action ? `${LABELS[action]}…` : LABELS[action]}
                </button>
              );
            })}
            <span className="pridm-muted pridm-review-hint">
              {why('merge') ? `Merge: ${why('merge')}` : `Merges ${seenSha.slice(0, 7)}, which you approved`}
            </span>
          </div>
        </>
      )}
      {error && <p className="pridm-warning">{error}</p>}
    </section>
  );
}
