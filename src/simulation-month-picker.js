import { createElement as h, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

const monthName = new Intl.DateTimeFormat('it-IT', { month: 'long', timeZone: 'UTC' });

function MonthPicker({ input, initialMonth, dialog, onSelect }) {
  const minimum = input.min || '1000-01';
  const maximum = input.max || '9999-12';
  const selected = input.value;
  const start = [minimum, selected || initialMonth, maximum].sort()[1];
  const [year, setYear] = useState(Number(start.slice(0, 4)));

  return h('div', { className: 'month-picker-content' },
    h('header', { className: 'month-picker-header' },
      h('h2', { id: 'simulation-month-title' }, input.getAttribute('aria-label')),
      h('button', { type: 'button', onClick: () => dialog.close(), 'aria-label': 'Chiudi selettore' }, '×')),
    h('div', { className: 'month-picker-year' },
      h('button', { type: 'button', 'aria-label': 'Anno precedente', disabled: year <= Number(minimum.slice(0, 4)),
        onClick: () => setYear(year - 1) }, '←'),
      h('strong', { 'aria-live': 'polite' }, year),
      h('button', { type: 'button', 'aria-label': 'Anno successivo', disabled: year >= Number(maximum.slice(0, 4)),
        onClick: () => setYear(year + 1) }, '→')),
    h('div', { className: 'month-picker-grid' }, Array.from({ length: 12 }, (_, index) => {
      const suffix = String(index + 1).padStart(2, '0');
      const value = String(year).padStart(4, '0') + '-' + suffix;
      const name = monthName.format(new Date('2000-' + suffix + '-01T00:00:00Z'));
      return h('button', { key: index, type: 'button', disabled: value < minimum || value > maximum,
        'aria-pressed': value === selected, onClick: () => {
          if (onSelect) onSelect(value);
          else {
            input.value = value;
            input.dispatchEvent(new Event('change', { bubbles: true }));
          }
          dialog.close();
        } }, name);
    })));
}

export function openMonthPicker(input, initialMonth, trigger, onSelect) {
  const dialog = document.createElement('dialog');
  dialog.className = 'month-picker';
  dialog.setAttribute('aria-labelledby', 'simulation-month-title');
  document.body.append(dialog);
  const root = createRoot(dialog);
  dialog.addEventListener('close', () => {
    root.unmount();
    dialog.remove();
    trigger.focus({ preventScroll: true });
  }, { once: true });
  flushSync(() => root.render(h(MonthPicker, { input, initialMonth, dialog, onSelect })));
  dialog.showModal();
}

export { mountBoardCards, mountBoardEdges, mountBoardViews } from './board-views.js';

export { mountBoardShell } from './board-shell.js';

export { mountBoardViewport } from './board-viewport.js';

export { createSimulationView } from './simulation-panel.jsx';
