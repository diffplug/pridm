import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { dark, hosted, waitForDiffs } from '../stories.ts';
import type { Category, CategoryDiff, Focus } from '../../types.ts';
import { DeltaView, withCollapsed } from './DeltaView.tsx';
import { customCategories, empty, localAndPr, mergedPr, neverPushed, prOnly, selfDelta, type DeltaFixture } from '../fixtures/deltas.ts';

// Keeps which sections are open and which files are collapsed, and "loads" a section's diffs the first time
// it opens, after a short delay, the way the app will fetch them.
// Also keeps pin and mute.
function Interactive({
  fixture,
  initiallyOpen = [],
  initiallyCollapsed = [],
  neverLoad = false,
  focus: initialFocus = 'normal',
  unlisted = false,
}: {
  fixture: DeltaFixture;
  initiallyOpen?: Category[];
  initiallyCollapsed?: string[];
  neverLoad?: boolean;
  focus?: Focus;
  unlisted?: boolean; // not on the dashboard, so it can't be pinned or muted
}) {
  const [open, setOpen] = useState<Category[]>(initiallyOpen);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set(initiallyCollapsed));
  const [focus, setFocus] = useState<Focus>(initialFocus);
  const [diffs, setDiffs] = useState<Partial<Record<Category, CategoryDiff>>>(() =>
    neverLoad ? {} : Object.fromEntries(initiallyOpen.map((c) => [c, fixture.diffs[c]])),
  );
  const onToggle = (category: Category, isOpen: boolean) => {
    setOpen((prev) => (isOpen ? [...prev, category] : prev.filter((c) => c !== category)));
    if (isOpen && !diffs[category] && !neverLoad) {
      setTimeout(() => setDiffs((d) => ({ ...d, [category]: fixture.diffs[category] })), 400);
    }
  };
  return (
    <DeltaView
      overview={{ ...fixture.overview, focus }}
      open={open}
      onToggle={onToggle}
      diffs={diffs}
      collapsed={collapsed}
      onCollapse={(paths, on) => setCollapsed((c) => withCollapsed(c, paths, on))}
      onFocus={unlisted ? undefined : setFocus}
    />
  );
}

const meta: Meta<typeof Interactive> = {
  title: 'Delta/DeltaView',
  component: Interactive,
  play: waitForDiffs,
};
export default meta;
type Story = StoryObj<typeof Interactive>;

export const SelfReview: Story = { args: { fixture: selfDelta } };
export const SpecAndTestOpen: Story = {
  args: {
    fixture: selfDelta,
    initiallyOpen: ['spec', 'test'],
    initiallyCollapsed: selfDelta.overview.categories.flatMap((c) => c.files.map((f) => f.path)),
  },
};
// Opens a section for the first time, which expands every file, then collapses all but one,
// and closes and reopens the section, which keeps them that way.
export const Reopened: Story = {
  args: { fixture: selfDelta },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    const files = (expanded: boolean) => canvas.queryAllByRole('button', { expanded }).length;
    const count = selfDelta.overview.categories.find((c) => c.category === 'spec')!.files.length;

    await userEvent.click(canvas.getByText('spec'));
    await waitFor(() => expect(files(true)).toBe(count));
    await waitFor(() => expect(canvas.queryByText('Loading…')).toBeNull());

    await userEvent.click(canvas.getByRole('button', { name: 'Collapse all' }));
    await waitFor(() => expect(files(false)).toBe(count));
    await userEvent.click(canvas.getByText('specs/ui/design.md'));
    await waitFor(() => expect(files(true)).toBe(1));

    await userEvent.click(canvas.getByText('spec'));
    await waitFor(() => expect(files(true) + files(false)).toBe(0));
    await userEvent.click(canvas.getByText('spec'));
    await waitFor(() => expect([files(true), files(false)]).toEqual([1, count - 1]));
    (document.activeElement as HTMLElement).blur(); // no focus ring in the screenshot
    await waitForDiffs(context);
  },
};
export const Loading: Story = { args: { fixture: selfDelta, initiallyOpen: ['spec'], neverLoad: true } };
export const CustomCategories: Story = { args: { fixture: customCategories } };
export const PrOnly: Story = { args: { fixture: prOnly } };
export const MergedPr: Story = { args: { fixture: mergedPr, unlisted: true } };
export const LocalAndPr: Story = { args: { fixture: localAndPr } };
export const NeverPushed: Story = { args: { fixture: neverPushed } };
export const Empty: Story = { args: { fixture: empty } };
export const Pinned: Story = { args: { fixture: selfDelta, focus: 'pinned' } };
export const Muted: Story = { args: { fixture: selfDelta, focus: 'muted' } };

export const SelfReviewDark = dark(SelfReview);
export const SpecAndTestOpenDark = dark(SpecAndTestOpen);
export const ReopenedDark = dark(Reopened);
export const LoadingDark = dark(Loading);
export const CustomCategoriesDark = dark(CustomCategories);
export const PrOnlyDark = dark(PrOnly);
export const MergedPrDark = dark(MergedPr);
export const LocalAndPrDark = dark(LocalAndPr);
export const NeverPushedDark = dark(NeverPushed);
export const EmptyDark = dark(Empty);
export const PinnedDark = dark(Pinned);
export const MutedDark = dark(Muted);

export const SpecAndTestOpenKimbie = hosted(SpecAndTestOpen, 'Kimbie Dark');
export const SpecAndTestOpenSolarizedLight = hosted(SpecAndTestOpen, 'Solarized Light');
