import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { applyDesignTokens, loadDesignTokens } from '../public/design-tokens.js';
import { createBoardSession } from '../public/board-session.js';
import { createCashflowStore } from './cashflow-store.js';
import { CashflowApp } from './ui/app.jsx';

export { mountBoardCards, mountBoardEdges } from './ui/scene.jsx';

const rootElement = document.getElementById('root');
// A second module URL (the Chromium motion fixture imports the bundle without the cache query)
// must not boot another root over the live board.
if (rootElement && !rootElement.hasAttribute('data-cashflow-root')) {
  rootElement.setAttribute('data-cashflow-root', '');
  const session = createBoardSession();
  session.loadPrivacy();
  const store = createCashflowStore(session);
  globalThis.__cashflowStore = store;
  try {
    applyDesignTokens(await loadDesignTokens(), 'board');
  } catch (error) {
    console.warn('Palette predefinita in uso.', error);
  }
  const themeColor = getComputedStyle(document.documentElement).getPropertyValue('--chrome').trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && themeColor) meta.content = themeColor;
  createRoot(rootElement).render(h(CashflowApp, { store, session }));
  try {
    await Promise.all([
      store.initialize(),
      new Promise((resolve) => setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.max(0, 2500 - performance.now()))),
    ]);
  } finally {
    document.getElementById('starting-grid')?.remove();
    rootElement.inert = false;
  }
}
