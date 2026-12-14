import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { dark, waitForDiffs } from '../stories.ts';
import { FileDiffView, type FileDiffViewProps } from './FileDiffView.tsx';
import { binary, codeAdded, codeDeleted, codeRenamed, codeUncommitted, realCode, realSpec } from '../fixtures/files.ts';
import { toStat } from '../../shared/overview.ts';

// Keeps whether it's open.
function Interactive({ file, initiallyOpen }: { file: FileDiffViewProps['file']; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return <FileDiffView file={file} open={open} onToggle={setOpen} />;
}

const meta: Meta<typeof Interactive> = {
  title: 'Diffs/FileDiffView',
  component: Interactive,
  args: { initiallyOpen: true },
  play: waitForDiffs,
};
export default meta;
type Story = StoryObj<typeof Interactive>;

export const Collapsed: Story = { args: { file: realSpec, initiallyOpen: false } };
export const Markdown: Story = { args: { file: realSpec } };
export const Code: Story = { args: { file: realCode } };
export const Added: Story = { args: { file: codeAdded } };
export const Deleted: Story = { args: { file: codeDeleted } };
export const Renamed: Story = { args: { file: codeRenamed } };
export const Uncommitted: Story = { args: { file: codeUncommitted } };
export const Binary: Story = { args: { file: binary } };
export const Loading: Story = { args: { file: toStat(realSpec) } };

export const CollapsedDark = dark(Collapsed);
export const MarkdownDark = dark(Markdown);
export const CodeDark = dark(Code);
export const AddedDark = dark(Added);
export const DeletedDark = dark(Deleted);
export const RenamedDark = dark(Renamed);
export const UncommittedDark = dark(Uncommitted);
export const BinaryDark = dark(Binary);
export const LoadingDark = dark(Loading);
