// The same story in dark mode, as the toolbar's color mode would show it. Every story has a
// dark twin, since a screenshot renders only a story's own globals.
export function dark<S extends { globals?: Record<string, unknown> }>(story: S): S {
  return { ...story, globals: { ...story.globals, colorMode: 'dark' } };
}

// The same story in a Dormouse theme. See HOST_THEMES.
export function hosted<S extends { globals?: Record<string, unknown> }>(story: S, hostTheme: keyof typeof HOST_THEMES): S {
  return { ...story, globals: { ...story.globals, colorMode: HOST_THEMES[hostTheme].mode, hostTheme } };
}

// Two of Dormouse's themes, neither one gray: the colors theme.css reads.
export const HOST_THEMES = {
  'Kimbie Dark': {
    mode: 'dark',
    vars: {
      '--vscode-editor-background': '#221a0f',
      '--vscode-editor-foreground': '#d3af86',
      '--vscode-textLink-foreground': '#3794ff',
      '--vscode-button-background': '#6e583b',
      '--vscode-button-foreground': '#ffffff',
    },
  },
  'Solarized Light': {
    mode: 'light',
    vars: {
      '--vscode-editor-background': '#fff6e3',
      '--vscode-editor-foreground': '#566e76',
      '--vscode-textLink-foreground': '#006ab1',
      '--vscode-button-background': '#bb8801',
      '--vscode-button-foreground': '#ffffff',
    },
  },
} as const;

// Puts a Dormouse theme on <html>, as Dormouse does, or takes it off.
export function applyHostTheme(name: string | undefined): void {
  const html = document.documentElement;
  const theme = HOST_THEMES[name as keyof typeof HOST_THEMES] as (typeof HOST_THEMES)[keyof typeof HOST_THEMES] | undefined;
  for (const key of [...html.style]) if (key.startsWith('--vscode-')) html.style.removeProperty(key);
  for (const [key, value] of Object.entries(theme?.vars ?? {})) html.style.setProperty(key, value);
  html.classList.toggle('vscode-dark', theme?.mode === 'dark');
  html.classList.toggle('vscode-light', theme?.mode === 'light');
}

// A play function that waits until every code diff on screen is drawn, so a screenshot taken when
// the story finishes never catches Monaco part way. See `data-diff-pending` in CodeDiffView.
export async function waitForDiffs({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> {
  while (canvasElement.querySelector('[data-diff-pending]')) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}
