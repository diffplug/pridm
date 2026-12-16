// Which review actions can be taken on a PR, for the server, which refuses the
// rest, and for the page, which says why a button is off. Pure, so it's tested.

import type { PrStatus, ReviewRequest } from '../types.ts';

// Why an action can't be taken, or null if it can. Pure, so it's tested. Every
// action is refused once the PR has moved past the head you were looking at, so
// you never approve or merge commits you haven't seen.
export function refusal(req: ReviewRequest, pr: PrStatus, viewer: string): string | null {
  const body = req.body?.trim() ?? '';
  if (pr.state === 'merged' || pr.state === 'closed') return `#${pr.number} is already ${pr.state}`;
  if (req.sha !== pr.headSha) return `#${pr.number} was pushed to after you loaded it. Reload to see the new commits`;
  switch (req.action) {
    case 'approve':
    case 'request-changes':
      if (pr.author === viewer) return `GitHub doesn't let you review your own PR`;
      if (req.action === 'request-changes' && !body) return 'Say what to change';
      return null;
    case 'comment':
      return body ? null : 'Write a comment first';
    case 'close':
      return null;
    case 'merge':
      if (pr.author === viewer) return `You can't approve your own PR here, so merge it on GitHub`;
      if (pr.yourReview?.state !== 'APPROVED') return `You haven't approved #${pr.number}`;
      if (pr.yourReview.sha !== pr.headSha) return `You approved an earlier commit. Approve this one first`;
      if (pr.state === 'draft') return `#${pr.number} is a draft`;
      if (pr.conflicting) return `#${pr.number} conflicts with its base`;
      if (pr.ci !== 'success') return pr.ci === 'failure' ? 'Its checks failed' : pr.ci === 'pending' ? 'Its checks are still running' : 'It has no checks';
      return null;
  }
}

// Merged, closed, or reviewed by you since its last push.
export function done(pr: PrStatus | null): boolean {
  if (!pr) return true;
  if (pr.state === 'merged' || pr.state === 'closed') return true;
  return !!pr.yourReview && pr.yourReview.state !== 'COMMENTED' && pr.yourReview.sha === pr.headSha;
}
