import { createElement as h, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { EmptyState, Surface } from './ui-lab-primitives.js';

const theme = createTheme({
  fontFamily: 'var(--cf-font)',
  fontSizes: { sm: 'var(--cf-font-sm)', md: 'var(--cf-font-md)' },
  radius: { sm: 'var(--cf-radius-sm)', md: 'var(--cf-radius-md)' },
  spacing: { xs: 'var(--cf-space-2)', sm: 'var(--cf-space-4)' },
  defaultRadius: 'sm',
  respectReducedMotion: true,
  focusRing: 'auto',
});

function StorageStatus({ session }) {
  return useSyncExternalStore(session.subscribe, session.getSaveStatus);
}

function BoardShell({ desktop, empty, storageStatus, session, themeName }) {
  return h(MantineProvider, {
    theme,
    forceColorScheme: themeName === 'light' ? 'light' : 'dark',
    withCssVariables: false,
  },
  createPortal(h(StorageStatus, { session }), storageStatus),
  createPortal(h(Surface, { className: 'desktop-required-card cf-desktop-message' },
    h('h2', { id: 'desktop-required-title' }, 'Apri Cashflow su uno schermo più grande'),
    h('p', { id: 'desktop-required-help' }, 'La board richiede una finestra larga almeno 1024 pixel.')), desktop),
  createPortal(h(EmptyState, {
    title: 'Costruisci il tuo flusso',
    description: 'Doppio click qui oppure usa Aggiungi.',
  }), empty));
}

export function mountBoardShell({ desktop, empty, storageStatus, session }) {
  const root = createRoot(document.createElement('div'));
  desktop.replaceChildren();
  empty.replaceChildren();
  storageStatus.replaceChildren();
  return (themeName) => {
    flushSync(() => root.render(h(BoardShell, { desktop, empty, storageStatus, session, themeName })));
  };
}
