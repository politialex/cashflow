import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { applyDesignTokens, loadDesignTokens } from '../public/design-tokens.js';
import { createBoardSession } from '../public/board-session.js';
import { createCashflowStore } from './cashflow-store.js';
import { Feedback } from './ui/feedback.jsx';
import { CashflowApp } from './ui/app.jsx';

export { mountBoardCards, mountBoardEdges } from './ui/scene.jsx';

const rootElement = document.getElementById('root');
// A second module URL (the Chromium motion fixture imports the bundle without the cache query)
// must not boot another root over the live board.
if (rootElement && !rootElement.hasAttribute('data-cashflow-root')) {
  rootElement.setAttribute('data-cashflow-root', '');
  if (location.search === '?feedback') {
    document.title = 'Feedback · Cashflow Studio';
    rootElement.classList.add('feedback-page');
    rootElement.inert = false;
    createRoot(rootElement).render(h(Feedback));
  } else {
    await mountBoard();
  }
}

async function mountBoard() {
  const session = createBoardSession();
  session.loadPrivacy();
  const store = createCashflowStore(session);
  globalThis.__cashflowStore = store;
  let loader;
  const timer = setTimeout(() => {
    if (!matchMedia('(min-width: 1024px)').matches) return;
    loader = document.createElement('div');
    loader.id = 'flow-loading';
    loader.setAttribute('role', 'status');
    const rings = document.createElement('span');
    rings.className = 'flow-loading-rings';
    rings.setAttribute('aria-hidden', 'true');
    loader.append(rings, 'Caricamento board…');
    rootElement.before(loader);
  }, 300);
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
    await store.initialize();
  } finally {
    clearTimeout(timer);
    loader?.remove();
    rootElement.inert = false;
  }
}
