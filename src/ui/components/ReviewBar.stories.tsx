import type { Meta, StoryObj } from '@storybook/react-vite';
import { dark, hosted, waitForDiffs } from '../stories.ts';
import { ReviewBar } from './ReviewBar.tsx';
import { reviews, SEEN, SEEN_BEFORE_PUSH } from '../fixtures/queues.ts';

const meta: Meta<typeof ReviewBar> = {
  title: 'Queue/ReviewBar',
  component: ReviewBar,
  play: waitForDiffs,
  args: {
    seenSha: SEEN,
    onAct: async () => true,
    hrefFor: (n: number) => `#/delta/github.com%2Fdiffplug%2Fspotless%23${n}`,
    queueHref: '#/queue/github.com%2Fdiffplug%2Fspotless',
  },
};
export default meta;
type Story = StoryObj<typeof ReviewBar>;

export const Fresh: Story = { args: { state: reviews.fresh } };
export const Approved: Story = { args: { state: reviews.approved } };
export const ApprovedEarlierCommit: Story = { args: { state: reviews.approvedEarlier } };
export const ChecksFailing: Story = { args: { state: reviews.failing } };
export const Conflicting: Story = { args: { state: reviews.conflicting } };
export const PushedAfterPageLoaded: Story = { args: { state: reviews.fresh, seenSha: SEEN_BEFORE_PUSH } };
export const Merging: Story = { args: { state: reviews.approved, busy: 'merge' } };
export const Refused: Story = { args: { state: reviews.approved, error: 'GitHub refused: Head branch was modified. Review and try the merge again.' } };
export const Merged: Story = { args: { state: reviews.merged } };
export const NotInAQueue: Story = { args: { state: reviews.unqueued, queueHref: undefined } };
export const YourOwn: Story = { args: { state: reviews.own } };

export const FreshDark = dark(Fresh);
export const ApprovedDark = dark(Approved);
export const ApprovedEarlierCommitDark = dark(ApprovedEarlierCommit);
export const ChecksFailingDark = dark(ChecksFailing);
export const ConflictingDark = dark(Conflicting);
export const PushedAfterPageLoadedDark = dark(PushedAfterPageLoaded);
export const MergingDark = dark(Merging);
export const RefusedDark = dark(Refused);
export const MergedDark = dark(Merged);
export const NotInAQueueDark = dark(NotInAQueue);
export const YourOwnDark = dark(YourOwn);

export const FreshKimbie = hosted(Fresh, 'Kimbie Dark');
export const ApprovedSolarizedLight = hosted(Approved, 'Solarized Light');
