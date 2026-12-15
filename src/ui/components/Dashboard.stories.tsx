import type { Meta, StoryObj } from '@storybook/react-vite';
import { dark, hosted, waitForDiffs } from '../stories.ts';
import { Dashboard } from './Dashboard.tsx';
import { summaries } from '../fixtures/summaries.ts';
import { queueSummaries } from '../fixtures/queues.ts';

const meta: Meta<typeof Dashboard> = {
  title: 'Dashboard/Dashboard',
  component: Dashboard,
  play: waitForDiffs,
};
export default meta;
type Story = StoryObj<typeof Dashboard>;

export const Several: Story = { args: { summaries, onFocus: () => {} } };
export const Empty: Story = { args: { summaries: [] } };
export const WithQueue: Story = { args: { summaries, queues: queueSummaries, onFocus: () => {} } };

export const SeveralDark = dark(Several);
export const EmptyDark = dark(Empty);
export const WithQueueDark = dark(WithQueue);

export const SeveralKimbie = hosted(Several, 'Kimbie Dark');
export const SeveralSolarizedLight = hosted(Several, 'Solarized Light');
