import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import { pageTheme, subscribeTheme } from '@dor-tools/scaffold/page';
import { App } from './App.tsx';
import { openPrsInPanes } from './panes.ts';
import { keepLinksInPage } from './route.ts';

// Light or dark as Dormouse's theme is, or as the system is outside it.
const applyTheme = () => document.documentElement.setAttribute('data-color-mode', pageTheme().dark ? 'dark' : 'light');
applyTheme();
subscribeTheme(applyTheme);
openPrsInPanes();
keepLinksInPage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
