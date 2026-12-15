import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { dark, waitForDiffs } from '../stories.ts';
import { CategorySection, type CategorySectionProps } from './CategorySection.tsx';
import { withCollapsed } from './DeltaView.tsx';
import { customCategories, selfDelta } from '../fixtures/deltas.ts';

const section = (name: string, fixture = selfDelta) => fixture.overview.categories.find((c) => c.category === name)!;
const paths = (name: string, fixture = selfDelta) => section(name, fixture).files.map((f) => f.path);

// Keeps whether the section is open, and which of its files are collapsed.
function Interactive({
  section,
  diff,
  initiallyOpen = true,
  initiallyCollapsed = [],
}: Pick<CategorySectionProps, 'section' | 'diff'> & { initiallyOpen?: boolean; initiallyCollapsed?: string[] }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set(initiallyCollapsed));
  return (
    <CategorySection
      section={section}
      diff={diff}
      open={open}
      onToggle={setOpen}
      collapsed={collapsed}
      onCollapse={(paths, on) => setCollapsed((c) => withCollapsed(c, paths, on))}
    />
  );
}

const meta: Meta<typeof Interactive> = {
  title: 'Delta/CategorySection',
  component: Interactive,
  play: waitForDiffs,
};
export default meta;
type Story = StoryObj<typeof Interactive>;

// A code diff far down the page isn't drawn until you scroll to it, so a story with many code
// files starts with them collapsed. Markdown is always drawn.
const spec = { section: section('spec'), diff: selfDelta.diffs.spec };
export const Collapsed: Story = { args: { ...spec, initiallyOpen: false } };
export const Expanded: Story = { args: spec };
export const SomeFilesCollapsed: Story = { args: { ...spec, initiallyCollapsed: paths('spec').filter((_, i) => i !== 1) } };
export const FilesCollapsed: Story = { args: { ...spec, initiallyCollapsed: paths('spec') } };
export const ExpandedManyFiles: Story = {
  args: { section: section('prod'), diff: selfDelta.diffs.prod, initiallyCollapsed: paths('prod') },
};
export const Loading: Story = { args: { section: section('spec') } };
export const CustomCategory: Story = {
  args: { section: section('ui', customCategories), diff: customCategories.diffs.ui, initiallyCollapsed: paths('ui', customCategories) },
};

export const CollapsedDark = dark(Collapsed);
export const ExpandedDark = dark(Expanded);
export const SomeFilesCollapsedDark = dark(SomeFilesCollapsed);
export const FilesCollapsedDark = dark(FilesCollapsed);
export const ExpandedManyFilesDark = dark(ExpandedManyFiles);
export const LoadingDark = dark(Loading);
export const CustomCategoryDark = dark(CustomCategory);
