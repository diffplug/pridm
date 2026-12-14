import { useEffect, useState } from 'react';
import type { Monaco } from '@monaco-editor/react';

// Light or dark comes from <html data-color-mode="light | dark | auto">,
// the same attribute Primer's CSS reads.
function readIsDark(): boolean {
  const mode = document.documentElement.getAttribute('data-color-mode');
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function useIsDark(): boolean {
  const [dark, setDark] = useState(readIsDark);
  useEffect(() => {
    const update = () => setDark(readIsDark());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-color-mode'] });
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', update);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', update);
    };
  }, []);
  return dark;
}

// Monaco can't read CSS variables, and only takes #rrggbb or #rrggbbaa, so its
// theme is built from their current values. Call this after the color mode is
// applied. The browser works out each color, since in Dormouse's theme some are
// color-mix(), and a minified build shortens #ffffff to #fff.
function cssVar(name: string): string | undefined {
  const probe = document.createElement('span');
  probe.style.color = `var(${name})`;
  document.documentElement.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return toHex(color);
}

// A computed color is rgb(1, 2, 3), rgba(1, 2, 3, 0.4), or, from color-mix(),
// color(srgb 0.1 0.2 0.3 / 0.4).
export function toHex(color: string): string | undefined {
  const m = /^(rgba?|color)\((srgb )?([^)]*)\)$/.exec(color);
  if (!m || (m[1] === 'color') !== (m[2] !== undefined)) return undefined;
  const [r, g, b, alpha = 1] = m[3]!.split(/[\s,/]+/).filter(Boolean).map(Number);
  const scale = m[2] ? 255 : 1;
  const bytes = [r! * scale, g! * scale, b! * scale, ...(alpha < 1 ? [alpha * 255] : [])];
  if (bytes.some(Number.isNaN)) return undefined;
  return '#' + bytes.map((n) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0')).join('');
}

function monacoThemeName(dark: boolean): string {
  return dark ? 'pridm-dark' : 'pridm-light';
}

export function defineMonacoTheme(monaco: Monaco, dark: boolean): string {
  const colors: Record<string, string | undefined> = {
    'editor.background': cssVar('--bgColor-default'),
    'editor.foreground': cssVar('--fgColor-default'),
    'editorLineNumber.foreground': cssVar('--fgColor-muted'),
    'editorGutter.background': cssVar('--bgColor-default'),
    'diffEditor.insertedTextBackground': cssVar('--diffBlob-additionWord-bgColor'),
    'diffEditor.removedTextBackground': cssVar('--diffBlob-deletionWord-bgColor'),
    'diffEditor.insertedLineBackground': cssVar('--diffBlob-additionLine-bgColor'),
    'diffEditor.removedLineBackground': cssVar('--diffBlob-deletionLine-bgColor'),
    'diffEditorGutter.insertedLineBackground': cssVar('--diffBlob-additionNum-bgColor'),
    'diffEditorGutter.removedLineBackground': cssVar('--diffBlob-deletionNum-bgColor'),
    'diffEditor.unchangedRegionBackground': cssVar('--bgColor-muted'),
  };
  const name = monacoThemeName(dark);
  monaco.editor.defineTheme(name, {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [],
    colors: Object.fromEntries(Object.entries(colors).filter(([, v]) => v)) as Record<string, string>,
  });
  return name;
}

// Keeps Monaco's colors in step with the page's: light or dark, and, in
// Dormouse, a switch to another theme. Returns the theme's name.
export function useMonacoTheme(monaco: Monaco | null): string {
  const dark = useIsDark();
  useEffect(() => {
    if (!monaco) return;
    const apply = () => monaco.editor.setTheme(defineMonacoTheme(monaco, dark));
    apply();
    // Dormouse puts its theme in <html>'s style and class.
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
    return () => observer.disconnect();
  }, [monaco, dark]);
  return monacoThemeName(dark);
}
