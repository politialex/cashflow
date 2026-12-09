import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { applyDesignTokens, loadDesignTokens } from '../public/design-tokens.js';
import { createBoardSession } from '../public/board-session.js';
import { createCashflowStore } from './cashflow-store.js';
import { CashflowApp } from './ui/app.jsx';

export { mountBoardCards, mountBoardEdges } from './ui/scene.jsx';

function waitForTrails() {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches) return;
  const trails = document.querySelectorAll('#starting-grid .cycle-wall animate');
  return Promise.all(Array.from(trails, (trail) => new Promise((resolve) => {
    // The inline SVG may already have finished while the application was loading.
    if (trail.ownerSVGElement.getCurrentTime() >= trail.getSimpleDuration()) return resolve();
    const finish = () => {
      trail.removeEventListener('endEvent', finish);
      reducedMotion.removeEventListener('change', finish);
      resolve();
    };
    trail.addEventListener('endEvent', finish);
    reducedMotion.addEventListener('change', finish);
  })));
}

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
      waitForTrails(),
    ]);
  } finally {
    document.getElementById('starting-grid')?.remove();
    rootElement.inert = false;
  }
}
