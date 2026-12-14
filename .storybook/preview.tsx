import type { Preview } from '@storybook/react-vite';
import '../src/ui/theme.css';
import { applyHostTheme, HOST_THEMES } from '../src/ui/stories.ts';

// Light/dark from the toolbar, applied the same way the app does: Primer's
// data-color-mode attribute on <html>.
const preview: Preview = {
  globalTypes: {
    colorMode: {
      description: 'Light or dark',
      toolbar: { title: 'Color mode', icon: 'mirror', items: ['light', 'dark'], dynamicTitle: true },
    },
    hostTheme: {
      description: "Dormouse's theme, or none for GitHub's colors",
      toolbar: {
        title: 'Dormouse theme',
        icon: 'paintbrush',
        items: [{ value: undefined, title: 'None' }, ...Object.keys(HOST_THEMES).map((value) => ({ value, title: value }))],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { colorMode: 'light' },
  decorators: [
    (Story, context) => {
      const html = document.documentElement;
      html.setAttribute('data-color-mode', context.globals.colorMode);
      html.setAttribute('data-light-theme', 'light');
      html.setAttribute('data-dark-theme', 'dark');
      applyHostTheme(context.globals.hostTheme);
      return <Story />;
    },
  ],
  parameters: { layout: 'padded' },
};
export default preview;
