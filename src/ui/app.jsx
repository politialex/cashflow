import { createElement as h, useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { MantineProvider, createTheme } from '@mantine/core';
import { MotionConfig } from 'motion/react';
import { Surface } from '../ui-lab-primitives.js';
import { baseBoardMonth, canvasProjectionState, describeNodeList } from '../board-view.js';
import { BoardHeader, BoardToolbar, MapControls, NodePanel } from './chrome.jsx';
import { BackupPopover, CurrencyPopover, NewNodeDialog, QuickEditor, ScenarioEditor } from './editors.jsx';
import { CanvasSimulation, SimulationButton, SimulationDock } from './simulation.jsx';
import { FeedbackLink } from './feedback.jsx';
import { BoardViewport } from './viewport.jsx';

function ConflictNotice({ store }) {
  useEffect(() => {
    function warn(event) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return h('div', { className: 'conflict-notice', role: 'alert' },
    h('span', null, 'Un’altra scheda ha aggiornato gli scenari. Qui il salvataggio è sospeso. Prima di ricaricare, scarica una copia dello scenario aperto per conservare le tue modifiche.'),
    h('button', { type: 'button', className: 'primary-button', onClick: store.downloadBackup }, 'Scarica copia'));
}

const theme = createTheme({
  fontFamily: 'var(--cf-font)',
  fontSizes: { sm: 'var(--cf-font-sm)', md: 'var(--cf-font-md)' },
  radius: { sm: 'var(--cf-radius-sm)', md: 'var(--cf-radius-md)' },
  spacing: { xs: 'var(--cf-space-2)', sm: 'var(--cf-space-4)' },
  defaultRadius: 'sm',
  respectReducedMotion: true,
  focusRing: 'auto',
});

export function CashflowApp({ store, session }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => {
    const media = matchMedia('(min-width: 1024px)');
    const apply = () => {
      const root = document.getElementById('cashflow-app');
      if (!root) return;
      if (media.matches) root.removeAttribute('inert');
      else root.setAttribute('inert', '');
    };
    media.addEventListener('change', apply);
    apply();
    return () => media.removeEventListener('change', apply);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('privacy-active', snap.privacy);
  }, [snap.privacy]);
  useLayoutEffect(() => {
    if (!snap.focus) return;
    const element = document.getElementById(snap.focus.id);
    const target = element ?? (snap.focus.id.startsWith('node-') || snap.focus.id.startsWith('edge-') ? document.getElementById('board-viewport') : null);
    target?.focus({ preventScroll: true });
    if (element && snap.focus.select && element.select) element.select();
  }, [snap.focus]);
  useEffect(() => {
    const onKey = (event) => {
      const current = store.getSnapshot();
      if (!matchMedia('(min-width: 1024px)').matches) return;
      if (current.connection?.transferId) {
        if (event.key === 'Escape') {
          event.preventDefault();
          store.cancelGesture();
        }
        return;
      }
      if (current.editor || current.newNode || current.backupOpen || current.currencyOpen || current.scenarioEditor || current.canvas.open) return;
      if (event.target.matches('input, select, textarea')) return;
      if (store.dragging?.kind === 'node' && event.key !== 'Escape') return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        event.shiftKey ? store.redo() : store.undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        store.redo();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        store.deleteSelection();
      } else if (event.key === 'Escape') {
        if (document.fullscreenElement) return;
        store.escapeBoard();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [store]);
  const projection = canvasProjectionState(snap.board, snap.canvas);
  let month = projection.projection;
  if (!month) {
    try {
      month = baseBoardMonth(snap.board, snap.projectionStart);
    } catch {
      month = { nodes: [] };
    }
  }
  const groups = month.nodes ? describeNodeList(snap.board, month, snap.selection) : [];
  const activeId = snap.scenarios.activeId;
  return h(MotionConfig, { reducedMotion: 'user' }, h(MantineProvider, { theme, forceColorScheme: 'dark', withCssVariables: false },
    createPortal(h(Surface, { className: 'desktop-required-card cf-desktop-message' },
      h('h2', { id: 'desktop-required-title' }, 'Apri Cashflow su uno schermo più grande'),
      h('p', { id: 'desktop-required-help' }, 'La board richiede una finestra larga almeno 1024 pixel.'), h(FeedbackLink)), document.getElementById('desktop-required')),
    h('div', { id: 'cashflow-app' },
      h('a', { className: 'skip-link', href: '#board-viewport' }, 'Vai alla board'),
      h(BoardHeader, { store, snap, session }),
      session.conflict && h(ConflictNotice, { store }),
      h('main', null,
        h('h1', { className: 'visually-hidden' }, 'Cashflow Studio: board dei flussi'),
        h('section', {
          id: 'scenario-panel', className: 'workspace', role: 'tabpanel',
          'aria-label': 'Mappa dei flussi finanziari',
          'aria-labelledby': activeId ? 'scenario-tab-' + activeId : undefined,
        },
        h(NodePanel, { store, snap, groups, money: (cents) => store.money(cents) }),
        h('div', { className: 'board-surface' },
          h(BoardViewport, { store, snap }),
          h('p', { id: 'board-status', role: 'status', 'aria-live': 'polite' }, snap.status),
          h(BoardToolbar, { store, snap }),
          h(MapControls, { store, snap }),
          h(SimulationButton, { store, snap }),
          h(CanvasSimulation, { store, snap })))),
      h(QuickEditor, { store, snap }),
      h(NewNodeDialog, { store, snap }),
      h(BackupPopover, { store, snap }),
      h(CurrencyPopover, { store, snap }),
      h(ScenarioEditor, { store, snap }),
      h(SimulationDock, { store, snap }))));
}
