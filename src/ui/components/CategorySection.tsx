import { flushSync } from 'react-dom';
import { FoldIcon, UnfoldIcon } from '@primer/octicons-react';
import type { CategoryDiff, CategoryStat, FileStat } from '../../types.ts';
import { FileDiffView } from './FileDiffView.tsx';
import { PlusMinus } from './PlusMinus.tsx';

export interface CategorySectionProps {
  section: CategoryStat & { files: FileStat[] };
  open: boolean;
  onToggle: (open: boolean) => void;
  diff?: CategoryDiff;  // undefined while it loads, or before it's ever been opened
  collapsed: ReadonlySet<string>;  // paths of the files that aren't expanded; may include other sections'
  onCollapse: (paths: string[], collapsed: boolean) => void;
}

// One category of a delta. Collapsed, it shows only its totals. Expanded, it
// lists every file with its diff, except the collapsed ones, and its header
// has buttons to expand or collapse every file. The diffs load the first time
// the category opens; until then a file shows "Loading…".
export function CategorySection({ section, open, onToggle, diff, collapsed, onCollapse }: CategorySectionProps) {
  const { category, fileCount, additions, deletions, words, files } = section;
  const loaded = new Map(diff?.files.map((f) => [f.path, f]));
  // The buttons are in the <summary>, where a click would also close the section.
  const collapseAll = (all: boolean) => (e: React.MouseEvent) => {
    e.preventDefault();
    const section = e.currentTarget.closest('details')!;
    flushSync(() => onCollapse(files.map((f) => f.path), all));
    // Collapsing from far down a long section would leave you somewhere in the next one.
    if (all && section.getBoundingClientRect().top < 0) section.scrollIntoView();
  };
  return (
    <details
      className="pridm-section"
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        if (now !== open) onToggle(now);
      }}
    >
      <summary>
        <div className="pridm-section-summary">
          <span className="pridm-section-name">{category}</span>
          <span className="pridm-section-rule" />
          {open && (
            <span className="pridm-section-all">
              <button type="button" onClick={collapseAll(false)}>
                <UnfoldIcon size={14} />
                Expand all
              </button>
              <button type="button" onClick={collapseAll(true)}>
                <FoldIcon size={14} />
                Collapse all
              </button>
            </span>
          )}
          <span className="pridm-muted">
            {fileCount} {fileCount === 1 ? 'file' : 'files'}
          </span>
          <PlusMinus additions={additions} deletions={deletions} words={words} />
        </div>
      </summary>
      {open && (
        <div className="pridm-section-body">
          {files.map((f) => (
            <FileDiffView
              key={f.path}
              file={loaded.get(f.path) ?? f}
              open={!collapsed.has(f.path)}
              onToggle={(o) => onCollapse([f.path], !o)}
            />
          ))}
        </div>
      )}
    </details>
  );
}
