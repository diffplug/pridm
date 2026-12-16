import type { Meta, StoryObj } from '@storybook/react-vite';
import { dark, hosted, waitForDiffs } from '../stories.ts';
import { QueueList } from './QueueList.tsx';
import { queueView } from '../fixtures/queues.ts';

const meta: Meta<typeof QueueList> = {
  title: 'Queue/QueueList',
  component: QueueList,
  play: waitForDiffs,
  args: { hrefFor: (n: number) => `#/delta/github.com%2Fdiffplug%2Fspotless%23${n}` },
};
export default meta;
type Story = StoryObj<typeof QueueList>;

// Merged, closed, approved, changes requested on an older head, checks failing,
// pending and conflicting, pushed since the agent read it, and a PR GitHub doesn't know.
export const Mixed: Story = { args: { view: queueView } };

// No summary, no author, one group.
export const Bare: Story = {
  args: { view: { ...queueView, queue: { repo: queueView.queue.repo, writtenAt: queueView.queue.writtenAt, groups: [queueView.queue.groups[0]!] } } },
};

export const MixedDark = dark(Mixed);
export const BareDark = dark(Bare);
export const MixedKimbie = hosted(Mixed, 'Kimbie Dark');
export const MixedSolarizedLight = hosted(Mixed, 'Solarized Light');
