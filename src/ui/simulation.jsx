import { createElement as h, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { prefersReducedMotion, transition } from '../motion-tokens.js';
import { RollingNumber } from './rolling-number.jsx';
import { TapButton } from './press.jsx';
import { openMonthPicker } from '../simulation-month-picker.js';
import { clampPanelHeight, panelSummary, resizeByKey } from '../../public/sim-panel.js';
import { accountTypes } from '../board-geometry.js';
import { canvasProjectionState, describeComparison, describeProjection, monthLimits, periodOptions, resolvePeriod } from '../board-view.js';
import { simulateBoard } from '../../public/board-model.js';

function subscribeToMotionPreference(onChange) {
  const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  preference?.addEventListener('change', onChange);
  return () => preference?.removeEventListener('change', onChange);
}

function Icon({ name }) {
  return h('span', { className: 'cf-icon cf-icon-' + name, 'aria-hidden': true });
}

const monthFormat = new Intl.DateTimeFormat('it-IT', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function monthCaption(month, fallback) {
  if (!month) return fallback;
  const date = new Date(month + '-01T00:00:00Z');
  if (!Number.isFinite(date.valueOf())) return fallback;
  const label = monthFormat.format(date);
  return label[0].toUpperCase() + label.slice(1);
}

function MonthControl({ id, label, value, min, max, name, onChange, initialMonth }) {
  const caption = monthCaption(value, label);
  return h('div', { className: 'simulation-month' },
    h('input', {
      id, name, type: 'month', hidden: true, value: value ?? '', min, max, 'aria-label': label,
      onChange: (event) => onChange(event.target.value),
    }),
    h('button', {
      id: id + '-picker', type: 'button', className: 'simulation-month-trigger', 'aria-haspopup': 'dialog',
      'aria-label': value ? label + ': ' + caption : label,
      onClick: (event) => openMonthPicker(document.getElementById(id), initialMonth, event.currentTarget, onChange),
    }, caption));
}

export function CanvasSimulation({ store, snap }) {
  const canvas = snap.canvas;
  const projection = canvasProjectionState(snap.board, canvas);
  if (!canvas.open) return h('section', { id: 'canvas-simulation', 'aria-label': 'Simulazione sulla board', hidden: true });
  const limits = canvas.start ? monthLimits(canvas.start) : {};
  return h('section', {
    id: 'canvas-simulation', 'aria-label': 'Simulazione sulla board',
    onKeyDown: (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      store.closeCanvas();
      document.getElementById('open-simulation')?.focus({ preventScroll: true });
    },
  },
  h('details', { id: 'canvas-sim-options', hidden: projection.optionsHidden },
    h('summary', null, 'Periodi e dettagli'),
    h('div', { className: 'simulation-options' },
      h('button', { id: 'add-simulation-period', type: 'button', disabled: !projection.canAdd, onClick: () => store.addCanvasTarget() }, '+ Simula periodo'),
      h('button', { id: 'simulation-details', type: 'button', 'aria-controls': 'simulation', 'aria-expanded': snap.panel.open, onClick: () => store.openSimulationDetails() }, 'Dettagli'),
      h('div', { id: 'canvas-sim-extra' }, canvas.targets.slice(1).map((date, offset) => {
        const index = offset + 1;
        return h('div', { key: index, className: 'canvas-sim-target' },
          h(MonthControl, { id: 'canvas-target-' + index, label: 'Mese di arrivo ' + (index + 1), value: date, min: limits.min, max: limits.max, initialMonth: canvas.start, onChange: (value) => store.setCanvasTarget(index, value) }),
          h('button', { type: 'button', 'data-show-target': index, disabled: !date, 'aria-label': 'Mostra proiezione ' + (index + 1) + ' sulla board', 'aria-pressed': index === canvas.index, onClick: () => store.showCanvasTarget(index) }, 'Mostra'),
          h('button', { type: 'button', className: 'icon-button', 'aria-label': 'Rimuovi periodo ' + (index + 1), disabled: canvas.targets.length === 1, onClick: () => store.removeCanvasTarget(index) }, '×'));
      })))),
  h('div', { className: 'simulation-range' },
    h('span', { className: 'cf-icon cf-icon-calendar-days', 'aria-hidden': true }),
    h(MonthControl, { id: 'canvas-sim-start', label: 'Mese iniziale', value: canvas.start, initialMonth: canvas.start, onChange: (value) => store.setCanvasStart(value) }),
    h('span', { className: 'simulation-arrow', 'aria-hidden': true }, '→'),
    h('div', { id: 'canvas-sim-targets' },
      h(MonthControl, {
        id: 'canvas-target-0', label: 'Mese di arrivo', value: canvas.targets[0], min: limits.min, max: limits.max,
        initialMonth: canvas.start || undefined, onChange: (value) => store.setCanvasTarget(0, value),
      }),
      canvas.targets.length > 1 && h('button', {
        type: 'button', 'data-show-target': 0, disabled: !canvas.targets[0], 'aria-pressed': canvas.index === 0,
        'aria-label': 'Mostra proiezione 1 sulla board', onClick: () => store.showCanvasTarget(0),
      }, 'Mostra primo periodo')),
    h('button', { id: 'close-canvas-simulation', className: 'icon-button', type: 'button', 'aria-label': 'Chiudi simulazione sulla board', onClick: () => store.closeCanvas() }, h(Icon, { name: 'xmark' }))),
  h('p', { id: 'canvas-sim-status', className: 'field-help' + (projection.error ? '' : ' visually-hidden'), role: 'status' }, projection.status));
}

function PanelSurface(props) {
  const present = useIsPresent();
  return h(motion.section, { ...props, 'data-exiting': present ? undefined : true });
}

export function SimulationDock({ store, snap }) {
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion, () => false);
  const [sizeStatus, setSizeStatus] = useState('');
  const [movementsOpen, setMovementsOpen] = useState(false);
  const collapsedWas = useRef(snap.panel.collapsed);
  useEffect(() => {
    if (collapsedWas.current === snap.panel.collapsed) return undefined;
    collapsedWas.current = snap.panel.collapsed;
    document.documentElement.classList.add('is-sim-collapsing');
    const timer = setTimeout(() => document.documentElement.classList.remove('is-sim-collapsing'), 200);
    return () => clearTimeout(timer);
  }, [snap.panel.collapsed]);
  useEffect(() => { if (snap.movementsOpen) setMovementsOpen(true); }, [snap.movementsOpen]);
  useEffect(() => {
    const sync = () => {
      document.documentElement.style.setProperty('--sim-panel-height', snap.panel.height + 'px');
      const header = document.getElementById('board-header');
      if (header) document.documentElement.style.setProperty('--sim-top', Math.round(header.getBoundingClientRect().bottom + 8) + 'px');
      const panel = document.getElementById('simulation');
      const bar = panel?.querySelector('.sim-panel-header')?.offsetHeight ?? 0;
      if (bar) document.documentElement.style.setProperty('--sim-bar', bar + 'px');
      const offset = !snap.panel.open || !panel ? 0 : snap.panel.collapsed ? bar : panel.offsetHeight;
      document.documentElement.style.setProperty('--sim-offset', offset + 'px');
    };
    sync();
    const onResize = () => store.clampPanel();
    window.addEventListener('resize', onResize);
    const panel = document.getElementById('simulation');
    const observer = panel ? new ResizeObserver(sync) : null;
    if (panel) observer.observe(panel);
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [store, snap.panel.open, snap.panel.height, snap.panel.collapsed]);
  let periods = [];
  let tables = null;
  let comparison = null;
  let period = '';
  try {
    periods = simulateBoard(snap.board, snap.horizon, snap.projectionStart);
    period = resolvePeriod(periods, snap.periodChoice, snap.horizon);
    tables = describeProjection(snap.board, periods, period);
    comparison = describeComparison(snap.board, snap.reference, tables.comparisonPeriod, snap.projectionStart);
  } catch (error) {
    tables = { status: error.message, balances: [], movements: [] };
  }
  const summary = periods.length ? panelSummary(periods, snap.board.nodes, (node) => accountTypes.has(node.type)) : { months: 0, finalBalance: 0 };
  const viewportHeight = globalThis.innerHeight || 900;
  const percent = Math.round(snap.panel.height / viewportHeight * 100);
  const canShrink = resizeByKey('ArrowDown', snap.panel.height, viewportHeight) !== snap.panel.height;
  const canGrow = resizeByKey('ArrowUp', snap.panel.height, viewportHeight) !== snap.panel.height;
  const money = (cents) => snap.privacy ? '••••' : store.money(cents);
  const resize = (key) => {
    if (store.resizePanel(key)) {
      const next = Math.round(store.getSnapshot().panel.height / (globalThis.innerHeight || 900) * 100);
      setSizeStatus('Altezza pannello: ' + next + '% dell’altezza.');
    }
  };
  return h(AnimatePresence, { initial: false }, snap.panel.open && h(PanelSurface, {
    key: 'simulation-panel',
    id: 'simulation',
    className: 'sim-panel' + (snap.panel.collapsed ? ' is-collapsed' : ''),
    'aria-labelledby': 'simulation-heading',
    initial: false,
    // An onUpdate handler keeps this exit on the main-thread clock. WAAPI would
    // follow the document timeline, which the browser test freezes.
    onUpdate: () => {},
    exit: reducedMotion
      ? { opacity: 0, transition: { duration: 0 } }
      : { y: '100%', transition: transition.panelExit },
    onKeyDown: (event) => {
      if (event.key !== 'Escape' || snap.panel.collapsed) return;
      event.preventDefault();
      event.stopPropagation();
      store.collapsePanel();
      document.getElementById('sim-panel-toggle')?.focus({ preventScroll: true });
    },
  },
  h('div', {
    id: 'sim-panel-handle', className: 'sim-panel-handle', role: 'separator', 'aria-orientation': 'horizontal',
    'aria-label': 'Ridimensiona il pannello Simulazione', 'aria-controls': 'simulation', 'aria-valuemin': 25, 'aria-valuemax': 70,
    'aria-valuenow': percent, 'aria-valuetext': percent + '% dell’altezza', tabIndex: 0,
    onKeyDown: (event) => { if (store.resizePanel(event.key)) event.preventDefault(); },
    onPointerDown: (event) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const move = (moveEvent) => store.setPanelHeight(window.innerHeight - moveEvent.clientY);
      const end = () => {
        event.currentTarget.removeEventListener('pointermove', move);
        event.currentTarget.removeEventListener('pointerup', end);
        event.currentTarget.removeEventListener('pointercancel', end);
      };
      event.currentTarget.addEventListener('pointermove', move);
      event.currentTarget.addEventListener('pointerup', end);
      event.currentTarget.addEventListener('pointercancel', end);
    },
  }),
  h('div', { className: 'sim-panel-header' },
    h('button', { id: 'sim-panel-toggle', className: 'sim-panel-toggle', type: 'button', 'aria-expanded': !snap.panel.collapsed, 'aria-controls': 'sim-panel-body', onClick: () => store.togglePanel() },
      h(Icon, { name: 'angle-down' }),
      h('span', { className: 'sim-panel-title' }, h('span', { className: 'eyebrow' }, 'Proiezione'), h('span', { id: 'simulation-heading' }, 'Simulazione'))),
    h('p', { id: 'sim-panel-summary', className: 'sim-panel-summary', 'aria-live': 'polite' }, summary.months ? [summary.months + ' mesi · Disponibilità finale ', h('strong', { key: 'amount', 'data-simulation-amount': '' }, h(RollingNumber, { value: money(summary.finalBalance), resetKey: snap.activeId + (snap.privacy ? ':private' : '') }))] : null),
    h('button', { id: 'close-simulation', className: 'icon-button', type: 'button', 'aria-label': 'Chiudi simulazione', onClick: () => { store.closePanel(); (document.getElementById('open-table') ?? document.getElementById('simulation-details'))?.focus({ preventScroll: true }); } }, h(Icon, { name: 'xmark' }))),
  h('div', { className: 'sim-panel-fold', inert: snap.panel.collapsed || undefined },
    h('form', {
      id: 'simulation-form', className: 'simulation-form',
      onSubmit: (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const months = Number(data.get('months'));
        const start = String(data.get('startMonth'));
        try {
          store.setHorizon(start, months);
        } catch (error) {
          store.setSimulationStatus(error.message);
        }
      },
    },
    h('div', { className: 'field' },
      h('label', { htmlFor: 'projection-start-picker' }, 'Mese iniziale'),
      h(MonthControl, { id: 'projection-start', name: 'startMonth', label: 'Mese iniziale', value: snap.projectionStart, initialMonth: snap.projectionStart, onChange: (value) => store.setHorizon(value, snap.horizon) })),
    h('div', { className: 'field' },
      h('label', { htmlFor: 'projection-length' }, 'Orizzonte in mesi'),
      h('input', { id: 'projection-length', name: 'months', type: 'number', min: 1, max: 120, required: true, value: snap.horizon, onChange: (event) => {
        const months = Number(event.target.value);
        if (months >= 1 && months <= 120) store.setHorizon(snap.projectionStart, months);
      } })),
    h('button', { className: 'primary-button', type: 'submit' }, 'Calcola')),
    h('div', { className: 'field sim-panel-period' },
      h('label', { htmlFor: 'projection-month' }, 'Periodo'),
      h('select', { id: 'projection-month', disabled: snap.board.nodes.length === 0, value: period, onChange: (event) => store.setPeriod(event.target.value) },
        periodOptions(periods).map((option) => h('option', { key: option.value, value: option.value }, option.label)))),
    h('div', { id: 'sim-panel-size', hidden: snap.panel.collapsed, role: 'group', 'aria-label': 'Altezza del pannello' },
      h('button', { id: 'sim-panel-smaller', 'aria-disabled': !canShrink, className: 'icon-button', type: 'button', 'aria-label': 'Riduci altezza del pannello', onClick: () => { if (canShrink) resize('ArrowDown'); } }, h(Icon, { name: 'minus' })),
      h('button', { id: 'sim-panel-larger', 'aria-disabled': !canGrow, className: 'icon-button', type: 'button', 'aria-label': 'Aumenta altezza del pannello', onClick: () => { if (canGrow) resize('ArrowUp'); } }, h(Icon, { name: 'plus' }))),
    h('p', { id: 'sim-panel-size-status', className: 'visually-hidden', role: 'status' }, sizeStatus),
  h('div', { id: 'sim-panel-body', className: 'sim-panel-body' },
    h('p', { id: 'simulation-status', className: 'field-help', role: 'status' }, snap.simulationStatus || tables?.status || ''),
    h('div', { className: 'table-scroll', role: 'region', 'aria-label': 'Risultati', tabIndex: 0 },
      h('table', null,
        h('thead', null, h('tr', null, ['Elemento', 'Inizio', 'Entrate', 'Uscite', 'Rendimento', 'Disponibilità'].map((label) => h('th', { key: label, scope: 'col' }, label)))),
        h('tbody', { id: 'projection-rows' }, (tables?.balances ?? []).map((row) => h('tr', { key: row.id },
          h('th', { scope: 'row' }, row.name),
          h('td', { 'data-private-amount': '' }, money(row.opening)),
          h('td', { className: row.inflow > 0 ? 'positive' : undefined, 'data-private-amount': '' }, money(row.inflow)),
          h('td', { className: row.outflow > 0 ? 'negative' : undefined, 'data-private-amount': '' }, money(row.outflow)),
          h('td', { className: row.interest > 0 ? 'positive' : row.interest < 0 ? 'negative' : undefined, 'data-private-amount': '' }, money(row.interest)),
          h('td', { 'data-private-amount': '' }, money(row.balance))))))),
    h('details', { id: 'scenario-comparison', className: 'summary', hidden: !comparison },
      h('summary', null, 'Confronto con il riferimento'),
      h('div', { className: 'table-scroll', role: 'region', 'aria-label': 'Confronto dei saldi', tabIndex: 0 },
        h('table', null,
          h('caption', { id: 'scenario-comparison-caption' }, comparison?.caption),
          h('thead', null, h('tr', null, ['Conto', 'Riferimento', 'Variante', 'Differenza'].map((label) => h('th', { key: label, scope: 'col' }, label)))),
          h('tbody', { id: 'scenario-comparison-rows' }, (comparison?.rows ?? []).map((row) => h('tr', { key: row.name },
            h('th', { scope: 'row' }, row.name),
            [row.reference, row.variant, row.variant - row.reference].map((amount, index) => h('td', { key: index, 'data-private-amount': '' }, money(amount))))))))),
    h('details', { id: 'projection-event-details', className: 'summary', hidden: !(tables?.movements.length), open: movementsOpen, onToggle: (event) => { if (typeof event.currentTarget?.open === 'boolean') setMovementsOpen(event.currentTarget.open); } },
      h('summary', null, 'Movimenti del periodo'),
      h('div', { className: 'table-scroll', role: 'region', 'aria-label': 'Movimenti in ordine di applicazione', tabIndex: 0 },
        h('table', null,
          h('thead', null, h('tr', null, ['Data', 'Origine', 'Destinazione', 'Cadenza', 'Importo'].map((label) => h('th', { key: label, scope: 'col' }, label)))),
          h('tbody', { id: 'projection-movement-rows' }, (tables?.movements ?? []).map((row) => h('tr', { key: row.key },
            h('td', null, row.day), h('td', null, row.from),
            h('td', null, row.to, row.label && h('div', null, row.label)), h('td', null, row.frequency),
            h('td', { 'data-private-amount': '' }, money(row.amount))))))))))));
}

export function SimulationButton({ store, snap }) {
  return h(TapButton, {
    id: 'open-simulation', className: 'simulation-control flow-specular', type: 'button', hidden: snap.canvas.open,
    'data-sim-panel': snap.panel.open ? (snap.panel.collapsed ? 'collapsed' : 'open') : 'closed',
    'aria-expanded': snap.canvas.open, 'aria-pressed': snap.canvas.open || snap.panel.open, 'aria-controls': 'canvas-simulation',
    onClick: () => store.openCanvas(),
  }, h(Icon, { name: 'play' }), 'Simula');
}
