import { createSimulationView, mountBoardShell, mountBoardViewport, mountBoardCards, mountBoardEdges, mountBoardViews, openMonthPicker } from './simulation-month-picker.js?v=observed-movements';
import { accountTypes, compareAccountBalances, flowOrder, forecastBalanceOnDate, sharedExpenseShareCents, simulateBoard, validateTransferOverrides } from './board-model.js?v=observed-movements';
import { currentMonth, dateParts, formatMonth, monthIndex, readSchedule } from './flow-calendar.js?v=balance-snapshot';
import { createBoardSession } from './board-session.js';
import { applyDesignTokens, loadDesignTokens } from './design-tokens.js';
import { clampPanelHeight, initialPanel, panelReducer, panelSummary, resizeByKey } from './sim-panel.js';
import { createPopoverController, describeRestore, isCurrencyDirty, validateScenarioName } from './anchored-popover.js';
import { createBoardMotionMarkers } from './board-motion.js?v=board-motion';

const popovers = createPopoverController();
const session = createBoardSession();

try {
  applyDesignTokens(await loadDesignTokens(), 'board');
} catch (error) {
  console.warn('Palette predefinita in uso.', error);
}

const grid = 20;
const canvasView = mountBoardViewport(document.getElementById('board-viewport'), document.getElementById('zoom-level'), grid);
const simulationView = createSimulationView();
const renderBoardShell = mountBoardShell({
  desktop: document.getElementById('desktop-required'),
  empty: document.getElementById('board-empty'),
  session,
  simulationView,
});
renderBoardShell('dark');

const desktopViewport = matchMedia('(min-width: 1024px)');

function updateViewportAvailability() {
  const desktop = desktopViewport.matches;
  for (const child of document.body.children) {
    if (child.id === 'desktop-required') continue;
    child.inert = !desktop;
  }
}

desktopViewport.addEventListener('change', updateViewportAvailability);
updateViewportAvailability();
if (!desktopViewport.matches) await new Promise((resolve) => {
  desktopViewport.addEventListener('change', () => {
    updateViewportAvailability();
    resolve();
  }, { once: true });
});

const cameraKey = 'cashflow-studio.camera.v1';
const currencyCodes = new Set(['EUR', 'USD', 'GBP']);
let displayCurrency = 'EUR';
let displayRate = 1;
let displayFormatter = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const percent = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const boardMotion = createBoardMotionMarkers();
const types = {
  bank: 'Conto bancario', deposit: 'Conto deposito', investment: 'Investimento',
  savings: 'Risparmio', cash: 'Liquidità', source: 'Entrata', expense: 'Spesa', other: 'Altro',
};
const get = (id) => document.getElementById(id);
document.querySelector('meta[name="theme-color"]').content =
  getComputedStyle(document.documentElement).getPropertyValue('--chrome').trim();

const viewport = get('board-viewport');
const fitButton = get('fit-view');
const fullscreenButton = get('toggle-fullscreen');
const mapControls = fitButton.parentElement;
const header = document.querySelector('.site-header');
const boardTools = document.querySelector('.board-tools');
const boardStatus = get('board-status');
const syncHeaderBottom = () => {
  document.body.style.setProperty('--header-bottom', header.getBoundingClientRect().bottom + 'px');
};
new ResizeObserver(syncHeaderBottom).observe(header);
window.addEventListener('resize', syncHeaderBottom);
syncHeaderBottom();
const nodesLayer = get('board-nodes');
const edgesLayer = get('board-edges');
const simulation = get('simulation');
const newNodeDialog = get('new-node-dialog');
const quickEditor = get('quick-editor');
const backupDialog = get('backup');
const backupFile = get('backup-file');
const backupStatus = get('backup-status');
const restoreBackupButton = get('restore-backup');
const nodesPanel = get('nodes-panel');
const toggleNodes = get('toggle-nodes');
const closeNodes = get('close-nodes');
const minZoom = .01;
const world = { width: 6400, height: 4400 };
let camera = { x: 0, y: 0, zoom: 1 };
let cameraRestored = false;
let horizon = 12;
let projectionStart = currentMonth();
let canvasProjection = null;
let canvasSimStart = projectionStart;
let canvasTargets = [];
let canvasTargetIndex = 0;
get('projection-start').value = projectionStart;
let drag = null;
let connection = null;
let connectFrom = null;
let nodeDraft = null;
let quickTarget = null;
let history = [];
let future = [];
let desktopNodesOpen = true;
let fullscreenChanging = false;
let backupRead = 0;
let pendingBackup;
let restoringBackup = false;
let scenarioAction = 'create';
const displayedAmounts = new WeakMap();

function writeAmount(element, text) {
  displayedAmounts.set(element, text);
  element.dataset.privateAmount = '';
  element.textContent = session.getPrivacy() ? '••••' : text;
}

const privateInputs = [...document.querySelectorAll('[data-private-input]')].map((input) => {
  const placeholder = createText('private-amount-placeholder', 'Valore nascosto');
  input.after(placeholder);
  return { input, placeholder };
});

function applyPrivacyMode(privacy) {
  document.documentElement.classList.toggle('privacy-active', privacy);
  get('backup-privacy-warning').hidden = !privacy;
  if (privacy) get('export-backup').setAttribute('aria-describedby', 'backup-privacy-warning');
  else get('export-backup').removeAttribute('aria-describedby');
  document.querySelectorAll('[data-private-amount]').forEach((element) => {
    element.textContent = privacy ? '••••' : displayedAmounts.get(element);
  });
  for (const { input, placeholder } of privateInputs) {
    input.hidden = privacy;
    input.readOnly = privacy;
    placeholder.hidden = !privacy;
  }
}

session.loadPrivacy();
let displayedPrivacy = session.getPrivacy();
applyPrivacyMode(displayedPrivacy);
session.subscribe(() => {
  const privacy = session.getPrivacy();
  if (privacy === displayedPrivacy) return;
  displayedPrivacy = privacy;
  applyPrivacyMode(privacy);
});

const money = (cents) => (displayCurrency === 'EUR' ? '' : '≈ ') + displayFormatter.format(cents * displayRate / 100);
const moneyInput = (cents) => (cents / 100).toFixed(2).replace('.', ',');
const decimalInput = (number) => String(number).replace('.', ',');
const providerName = (node) => typeof node.provider === 'string' ? node.provider.trim() : '';
const signedFlow = (node) => node.monthlyInCents - (node.sharedExpense
  ? sharedExpenseShareCents(node.sharedExpense.totalCents, node.sharedExpense.participants)
  : node.monthlyOutCents);
const id = () => crypto.randomUUID();
const snap = (value) => Math.round(value / grid) * grid;
const nodeIsAccount = (node) => accountTypes.has(node.type);
const nodeSize = (node) => nodeIsAccount(node) ? { width: 160, height: 84 } : { width: 160, height: 58 };
function boundPosition(type, x, y, snapToGrid = false) {
  const { width, height } = nodeSize({ type });
  const limit = (value, max) => Math.max(0, Math.min(
    snapToGrid ? snap(value) : value,
    snapToGrid ? Math.floor(max / grid) * grid : max,
  ));
  return { x: limit(x, world.width - width), y: limit(y, world.height - height) };
}

const cloneBoard = (value = session.board) => structuredClone(value);

function parseDecimal(raw, label, minimum, maximum, digits = 2) {
  const text = String(raw ?? '').trim().replace(',', '.');
  const pattern = new RegExp('^[+-]?\\d+(?:\\.\\d{1,' + digits + '})?$');
  if (!pattern.test(text)) throw new RangeError(label + ': inserisci un numero valido.');
  const value = Number(text);
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new RangeError(label + ': valore compreso tra ' + minimum + ' e ' + maximum + '.');
  }
  return value;
}

function toCents(raw, label, signed = false) {
  return Math.round(parseDecimal(raw, label, signed ? -9_999_999.99 : 0, 9_999_999.99) * 100);
}

function applySignedFlow(target, cents) {
  return { ...target, monthlyInCents: Math.max(0, cents), monthlyOutCents: Math.max(0, -cents) };
}

function nodeName(key) {
  return session.board.nodes.find((node) => node.id === key)?.name ?? 'Elemento';
}

function writeStatus(message) {
  boardStatus.textContent = message;
}

function validateSavedBoard(value) {
  simulateBoard(value, horizon);
  for (const node of value.nodes) {
    if (typeof node.name !== 'string' || !Object.hasOwn(types, node.type)
      || !Number.isFinite(node.x) || !Number.isFinite(node.y)) {
      throw new Error('Board non valida');
    }
  }
  return { ...value, nodes: value.nodes.map((node) => ({ ...node, ...boundPosition(node.type, node.x, node.y) })) };
}

const healthyStorage = await session.initialize({
  validate: validateSavedBoard,
  createDemo: makeDemoBoard,
  onError: () => writeStatus('Le modifiche non sono state salvate. Scarica un backup per conservarle.'),
});
loadDisplayCurrency();
if (!healthyStorage) {
  writeStatus('Non tutti i dati locali sono stati letti. Puoi ripristinare da un file di backup.');
}

try {
  const saved = JSON.parse(localStorage.getItem(cameraKey) ?? 'null');
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
    && Number.isFinite(saved.zoom) && saved.zoom >= minZoom && saved.zoom <= 2) {
    camera = saved;
    cameraRestored = true;
  }
} catch {
  // Un’inquadratura illeggibile può essere sostituita senza perdere la board.
}

function saveCamera() {
  try {
    localStorage.setItem(cameraKey, JSON.stringify(camera));
  } catch {
    // L’inquadratura non impedisce il salvataggio della board.
  }
}

function commit(next, nextSelection, message, record = true) {
  if (session.scenarioChanging) return false;
  try {
    simulateBoard(next, horizon, projectionStart);
    const datedFlows = next.nodes.filter((node) => node.schedule && ['source', 'expense'].includes(node.type));
    for (const node of datedFlows) {
      const links = next.transfers.filter(({ from, to }) => from === node.id || to === node.id);
      if (links.length > 1) throw new RangeError('Un flusso datato può avere un solo collegamento diretto.');
      const link = links[0];
      if (link && (!link.schedule || JSON.stringify(link.schedule) !== JSON.stringify(node.schedule))) {
        throw new RangeError('Allinea la data del collegamento alla cadenza del nodo.');
      }
    }
  } catch (error) {
    writeStatus(error.message);
    return false;
  }
  if (record) {
    history.push(cloneBoard());
    if (history.length > 60) history.shift();
    future = [];
  }
  session.board = { ...next, nodes: next.nodes.map((node) => ({ ...node, ...boundPosition(node.type, node.x, node.y) })) };
  session.selected = nextSelection;
  void session.save(session.board);
  render();
  writeStatus(message);
  return true;
}

function undo() {
  if (session.scenarioChanging || !history.length) return;
  future.push(cloneBoard());
  session.board = history.pop();
  session.selected = null;
  void session.save(session.board);
  render();
  writeStatus('Modifica annullata.');
}

function redo() {
  if (session.scenarioChanging || !future.length) return;
  history.push(cloneBoard());
  session.board = future.pop();
  session.selected = null;
  void session.save(session.board);
  render();
  writeStatus('Modifica ripristinata.');
}

function updatePanels() {
  const visible = desktopNodesOpen;
  const restoreFocus = !visible && (nodesPanel.contains(document.activeElement) || document.activeElement === closeNodes);
  nodesPanel.hidden = !visible;
  closeNodes.hidden = !visible;
  toggleNodes.setAttribute('aria-expanded', String(visible));
  if (restoreFocus) toggleNodes.focus();
}

function screenToWorld(clientX, clientY) {
  const rect = viewport.getBoundingClientRect();
  return {
    x: snap((clientX - rect.left - camera.x) / camera.zoom),
    y: snap((clientY - rect.top - camera.y) / camera.zoom),
  };
}

function applyCamera() {
  canvasView.applyCamera(camera);
  saveCamera();
}

function visibleBoardFrame(contentWidth = 1, contentHeight = 1) {
  const rect = viewport.getBoundingClientRect();
  const areas = visibleFitAreas();
  const fitScale = (area) => Math.min(
    (area.right - area.left) / Math.max(1, contentWidth),
    (area.bottom - area.top) / Math.max(1, contentHeight),
  );
  const fallback = { left: 0, top: 0, right: rect.width, bottom: rect.height };
  const area = areas.reduce((best, current) => fitScale(current) > fitScale(best) ? current : best, areas[0] ?? fallback);
  return {
    left: rect.left + area.left, top: rect.top + area.top,
    right: rect.left + area.right, bottom: rect.top + area.bottom,
  };
}

function visibleBoardCenter() {
  const area = visibleBoardFrame();
  return { x: (area.left + area.right) / 2, y: (area.top + area.bottom) / 2 };
}

function setZoom(nextZoom, clientX, clientY) {
  if (clientX === undefined) {
    const center = visibleBoardCenter();
    clientX = center.x;
    clientY = center.y;
  }
  const rect = viewport.getBoundingClientRect();
  const oldZoom = camera.zoom;
  const zoom = Math.max(minZoom, Math.min(2, nextZoom));
  const worldX = (clientX - rect.left - camera.x) / oldZoom;
  const worldY = (clientY - rect.top - camera.y) / oldZoom;
  camera.zoom = zoom;
  camera.x = clientX - rect.left - worldX * zoom;
  camera.y = clientY - rect.top - worldY * zoom;
  applyCamera();
}

function centerBoard(centerX = viewport.clientWidth / 2, centerY = viewport.clientHeight / 2) {
  camera = { x: centerX - world.width / 2, y: centerY - world.height / 2, zoom: 1 };
}

function visibleFitAreas() {
  const frame = viewport.getBoundingClientRect();
  const overlays = [nodesPanel, mapControls,
    boardTools, header, get('open-simulation'), get('canvas-simulation'), get('simulation')];
  let areas = [{ left: 0, top: 0, right: frame.width, bottom: frame.height }];
  for (const overlay of overlays) {
    if (!overlay) continue;
    const rect = overlay.getBoundingClientRect();
    const blocked = {
      left: rect.left - frame.left - 8, right: rect.right - frame.left + 8,
      top: rect.top - frame.top - 8, bottom: rect.bottom - frame.top + 8,
    };
    if (!rect.width || !rect.height) continue;
    areas = areas.flatMap((area) => {
      if (blocked.right <= area.left || blocked.left >= area.right
        || blocked.bottom <= area.top || blocked.top >= area.bottom) return [area];
      return [
        { ...area, right: blocked.left },
        { ...area, left: blocked.right },
        { ...area, bottom: blocked.top },
        { ...area, top: blocked.bottom },
      ].filter((part) => part.left < part.right && part.top < part.bottom);
    });
  }
  return areas;
}

function fitView(nodes = session.board.nodes) {
  // Keyboard focus can scroll an overflow-hidden viewport before the camera is fitted.
  viewport.scrollTo(0, 0);
  const bounds = nodes.reduce((area, node) => {
    const size = nodeSize(node);
    return {
      left: Math.min(area.left, node.x), top: Math.min(area.top, node.y),
      right: Math.max(area.right, node.x + size.width), bottom: Math.max(area.bottom, node.y + size.height),
    };
  }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const width = nodes.length ? bounds.right - bounds.left : world.width;
  const height = nodes.length ? bounds.bottom - bounds.top : world.height;
  const frame = { left: 0, top: 0, right: viewport.clientWidth, bottom: viewport.clientHeight };
  function scale(area) {
    const availableWidth = area.right - area.left;
    const availableHeight = area.bottom - area.top;
    const padding = Math.min(90, availableWidth / 8, availableHeight / 8);
    return Math.min((availableWidth - padding * 2) / width, (availableHeight - padding * 2) / height);
  }
  const areas = visibleFitAreas();
  const area = areas.reduce((best, current) => scale(current) > scale(best) ? current : best, areas[0] ?? frame);
  const centerX = (area.left + area.right) / 2;
  const centerY = (area.top + area.bottom) / 2;
  if (!nodes.length) {
    centerBoard(centerX, centerY);
    applyCamera();
    return;
  }
  const zoom = Math.max(minZoom, Math.min(1.2, scale(area)));
  camera.zoom = zoom;
  camera.x = centerX - (bounds.left + width / 2) * zoom;
  camera.y = centerY - (bounds.top + height / 2) * zoom;
  applyCamera();
}

function fitSelection() {
  const transfer = session.selected?.kind === 'transfer' && session.board.transfers.find(({ id }) => id === session.selected.id);
  const nodes = session.board.nodes.filter(({ id }) => transfer ? id === transfer.from || id === transfer.to : isNodeSelected(id));
  fitView(nodes.length ? nodes : session.board.nodes);
}

function updateFitControl() {
  const centered = Boolean(session.selected);
  fitButton.title = centered ? 'Centra la selezione' : 'Adatta la vista a tutti i nodi';
  fitButton.setAttribute('aria-label', centered ? 'Centra la selezione' : 'Adatta la vista a tutti i nodi');
}

function updateFullscreenControl() {
  const enabled = document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function';
  const fullscreen = document.fullscreenElement === document.documentElement;
  fullscreenButton.setAttribute('aria-pressed', String(fullscreen));
  fullscreenButton.setAttribute('aria-disabled', String(!enabled));
  fullscreenButton.title = !enabled ? 'Schermo intero non disponibile'
    : fullscreen ? 'Esci dallo schermo intero' : 'Attiva schermo intero';
}

async function toggleFullscreen() {
  if (fullscreenChanging) return;
  if (fullscreenButton.getAttribute('aria-disabled') === 'true') {
    writeStatus('Schermo intero non disponibile in questo browser o contesto.');
    return;
  }
  fullscreenChanging = true;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    writeStatus('Impossibile cambiare modalità schermo intero.');
  } finally {
    fullscreenChanging = false;
    updateFullscreenControl();
  }
}

function makeNode(type, x, y) {
  const defaults = {
    bank: ['Nuovo conto', 0], deposit: ['Conto deposito', 0], investment: ['Investimento', 0],
    savings: ['Risparmio', 0], cash: ['Liquidità', 0], source: ['Nuova entrata', 250_000],
    expense: ['Nuova spesa', -50_000], other: ['Altro', 0],
  };
  const [name, flow] = defaults[type] ?? defaults.other;
  return applySignedFlow({
    id: id(), name, type, ...boundPosition(type, x, y, true), openingCents: 0,
    monthlyInCents: 0, monthlyOutCents: 0, annualRate: 0,
  }, flow);
}

function inferredTransferAmount(from, to) {
  if (from.type === 'source' && from.monthlyInCents) return from.monthlyInCents;
  if (to.type === 'expense' && to.monthlyOutCents) return to.monthlyOutCents;
  return 0;
}

function linkedFlowNode(from, to) {
  if (from.type === 'source' && nodeIsAccount(to)) return from;
  if (to.type === 'expense' && nodeIsAccount(from)) return to;
  return null;
}

function syncFlowTransfer(transfer, node) {
  const updated = { ...transfer, mode: 'fixed', amountCents: Math.abs(signedFlow(node)), percent: 0, frequency: 'monthly' };
  if (node.schedule) updated.schedule = node.schedule;
  else delete updated.schedule;
  return updated;
}

function makeTransfer(from, to) {
  const transfer = {
    id: id(), from: from.id, to: to.id, mode: 'fixed',
    amountCents: inferredTransferAmount(from, to), percent: 0, frequency: 'monthly',
  };
  const owner = linkedFlowNode(from, to);
  return owner?.schedule || owner?.sharedExpense ? syncFlowTransfer(transfer, owner) : transfer;
}

function sharedExpenseForTransfer(transfer) {
  return session.board.nodes.find((node) => node.id === transfer.to && node.sharedExpense);
}

function allowsTransferDates(transfer) {
  const { from, to, schedule } = transfer;
  return [from, to].every((id) => nodeIsAccount(session.board.nodes.find((node) => node.id === id)))
    && (!schedule || (schedule.frequency !== 'interval' && !schedule.annualDistribution));
}

function transferAmount(transfer, firstMonth) {
  if (transfer.mode === 'fixed') return transfer.amountCents;
  const origin = firstMonth.nodes.find(({ id }) => id === transfer.from);
  return Math.round(origin.inflow * transfer.percent / 100);
}

function connectionAnchor(node, side) {
  const size = nodeSize(node);
  return {
    left: { x: node.x, y: node.y + size.height / 2 },
    right: { x: node.x + size.width, y: node.y + size.height / 2 },
    top: { x: node.x + size.width / 2, y: node.y },
    bottom: { x: node.x + size.width / 2, y: node.y + size.height },
  }[side];
}

function bestSides(from, to) {
  const fromSize = nodeSize(from);
  const toSize = nodeSize(to);
  const dx = (to.x + toSize.width / 2) - (from.x + fromSize.width / 2);
  const dy = (to.y + toSize.height / 2) - (from.y + fromSize.height / 2);
  const fromSide = dy > 0 && (dx <= 0 || dy >= dx) ? 'bottom' : 'right';
  const toSide = fromSide === 'bottom' ? (dy >= 0 ? 'top' : 'bottom') : (dx >= 0 ? 'left' : 'right');
  return [fromSide, toSide];
}

function edgeCurve(start, end, startSide) {
  const horizontal = startSide === 'left' || startSide === 'right';
  const distance = Math.max(48, Math.min(180, (horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) * .48));
  const direction = startSide === 'left' || startSide === 'top' ? -1 : 1;
  const first = horizontal ? { x: start.x + distance * direction, y: start.y } : { x: start.x, y: start.y + distance * direction };
  const second = horizontal ? { x: end.x - distance * direction, y: end.y } : { x: end.x, y: end.y - distance * direction };
  return { start, first, second, end };
}

function cubicPath(p0, p1, p2, p3) {
  return 'M ' + p0.x + ' ' + p0.y + ' C ' + p1.x + ' ' + p1.y + ', ' + p2.x + ' ' + p2.y + ', ' + p3.x + ' ' + p3.y;
}

function edgePath(start, end, startSide) {
  const curve = edgeCurve(start, end, startSide);
  return cubicPath(curve.start, curve.first, curve.second, curve.end);
}

function cubicEndUnit(p0, p1, p2, p3) {
  let dx = p3.x - p2.x;
  let dy = p3.y - p2.y;
  if (!dx && !dy) {
    dx = p3.x - p1.x;
    dy = p3.y - p1.y;
  }
  if (!dx && !dy) {
    dx = p3.x - p0.x;
    dy = p3.y - p0.y;
  }
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}

function flowArrowGeometry(start, end, startSide) {
  const { start: p0, first, second, end: tip } = edgeCurve(start, end, startSide);
  const unit = cubicEndUnit(p0, first, second, tip);
  const length = 7;
  const width = 6;
  const base = { x: tip.x - unit.x * length, y: tip.y - unit.y * length };
  const left = { x: base.x - unit.y * (width / 2), y: base.y + unit.x * (width / 2) };
  const right = { x: base.x + unit.y * (width / 2), y: base.y - unit.x * (width / 2) };
  return {
    strokePath: cubicPath(p0, first, second, base),
    arrowPoints: [left, tip, right].map(({ x, y }) => x + ',' + y).join(' '),
  };
}

const renderBoardEdges = mountBoardEdges(edgesLayer);

function bindBoardEdge(element, id) {
  const handlers = new AbortController();
  const options = { signal: handlers.signal };
  element.addEventListener('click', (event) => {
    event.stopPropagation();
    if (event.pointerType === 'touch') openQuickEditor('transfer', id, event.clientX, event.clientY);
    else updateSelection({ kind: 'transfer', id });
  }, options);
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) openQuickEditor('transfer', id);
  }, options);
  element.addEventListener('dblclick', (event) => {
    event.stopPropagation();
    openQuickEditor('transfer', id, event.clientX, event.clientY);
  }, options);
  return () => handlers.abort();
}

function drawEdges(firstMonth, temporaryPoint = null, nodes = session.board.nodes) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const edges = session.board.transfers.map((transfer) => {
    const from = nodeById.get(transfer.from);
    const to = nodeById.get(transfer.to);
    const [fromSide, toSide] = bestSides(from, to);
    const start = connectionAnchor(from, fromSide);
    const end = connectionAnchor(to, toSide);
    const flow = linkedFlowNode(from, to);
    const followsFlow = flow && (transfer.schedule || (transfer.frequency === 'monthly'
      && ((transfer.mode === 'fixed' && transfer.amountCents === Math.abs(signedFlow(flow)))
        || (flow.type === 'source' && transfer.mode === 'percent' && transfer.percent === 100))));
    let label;
    if (!followsFlow) {
      const amount = transferAmount(transfer, firstMonth);
      const cadence = { monthly: '/m', annual: '/y', once: ' una tantum' }[transfer.frequency];
      label = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - 10,
        amount: money(Math.abs(amount)) + (cadence ?? '') };
    }
    return {
      id: transfer.id,
      name: from.name + ' verso ' + to.name,
      selected: session.selected?.kind === 'transfer' && session.selected.id === transfer.id,
      entering: boardMotion.consumeTransfer(transfer.id),
      hitPath: edgePath(start, end, fromSide),
      ...flowArrowGeometry(start, end, fromSide),
      label,
    };
  });
  const previewPath = connection && temporaryPoint
    ? edgePath(connectionAnchor(nodeById.get(connection.from), connection.side), temporaryPoint, connection.side)
    : null;
  renderBoardEdges({ edges, previewPath, bindEdge: bindBoardEdge, writeAmount });
}

function createText(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

function isNodeSelected(key) {
  return session.selected?.kind === 'node' && (session.selected.ids?.has(key) ?? session.selected.id === key);
}

function nodeSelection(ids, lead = ids.at(-1)) {
  if (!ids.length) return null;
  return ids.length === 1 ? { kind: 'node', id: lead } : { kind: 'node', id: lead, ids: new Set(ids) };
}

function setCardSelection(card, name) {
  const active = isNodeSelected(card.dataset.id);
  card.dataset.selected = String(active);
  card.setAttribute('aria-label', name + (active ? ', selezionato' : ', non selezionato'));
}

function updateSelection(selection) {
  session.selected = selection;
  updateFitControl();
  for (const card of nodesLayer.children) {
    setCardSelection(card, card.querySelector('.node-title').textContent);
  }
  for (const item of get('node-list').querySelectorAll('.node-list-item')) {
    item.setAttribute('aria-pressed', String(isNodeSelected(item.dataset.id)));
  }
  for (const edge of edgesLayer.querySelectorAll('.edge-group')) {
    edge.classList.toggle('is-selected', session.selected?.kind === 'transfer' && session.selected.id === edge.dataset.id);
  }
}

function toggleNodeSelection(key) {
  const ids = session.selected?.kind === 'node' ? new Set(session.selected.ids ?? [session.selected.id]) : new Set();
  if (ids.has(key)) {
    ids.delete(key);
    updateSelection(nodeSelection([...ids]));
  } else {
    ids.add(key);
    updateSelection(nodeSelection([...ids], key));
  }
  writeStatus(ids.size ? 'Nodi selezionati: ' + ids.size + '.' : 'Selezione rimossa.');
}

function selectionForMove(node) {
  return isNodeSelected(node.id) ? { ...session.selected, id: node.id } : { kind: 'node', id: node.id };
}

function moveNodes(selection, dx, dy) {
  if (!selection.ids) {
    const node = session.board.nodes.find(({ id }) => id === selection.id);
    const position = boundPosition(node.type, node.x + dx, node.y + dy, true);
    if (position.x === node.x && position.y === node.y) return session.board.nodes;
    return session.board.nodes.map((item) => item === node ? { ...item, ...position } : item);
  }

  // Clamp the common, snapped offset against every selected card before moving any card.
  let left = -Infinity;
  let right = Infinity;
  let top = -Infinity;
  let bottom = Infinity;
  for (const node of session.board.nodes) {
    if (!selection.ids.has(node.id)) continue;
    const size = nodeSize(node);
    left = Math.max(left, -node.x);
    right = Math.min(right, world.width - node.x - size.width);
    top = Math.max(top, -node.y);
    bottom = Math.min(bottom, world.height - node.y - size.height);
  }
  const offsetX = Math.max(Math.ceil(left / grid) * grid, Math.min(snap(dx), Math.floor(right / grid) * grid));
  const offsetY = Math.max(Math.ceil(top / grid) * grid, Math.min(snap(dy), Math.floor(bottom / grid) * grid));
  if (offsetX === 0 && offsetY === 0) return session.board.nodes;
  return session.board.nodes.map((node) => selection.ids.has(node.id)
    ? { ...node, x: node.x + offsetX, y: node.y + offsetY }
    : node);
}

function startNodeDrag(event, node, card) {
  if (drag || connection || event.button !== 0 || event.target.closest('.node-port')) return;
  event.stopPropagation();
  drag = {
    kind: 'node', id: node.id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
    selection: selectionForMove(node), toggle: event.shiftKey && !viewport.classList.contains('connect-mode'),
    linking: viewport.classList.contains('connect-mode'), nodes: session.board.nodes,
  };
  card.setPointerCapture(event.pointerId);
}

function moveNodeDrag(event, node) {
  if (drag?.kind !== 'node' || drag.id !== node.id || drag.pointerId !== event.pointerId || drag.toggle) return;
  const dx = (event.clientX - drag.startX) / camera.zoom;
  const dy = (event.clientY - drag.startY) / camera.zoom;
  if (drag.linking) {
    if (Math.hypot(dx, dy) * camera.zoom < 6) return;
    const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
    drag = null;
    startConnection(event, node, side);
    previewConnection(event.clientX, event.clientY);
    return;
  }
  if (!drag.firstMonth && Math.hypot(dx, dy) < 3) return;
  drag.firstMonth ??= simulateBoard(session.board, 1, projectionStart)[0];
  drag.nodes = moveNodes(drag.selection, dx, dy);
  const positions = new Map(drag.nodes.map((item) => [item.id, item]));
  for (const card of nodesLayer.children) {
    const position = positions.get(card.dataset.id);
    card.style.left = position.x + 'px';
    card.style.top = position.y + 'px';
  }
  drawEdges(drag.firstMonth, null, drag.nodes);
}

function endNodeDrag(event, node) {
  if (drag?.kind !== 'node' || drag.id !== node.id || drag.pointerId !== event.pointerId) return;
  const { nodes, selection, toggle, firstMonth } = drag;
  drag = null;
  if (toggle) {
    toggleNodeSelection(node.id);
  } else if (nodes !== session.board.nodes) {
    commit({ ...session.board, nodes }, selection, 'Posizione aggiornata.');
  } else {
    updateSelection(firstMonth ? selection : nodeSelection([node.id]));
    if (!firstMonth && event.pointerType === 'touch' && !viewport.classList.contains('connect-mode')) {
      openQuickEditor('node', node.id);
    }
  }
}

function startConnection(event, node, side) {
  event.preventDefault();
  event.stopPropagation();
  connection = { from: node.id, side, pointerId: event.pointerId };
  viewport.setPointerCapture(event.pointerId);
  session.selected = { kind: 'node', id: node.id };
  writeStatus('Trascina fino a un altro elemento.');
}

const renderBoardCards = mountBoardCards(nodesLayer);

function bindBoardCard(card, node) {
  const handlers = new AbortController();
  const listen = (type, handler) => card.addEventListener(type, handler, { signal: handlers.signal });
  listen('pointerdown', (event) => startNodeDrag(event, node, card));
  listen('pointermove', (event) => moveNodeDrag(event, node));
  listen('pointerup', (event) => endNodeDrag(event, node));
  listen('lostpointercapture', (event) => {
    if (drag?.kind !== 'node' || drag.pointerId !== event.pointerId) return;
    drag = null;
    render();
  });
  listen('dblclick', (event) => { event.stopPropagation(); openQuickEditor('node', node.id, event.clientX, event.clientY); });
  listen('keydown', (event) => {
    if (event.target !== card) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (event.repeat) return;
      if (viewport.classList.contains('connect-mode')) {
        chooseConnectionNode(node);
      } else if (event.shiftKey) {
        toggleNodeSelection(node.id);
      } else {
        openQuickEditor('node', node.id);
      }
      return;
    }
    const direction = { ArrowLeft: [-grid, 0], ArrowRight: [grid, 0], ArrowUp: [0, -grid], ArrowDown: [0, grid] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const scale = event.shiftKey ? 3 : 1;
    const selection = selectionForMove(node);
    const nodes = moveNodes(selection, direction[0] * scale, direction[1] * scale);
    if (nodes === session.board.nodes) return;
    if (commit({ ...session.board, nodes }, selection, 'Posizione aggiornata.')) {
      nodesLayer.querySelector('[data-id="' + CSS.escape(node.id) + '"]').focus({ preventScroll: true });
    }
  });
  return () => handlers.abort();
}

function renderBoard(firstMonth) {
  const displayedMonth = canvasProjection ?? firstMonth;
  get('board-empty').hidden = session.board.nodes.length > 0;
  const results = new Map(displayedMonth.nodes.map((result) => [result.id, result]));
  const nodes = new Map(session.board.nodes.map((node) => [node.id, node]));
  const cards = session.board.nodes.map((node) => {
    const { balance } = results.get(node.id);
    const account = nodeIsAccount(node);
    const flow = signedFlow(node);
    const provider = providerName(node);
    const projected = account && Boolean(canvasProjection);
    return {
      id: node.id, name: node.name, type: node.type, x: node.x, y: node.y, account, provider, projected,
      entering: boardMotion.consumeNode(node.id),
      selected: isNodeSelected(node.id),
      metadata: provider ? types[node.type] + ' · ' + provider : types[node.type],
      balance: account ? money(balance) : (flow >= 0 ? '+' : '−') + money(Math.abs(flow)),
      balanceClass: 'node-balance' + (account && balance ? (balance > 0 ? ' balance-credit' : ' balance-debit') : ''),
      caption: account ? (projected ? 'Proiezione · ' + displayedMonth.date : 'Disponibilità')
        : (flow >= 0 ? 'Entrata mensile' : 'Uscita mensile'),
      rate: account && node.annualRate ? percent.format(node.annualRate) + '% annuo' : '',
    };
  });
  renderBoardCards({
    cards,
    writeAmount,
    bindCard: (card, id) => bindBoardCard(card, nodes.get(id)),
    connect: (event, id, side) => startConnection(event, nodes.get(id), side),
  });
  drawEdges(displayedMonth);
}

function setValues(form, values) {
  for (const [key, value] of Object.entries(values)) form.elements.namedItem(key).value = value;
}

function parseObservedMovements(value) {
  const movements = [];
  for (const [index, line] of value.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const match = /^\s*(\d{4}-\d{2}-\d{2})\s*;([^;]+)(?:;(.*))?$/.exec(line);
    try {
      if (!match) throw new RangeError();
      const [, date, amount, description = ''] = match;
      dateParts(date);
      movements.push({ date, amountCents: toCents(amount, 'Importo del movimento', true), description: description.trim() });
    } catch {
      throw new RangeError('Controlla data e importo alla riga ' + (index + 1) + '.');
    }
  }
  return movements;
}

function renderObservedMovementCount() {
  const output = get('quick-observed-movements-count');
  try {
    const { length } = parseObservedMovements(get('quick-observed-movements').value);
    output.textContent = length === 1 ? '1 movimento pronto.' : length + ' movimenti pronti.';
  } catch (error) {
    output.textContent = error.message;
  }
}

function renderBalanceReconciliation() {
  const region = get('quick-reconciliation');
  const values = get('quick-reconciliation-values');
  const status = get('quick-reconciliation-status');
  region.hidden = true;
  values.hidden = true;
  status.textContent = '';
  if (quickTarget?.kind !== 'node') return;
  const date = get('quick-observed-date').value;
  const observed = get('quick-observed-balance').value;
  if (!date || !observed.trim()) return;
  let amount;
  try {
    dateParts(date);
    amount = toCents(observed, 'Saldo rilevato', true);
  } catch {
    return;
  }
  const forecast = forecastBalanceOnDate(session.board, quickTarget.id, date, projectionStart, horizon);
  region.hidden = false;
  if (forecast === null) {
    status.textContent = 'La data è fuori dal periodo della simulazione.';
    return;
  }
  writeAmount(get('quick-reconciliation-forecast'), money(forecast));
  writeAmount(get('quick-reconciliation-difference'), money(amount - forecast));
  values.hidden = false;
}

function renderEditorSummary(node) {
  const result = simulateBoard(session.board, 1, projectionStart)[0].nodes.find(({ id }) => id === node.id);
  const details = document.createElement('dl');
  for (const [label, value] of Object.entries({ Entrate: result.inflow, Uscite: result.outflow, Disponibilità: result.balance })) {
    const term = document.createElement('dt');
    const amount = document.createElement('dd');
    term.textContent = label;
    writeAmount(amount, money(value));
    if (label === 'Entrate' && value > 0) amount.className = 'positive';
    if (label === 'Uscite' && value > 0) amount.className = 'negative';
    details.append(term, amount);
  }
  const summary = get('quick-node-summary');
  summary.closest('details').open = false;
  summary.replaceChildren(details);
}

const { renderList, renderBalances, renderMovements } = mountBoardViews({
  list: get('node-list'),
  balances: get('projection-rows'),
  movements: get('projection-movement-rows'),
});

function renderNodeList(firstMonth) {
  const list = get('node-list');
  const previousGroups = new Map([...list.querySelectorAll('details')].map((section) => [section.dataset.group, section.open]));
  const results = new Map(firstMonth.nodes.map((result) => [result.id, result]));
  const accounts = new Map(session.board.nodes.filter(nodeIsAccount).map((node) => [node.id, { node, incoming: [], outgoing: [] }]));
  const linkedAccounts = new Map();
  for (const { from, to } of session.board.transfers) {
    const accountId = accounts.has(from) ? from : to;
    const nodeId = accountId === from ? to : from;
    if (!accounts.has(accountId) || accounts.has(nodeId)) continue;
    if (!linkedAccounts.has(nodeId)) linkedAccounts.set(nodeId, new Set());
    linkedAccounts.get(nodeId).add(accountId);
  }
  const shared = [];
  const unassigned = [];
  for (const node of session.board.nodes) {
    if (nodeIsAccount(node)) continue;
    const linked = linkedAccounts.get(node.id);
    if (linked?.size === 1) {
      const account = accounts.get([...linked][0]);
      const direction = signedFlow(node) < 0 || (signedFlow(node) === 0 && node.type === 'expense') ? 'outgoing' : 'incoming';
      account[direction].push(node);
    } else {
      (linked?.size > 1 ? shared : unassigned).push(node);
    }
  }

  function makeItem(node, label = node.name) {
    const result = results.get(node.id);
    const flow = signedFlow(node);
    const cashFlow = !nodeIsAccount(node);
    return {
      node,
      label,
      selected: isNodeSelected(node.id),
      amount: cashFlow ? (flow < 0 ? '− ' : '+ ') + money(Math.abs(flow)) : money(result.balance),
      amountClass: 'list-value' + (cashFlow ? (flow < 0 ? ' is-outgoing' : ' is-incoming') : ''),
    };
  }

  function makeGroup(key, title, items, defaultOpen = true) {
    return { key, title, items, open: previousGroups.get(key) ?? defaultOpen };
  }

  const groups = [...accounts.values()].map(({ node, incoming, outgoing }, index) => makeGroup(
    'account-' + node.id, node.name, [makeItem(node, 'Saldo'), ...incoming.map((flow) => makeItem(flow)),
      ...outgoing.map((flow) => makeItem(flow))], index === 0,
  ));
  if (shared.length) groups.push(makeGroup('shared', 'Collegati a più conti', shared.map((node) => makeItem(node))));
  if (unassigned.length) groups.push(makeGroup('unassigned', 'Senza conto', unassigned.map((node) => makeItem(node))));
  get('node-list-empty').hidden = session.board.nodes.length > 0;
  renderList({ groups, writeAmount, onSelect: (node) => {
    updateSelection({ kind: 'node', id: node.id });
    const size = nodeSize(node);
    const center = visibleBoardCenter();
    const rect = viewport.getBoundingClientRect();
    camera.x = center.x - rect.left - (node.x + size.width / 2) * camera.zoom;
    camera.y = center.y - rect.top - (node.y + size.height / 2) * camera.zoom;
    applyCamera();
    list.querySelector('[data-id="' + CSS.escape(node.id) + '"]')?.focus({ preventScroll: true });
  } });
}

function drawScenarioComparison(period) {
  const reference = session.reference;
  const comparison = get('scenario-comparison');
  comparison.hidden = !reference;
  const rowsElement = get('scenario-comparison-rows');
  rowsElement.replaceChildren();
  if (!reference) return;
  const baseline = simulateBoard(reference.board, period.month, projectionStart).at(-1);
  const { rows, total } = compareAccountBalances([reference.board, baseline], [session.board, period]);
  get('scenario-comparison-caption').textContent = reference.name + ' · ' + period.date;
  for (const row of [...rows, { ...total, name: 'Totale' }]) {
    const item = rowsElement.insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = row.name;
    item.append(heading);
    for (const amount of [row.reference, row.variant, row.variant - row.reference]) {
      writeAmount(item.insertCell(), money(amount));
    }
  }
}

function drawProjection(periods, selection) {
  const year = String(selection).startsWith('y') ? selection.slice(1) : null;
  const selectedPeriods = year ? periods.filter(({ date }) => date.startsWith(year)) : [periods[Number(selection) - 1]];
  const first = selectedPeriods[0];
  drawScenarioComparison(selectedPeriods.at(-1));
  const totals = first.nodes.map((node, index) => {
    const rest = selectedPeriods.slice(1);
    return rest.reduce((sum, { nodes }) => {
      const current = nodes[index];
      return { ...sum, inflow: sum.inflow + current.inflow, outflow: sum.outflow + current.outflow,
        interest: sum.interest + current.interest, balance: current.balance };
    }, node);
  });
  const ranks = flowOrder(session.board);
  totals.sort((left, right) => ranks.get(left.id) - ranks.get(right.id));
  renderBalances({ writeAmount, rows: totals.map((result) => {
    const { id, opening, inflow, outflow, interest, balance } = result;
    return { key: id, cells: [
      { header: true, text: nodeName(id) },
      { amount: true, text: money(opening) },
      { amount: true, text: money(inflow), className: inflow > 0 ? 'positive' : undefined },
      { amount: true, text: money(outflow), className: outflow > 0 ? 'negative' : undefined },
      { amount: true, text: money(interest), className: interest > 0 ? 'positive' : interest < 0 ? 'negative' : undefined },
      { amount: true, text: money(balance) },
    ] };
  }) });
  get('simulation-status').textContent = year ? 'Anno ' + year + ' · ' + selectedPeriods.length + ' mesi simulati'
    : 'Mese ' + first.month + ' di ' + periods.length;
  const nodeRules = new Map(session.board.nodes.map((node) => [node.id, node]));
  const transferRules = new Map(session.board.transfers.map((transfer) => [transfer.id, transfer]));
  const rows = selectedPeriods.flatMap(({ date, timeline }) => timeline.flatMap((event, eventIndex) => {
    const isTransfer = event.kind === 'transfer';
    const rule = (isTransfer ? transferRules : nodeRules).get(event.id);
    const schedule = rule?.schedule;
    const frequency = schedule?.annualDistribution === 'installments' ? '12 quote annue'
      : schedule?.frequency === 'interval' ? 'Ogni ' + schedule.intervalMonths + ' mesi'
      : { monthly: 'Mensile', annual: 'Annuale', once: 'Una tantum' }[schedule?.frequency ?? rule?.frequency ?? 'monthly'];
    const day = date + '-' + String(event.day).padStart(2, '0');
    const movements = isTransfer ? [[nodeName(event.from), nodeName(event.to), event.amount]]
      : [['Esterno', nodeName(event.id), event.inflow], [nodeName(event.id), 'Esterno', event.outflow]].filter((item) => item[2]);
    return movements.map(([from, to, amount], index) => ({
      key: date + '-' + eventIndex + '-' + index,
      cells: [day, from, to, frequency].map((text) => ({ text })).concat({ amount: true, text: money(amount) }),
    }));
  }));
  renderMovements({ rows, writeAmount });
  get('projection-event-details').hidden = !rows.length;
}

function render() {
  calculateCanvasProjection();
  updateFitControl();
  const periods = simulateBoard(session.board, horizon, projectionStart);
  renderBoard(periods[0]);
  renderNodeList(canvasProjection ?? periods[0]);
  const projectionMonth = get('projection-month');
  const previous = projectionMonth.value;
  const years = new Set(periods.map(({ date }) => date.slice(0, 4)));
  projectionMonth.replaceChildren(
    ...periods.map(({ month, date }) => new Option('Mese ' + month + ' · ' + date, month)),
    ...[...years].map((year) => new Option('Anno ' + year, 'y' + year)),
  );
  projectionMonth.value = previous && [...projectionMonth.options].some(({ value }) => value === previous)
    ? previous : String(Math.min(Number(previous) || horizon, horizon));
  projectionMonth.disabled = session.board.nodes.length === 0;
  drawProjection(periods, projectionMonth.value);
  updatePanelSummary(periods);
  applyCamera();
}

function boardElement(kind, key) {
  const layer = kind === 'node' ? nodesLayer : edgesLayer;
  return layer.querySelector('[data-id="' + CSS.escape(key) + '"]');
}

function placePopover(popover, rect) {
  if (!popover.matches(':popover-open')) popover.showPopover();
  const margin = 12;
  const gap = 12;
  const { offsetWidth: width, offsetHeight: height } = popover;
  const right = rect.right + gap;
  const left = right + width <= innerWidth - margin ? right : rect.left - width - gap;
  popover.style.left = Math.max(margin, Math.min(left, innerWidth - width - margin)) + 'px';
  popover.style.top = Math.max(margin, Math.min(rect.top, innerHeight - height - margin)) + 'px';
}

function pointAnchor(x, y) {
  return { left: x, right: x, top: y };
}

function openNewNode(clientX = null, clientY = null, origin = connectFrom, trigger = viewport) {
  const center = clientX === null ? visibleBoardCenter() : { x: clientX, y: clientY };
  nodeDraft = { position: screenToWorld(center.x, center.y), origin: origin?.id, trigger };
  const anchor = clientX === null && trigger !== viewport ? trigger.getBoundingClientRect() : pointAnchor(center.x, center.y);
  placePopover(newNodeDialog, anchor);
  get('new-node-form').querySelector('button[name="type"]').focus({ preventScroll: true });
}

function closeNewNode(restoreFocus = true) {
  const trigger = nodeDraft.trigger;
  nodeDraft = null;
  newNodeDialog.hidePopover();
  if (restoreFocus) (trigger.isConnected ? trigger : viewport).focus({ preventScroll: true });
}

function updateScheduleFields() {
  const mode = get('quick-schedule').value;
  const date = get('quick-schedule-start');
  const previous = date.value;
  date.type = mode === 'once' ? 'month' : 'date';
  date.labels[0].textContent = mode === 'once' ? 'Mese della spesa o entrata' : 'Data di partenza';
  if (previous) date.value = date.type === 'month' ? previous.slice(0, 7) : previous.length === 7 ? previous + '-01' : previous;
  get('quick-schedule-fields').hidden = !mode;
  get('quick-schedule-interval-field').hidden = mode !== 'interval';
}

function updateEditorFields() {
  const type = get('quick-type').value;
  const account = accountTypes.has(type);
  for (const field of quickEditor.querySelectorAll('.quick-account-field')) field.hidden = !account;
  const expense = type === 'expense';
  const share = expense && get('quick-share-enabled').checked;
  get('quick-share-toggle-field').hidden = !expense;
  get('quick-share-fields').hidden = !share;
  get('quick-flow-field').hidden = share;
  if (share) updateShareQuote();
  get('quick-transfer-value').labels[0].textContent = get('quick-transfer-mode').value === 'percent'
    ? 'Percentuale delle entrate (%)' : 'Importo (€)';
}

function updateShareQuote() {
  let quote = '—';
  try {
    const total = toCents(get('quick-share-total').value, 'Totale della spesa');
    quote = money(sharedExpenseShareCents(total, Number(get('quick-share-people').value)));
  } catch {
    // An incomplete edit has no preview and is checked when the editor closes.
  }
  writeAmount(get('quick-share-amount'), quote);
}

function clearEditorError() {
  const invalid = quickEditor.querySelector('[aria-invalid]');
  if (invalid) {
    invalid.removeAttribute('aria-invalid');
    if (invalid === get('quick-flow')) invalid.setAttribute('aria-describedby', 'quick-flow-help');
    else if (invalid === get('quick-transfer-exclusions')) invalid.setAttribute('aria-describedby', 'quick-transfer-exclusions-help');
    else if (invalid === get('quick-transfer-overrides')) invalid.setAttribute('aria-describedby', 'quick-transfer-overrides-help');
    else if (invalid === get('quick-observed-movements')) invalid.setAttribute('aria-describedby', 'quick-observed-movements-help');
    else invalid.removeAttribute('aria-describedby');
  }
  get('quick-error').textContent = '';
}

function openQuickEditor(kind, key, clientX = null, clientY = null) {
  if (quickTarget && !applyQuickEditor(false)) return;
  const node = kind === 'node' ? session.board.nodes.find(({ id }) => id === key) : null;
  const transfer = kind === 'transfer' ? session.board.transfers.find(({ id }) => id === key) : null;
  if (!node && !transfer) return;
  quickTarget = { kind, id: key };
  updateSelection(quickTarget);
  clearEditorError();
  get('quick-node-fields').hidden = !node;
  get('quick-transfer-fields').hidden = !transfer;
  const form = get('quick-form');
  const element = boardElement(kind, key);
  if (node) {
    get('quick-title').textContent = 'Modifica ' + node.name;
    get('quick-position').open = false;
    get('quick-balance-snapshot').open = false;
    setValues(form, {
      name: node.name, provider: providerName(node), type: node.type, opening: moneyInput(node.openingCents),
      observedDate: node.balanceSnapshot?.date ?? '',
      observedBalance: node.balanceSnapshot ? moneyInput(node.balanceSnapshot.balanceCents) : '',
      observedMovements: (node.observedMovements ?? []).map(({ date, amountCents, description }) =>
        date + '; ' + moneyInput(amountCents) + (description ? '; ' + description : '')).join('\n'),
      positionX: node.x, positionY: node.y,
      flow: (signedFlow(node) >= 0 ? '+' : '') + moneyInput(signedFlow(node)), annualRate: decimalInput(node.annualRate),
    });
    get('quick-share-enabled').checked = Boolean(node.sharedExpense);
    get('quick-share-total').value = moneyInput(node.sharedExpense?.totalCents ?? Math.abs(signedFlow(node)));
    get('quick-share-people').value = node.sharedExpense?.participants ?? 2;
    const schedule = node.schedule;
    get('quick-schedule').value = schedule?.annualDistribution === 'installments' ? 'installments' : schedule?.frequency ?? '';
    get('quick-schedule-start').type = schedule?.frequency === 'once' ? 'month' : 'date';
    get('quick-schedule-start').value = schedule?.frequency === 'once' ? schedule.startDate.slice(0, 7) : schedule?.startDate ?? '';
    get('quick-schedule-interval').value = schedule?.intervalMonths ?? 2;
    updateScheduleFields();
    renderObservedMovementCount();
    renderEditorSummary(node);
  } else {
    get('quick-title').textContent = 'Modifica collegamento';
    get('quick-transfer-route').textContent = nodeName(transfer.from) + ' → ' + nodeName(transfer.to);
    const shared = sharedExpenseForTransfer(transfer);
    setValues(form, {
      mode: shared ? 'fixed' : transfer.mode, frequency: shared ? 'monthly' : transfer.schedule?.frequency ?? transfer.frequency,
      transferStart: transfer.schedule?.startDate ?? '', transferEnd: transfer.schedule?.endDate ?? '',
      transferExclusions: transfer.schedule?.excludedDates?.join(', ') ?? '',
      transferOverrides: Object.entries(transfer.amountOverrides ?? {}).map(([date, amount]) => date + ' = ' + moneyInput(amount)).join('\n'),
      value: shared ? moneyInput(Math.abs(signedFlow(shared)))
        : transfer.mode === 'fixed' ? moneyInput(transfer.amountCents) : decimalInput(transfer.percent),
    });
  }
  const editableDates = Boolean(transfer && allowsTransferDates(transfer));
  const linked = Boolean(transfer && !editableDates && (transfer.schedule || sharedExpenseForTransfer(transfer)));
  get('quick-transfer-endpoints').hidden = !editableDates;
  if (editableDates) {
    for (const [field, value] of [['quick-transfer-from', transfer.from], ['quick-transfer-to', transfer.to]]) {
      const select = get(field);
      select.replaceChildren(...session.board.nodes.filter(nodeIsAccount).map((account) => new Option(account.name, account.id)));
      select.value = value;
    }
  }
  get('quick-transfer-dates').hidden = !editableDates;
  get('quick-linked-flow').hidden = !linked;
  for (const id of ['quick-transfer-mode', 'quick-transfer-frequency', 'quick-transfer-value']) get(id).disabled = linked;
  updateEditorFields();
  const rect = element.getBoundingClientRect();
  const anchor = node || clientX === null ? rect : pointAnchor(clientX, clientY);
  placePopover(quickEditor, anchor);
  const input = get(node ? 'quick-name' : 'quick-transfer-value');
  (input.hidden || input.disabled ? get('close-quick-editor') : input).focus({ preventScroll: true });
  if (!input.hidden && !input.disabled) input.select();
}

function closeQuickEditor(restoreFocus = true) {
  const { kind, id } = quickTarget;
  quickTarget = null;
  quickEditor.hidePopover();
  if (restoreFocus) (boardElement(kind, id) ?? viewport).focus({ preventScroll: true });
}

function applyQuickEditor(restoreFocus = true) {
  clearEditorError();
  const { kind, id } = quickTarget;
  const collection = kind === 'node' ? 'nodes' : 'transfers';
  const current = session.board[collection].find((item) => item.id === id);
  if (!current) {
    closeQuickEditor(restoreFocus);
    return true;
  }
  let field;
  const read = (id, parser = (value) => value) => {
    field = get(id);
    return parser(field.value);
  };
  let updated;
  let transfers = session.board.transfers;
  try {
    if (kind === 'node') {
      const name = read('quick-name', (value) => {
        if (!value.trim()) throw new RangeError('Inserisci il nome.');
        return value.trim();
      });
      const provider = read('quick-provider').trim();
      const type = read('quick-type');
      const account = accountTypes.has(type);
      const readPosition = (axis, limit) => read('quick-position-' + axis, (value) => {
        if (value === String(current[axis])) return current[axis];
        const position = Number(value);
        if (!value || !Number.isInteger(position) || position < 0 || position > limit) {
          throw new RangeError('Inserisci una posizione intera da 0 a ' + limit + ' px.');
        }
        return position;
      });
      const { width, height } = nodeSize({ type });
      const x = readPosition('x', world.width - width);
      const y = readPosition('y', world.height - height);
      let sharing;
      let flow;
      if (type === 'expense' && get('quick-share-enabled').checked) {
        const totalCents = read('quick-share-total', (value) => toCents(value, 'Totale della spesa'));
        const participants = read('quick-share-people', Number);
        flow = -sharedExpenseShareCents(totalCents, participants);
        sharing = current.sharedExpense?.totalCents === totalCents && current.sharedExpense.participants === participants
          ? current.sharedExpense : { ...current.sharedExpense, totalCents, participants };
      } else {
        flow = read('quick-flow', (value) => toCents(value, 'Flusso', true));
      }
      updated = applySignedFlow({
        ...current, name, type, x, y,
        openingCents: account ? read('quick-opening', (value) => toCents(value, 'Saldo iniziale', true)) : 0,
        annualRate: account ? read('quick-rate', (value) => parseDecimal(value, 'Rendimento', -100, 100, 4)) : 0,
      }, flow);
      const observedDate = get('quick-observed-date').value;
      const observedBalance = get('quick-observed-balance').value;
      if (account && (observedDate || observedBalance)) {
        const date = read('quick-observed-date', (value) => {
          dateParts(value);
          return value;
        });
        const balanceCents = read('quick-observed-balance', (value) => toCents(value, 'Saldo rilevato', true));
        if (date !== current.balanceSnapshot?.date || balanceCents !== current.balanceSnapshot?.balanceCents) {
          updated.balanceSnapshot = { date, balanceCents };
        }
      } else {
        delete updated.balanceSnapshot;
      }
      const movements = account ? read('quick-observed-movements', parseObservedMovements) : [];
      if (!movements.length) delete updated.observedMovements;
      else if (JSON.stringify(movements) !== JSON.stringify(current.observedMovements)) updated.observedMovements = movements;
      if (sharing !== current.sharedExpense) updated.sharedExpense = sharing;
      if (provider !== providerName(current)) updated.provider = provider;
      const scheduleMode = read('quick-schedule');
      let schedule;
      if (scheduleMode) {
        const date = read('quick-schedule-start');
        if (!date) throw new RangeError('Seleziona la data del flusso.');
        let startDate = date;
        if (date.length === 7) startDate = current.schedule?.startDate.startsWith(date) ? current.schedule.startDate : date + '-01';
        const frequency = scheduleMode === 'installments' ? 'annual' : scheduleMode;
        schedule = { ...current.schedule, frequency, startDate };
        if (scheduleMode === 'installments') schedule.annualDistribution = 'installments';
        else delete schedule.annualDistribution;
        if (scheduleMode === 'interval') schedule.intervalMonths = read('quick-schedule-interval', Number);
        else delete schedule.intervalMonths;
      }
      if (JSON.stringify(schedule) !== JSON.stringify(current.schedule) || signedFlow(updated) !== signedFlow(current)
        || sharing !== current.sharedExpense) {
        updated.schedule = schedule;
        const links = session.board.transfers.filter(({ from, to }) => from === id || to === id);
        const link = links.length === 1 ? links[0] : null;
        const previousSource = link && session.board.nodes.find((node) => node.id === link.from);
        const previousTarget = link && session.board.nodes.find((node) => node.id === link.to);
        const owner = link && linkedFlowNode(previousSource, previousTarget);
        const matching = owner?.id === id && (link.schedule
          || (link.frequency === 'monthly' && ((link.mode === 'fixed' && link.amountCents === Math.abs(signedFlow(current)))
            || (current.type === 'source' && link.mode === 'percent' && link.percent === 100))));
        if ((matching || (owner?.id === id && (sharing || current.sharedExpense))) && updated.type === current.type) {
          transfers = transfers.map((item) => item === link ? syncFlowTransfer(item, updated) : item);
        } else if (link?.schedule && updated.type !== current.type) {
          throw new RangeError('Rimuovi prima la cadenza collegata al nodo.');
        }
      }
    } else {
      const editableDates = allowsTransferDates(current);
      if (!editableDates && (current.schedule || sharedExpenseForTransfer(current))) {
        closeQuickEditor(restoreFocus);
        return true;
      }
      const mode = read('quick-transfer-mode');
      const frequency = read('quick-transfer-frequency');
      const value = read('quick-transfer-value', (raw) => parseDecimal(raw, 'Valore', 0, mode === 'fixed' ? 9_999_999.99 : 100));
      const from = editableDates ? read('quick-transfer-from') : current.from;
      const to = editableDates ? read('quick-transfer-to', (destination) => {
        if (!canConnect(from, destination, id)) throw new RangeError('Scegli due conti diversi che non siano già collegati in questa direzione.');
        return destination;
      }) : current.to;
      updated = {
        ...current, from, to, mode, frequency,
        amountCents: mode === 'fixed' ? Math.round(value * 100) : 0,
        percent: mode === 'percent' ? value : 0,
      };
      if (editableDates) {
        const startDate = read('quick-transfer-start', (value) => {
          if (!value && (get('quick-transfer-end').value || get('quick-transfer-exclusions').value.trim())) {
            throw new RangeError('Inserisci la data di inizio.');
          }
          if (value) readSchedule({ frequency, startDate: value });
          return value;
        });
        const endDate = read('quick-transfer-end', (value) => {
          if (value) readSchedule({ frequency, startDate, endDate: value });
          return value;
        });
        if (startDate) {
          const schedule = { ...current.schedule, frequency, startDate };
          if (endDate) schedule.endDate = endDate;
          else delete schedule.endDate;
          const excludedDates = read('quick-transfer-exclusions', (value) => {
            const dates = [...new Set(value.split(',').map((date) => date.trim()).filter(Boolean))].sort();
            readSchedule({ ...schedule, excludedDates: dates });
            return dates;
          });
          if (excludedDates.length) schedule.excludedDates = excludedDates;
          else delete schedule.excludedDates;
          if (JSON.stringify(schedule) !== JSON.stringify(current.schedule)) updated.schedule = schedule;
        } else {
          delete updated.schedule;
        }
        const overrides = read('quick-transfer-overrides', (value) => {
          const entries = new Map();
          for (const line of value.split('\n').map((line) => line.trim()).filter(Boolean)) {
            const match = /^(\d{4}-\d{2}-\d{2})\s*=\s*(.+)$/.exec(line);
            if (!match) throw new RangeError('Usa una riga per data nel formato AAAA-MM-GG = importo.');
            const [, date, amount] = match;
            if (entries.has(date)) throw new RangeError('Importo duplicato per il ' + date + '.');
            entries.set(date, toCents(amount, 'Importo per data'));
          }
          if (!entries.size) return undefined;
          const result = Object.fromEntries(entries);
          validateTransferOverrides(result, mode, updated.schedule);
          return result;
        });
        if (JSON.stringify(overrides) !== JSON.stringify(current.amountOverrides)) updated.amountOverrides = overrides;
      }
    }
  } catch (error) {
    if (field.closest('#quick-balance-snapshot')) get('quick-balance-snapshot').open = true;
    if (field.closest('#quick-position')) get('quick-position').open = true;
    field.setAttribute('aria-invalid', 'true');
    const help = field.getAttribute('aria-describedby');
    field.setAttribute('aria-describedby', help ? help + ' quick-error' : 'quick-error');
    get('quick-error').textContent = error.message;
    field.focus();
    return false;
  }
  if (updated.observedMovements !== current.observedMovements || updated.balanceSnapshot !== current.balanceSnapshot || updated.schedule !== current.schedule || Object.keys(updated).some((key) => updated[key] !== current[key])) {
    const next = { ...session.board, transfers, [collection]: session.board[collection].map((item) => item.id === id ? updated : item) };
    if (!commit(next, quickTarget, kind === 'node' ? 'Elemento aggiornato.' : 'Collegamento aggiornato.')) {
      get('quick-error').textContent = get('board-status').textContent;
      return false;
    }
  }
  closeQuickEditor(restoreFocus);
  return true;
}

function deleteSelection(target = session.selected) {
  if (!target) return false;
  if (target.kind === 'node') {
    const node = session.board.nodes.find(({ id }) => id === target.id);
    if (!confirm('Eliminare «' + node.name + '» e i suoi collegamenti?')) return false;
    return commit({
      nodes: session.board.nodes.filter(({ id }) => id !== node.id),
      transfers: session.board.transfers.filter(({ from, to }) => from !== node.id && to !== node.id),
    }, null, 'Elemento eliminato.');
  }
  if (!confirm('Eliminare il collegamento?')) return false;
  return commit({ ...session.board, transfers: session.board.transfers.filter(({ id }) => id !== target.id) }, null, 'Collegamento eliminato.');
}

function canConnect(from, to, exceptId) {
  return from !== to && !session.board.transfers.some((transfer) =>
    transfer.id !== exceptId && transfer.from === from && transfer.to === to);
}

function previewConnection(x, y) {
  const target = document.elementFromPoint(x, y)?.closest('.board-node');
  const accepted = target && canConnect(connection.from, target.dataset.id) ? target : null;
  for (const card of nodesLayer.children) card.classList.toggle('is-connect-target', card === accepted);
  drawEdges(simulateBoard(session.board, 1, projectionStart)[0], screenToWorld(x, y));
}

function finishConnection(clientX, clientY) {
  if (!connection) return;
  const origin = session.board.nodes.find(({ id }) => id === connection.from);
  const hit = document.elementFromPoint(clientX, clientY);
  const targetElement = hit?.closest('.board-node');
  const target = targetElement && session.board.nodes.find(({ id }) => id === targetElement.dataset.id);
  connection = null;
  setConnectMode(false);
  for (const card of nodesLayer.children) card.classList.remove('is-connect-target');
  if (!target || !canConnect(origin.id, target.id)) {
    drawEdges(simulateBoard(session.board, 1, projectionStart)[0]);
    if (!target && hit?.closest('#board-viewport') && !hit.closest('.edge-group')) {
      nodesLayer.querySelector('[data-id="' + CSS.escape(origin.id) + '"]').focus({ preventScroll: true });
      openNewNode(clientX, clientY, origin, boardElement('node', origin.id));
      return;
    }
    writeStatus('Collegamento annullato.');
    return;
  }
  const transfer = makeTransfer(origin, target);
  const motion = { transfers: [transfer.id] };
  boardMotion.mark(motion);
  if (commit({ ...session.board, transfers: [...session.board.transfers, transfer] }, { kind: 'transfer', id: transfer.id }, 'Collegamento creato.')) {
    openQuickEditor('transfer', transfer.id, clientX, clientY);
  } else {
    boardMotion.clear(motion);
  }
}

function selectionRect(event) {
  const rect = viewport.getBoundingClientRect();
  const x = Math.min(rect.right, Math.max(rect.left, event.clientX));
  const y = Math.min(rect.bottom, Math.max(rect.top, event.clientY));
  return {
    left: Math.min(drag.startX, x), right: Math.max(drag.startX, x),
    top: Math.min(drag.startY, y), bottom: Math.max(drag.startY, y),
  };
}

viewport.addEventListener('pointerdown', (event) => {
  if (drag || connection) return;
  if (event.target.closest('.board-node') || event.target.closest('.edge-group')) return;
  if (event.button !== 0 && event.button !== 1) return;
  viewport.setPointerCapture(event.pointerId);
  if (event.button === 0 && event.shiftKey && !viewport.classList.contains('connect-mode')) {
    drag = { kind: 'selection', startX: event.clientX, startY: event.clientY, pointerId: event.pointerId };
    return;
  }
  drag = { kind: 'canvas', startX: event.clientX, startY: event.clientY, x: camera.x, y: camera.y };
  viewport.classList.add('is-panning');
  session.selected = null;
  render();
});

const gridPointerMedia = matchMedia('(hover: hover) and (pointer: fine)');
const gridPointerMotion = matchMedia('(prefers-reduced-motion: reduce)');
let gridPointerFrame = 0;
let gridPointerSample = null;

function clearGridPointer() {
  gridPointerSample = null;
  if (gridPointerFrame) cancelAnimationFrame(gridPointerFrame);
  gridPointerFrame = 0;
  viewport.classList.remove('has-grid-pointer');
}

function paintGridPointer() {
  gridPointerFrame = 0;
  const sample = gridPointerSample;
  if (!sample || !gridPointerMedia.matches) {
    viewport.classList.remove('has-grid-pointer');
    return;
  }
  const rect = viewport.getBoundingClientRect();
  const x = sample.clientX - rect.left;
  const y = sample.clientY - rect.top;
  const inside = x >= 0 && y >= 0 && x < rect.width && y < rect.height;
  if (inside && !gridPointerMotion.matches) {
    viewport.style.setProperty('--mx', x + 'px');
    viewport.style.setProperty('--my', y + 'px');
  }
  viewport.classList.toggle('has-grid-pointer', inside);
}

function queueGridPointer(event) {
  if (!gridPointerMedia.matches || event.pointerType === 'touch') return;
  gridPointerSample = { clientX: event.clientX, clientY: event.clientY };
  if (!gridPointerFrame) gridPointerFrame = requestAnimationFrame(paintGridPointer);
}

gridPointerMedia.addEventListener('change', () => {
  if (!gridPointerMedia.matches) clearGridPointer();
});
gridPointerMotion.addEventListener('change', () => {
  if (!gridPointerSample || !gridPointerMedia.matches || gridPointerFrame) return;
  gridPointerFrame = requestAnimationFrame(paintGridPointer);
});

viewport.addEventListener('pointerenter', queueGridPointer);
viewport.addEventListener('pointerleave', (event) => {
  if (viewport.hasPointerCapture(event.pointerId)) return;
  clearGridPointer();
});
viewport.addEventListener('lostpointercapture', (event) => {
  if (!gridPointerMedia.matches || event.pointerType === 'touch') {
    clearGridPointer();
    return;
  }
  queueGridPointer(event);
});
viewport.addEventListener('pointermove', (event) => {
  queueGridPointer(event);
  if (drag?.kind === 'selection' && drag.pointerId === event.pointerId) {
    const bounds = selectionRect(event);
    const rect = viewport.getBoundingClientRect();
    canvasView.setMarquee({
      left: bounds.left - rect.left,
      top: bounds.top - rect.top,
      width: bounds.right - bounds.left,
      height: bounds.bottom - bounds.top,
    });
    return;
  }
  if (connection) {
    previewConnection(event.clientX, event.clientY);
    return;
  }
  if (drag?.kind !== 'canvas') return;
  camera.x = drag.x + event.clientX - drag.startX;
  camera.y = drag.y + event.clientY - drag.startY;
  applyCamera();
});

viewport.addEventListener('pointerup', (event) => {
  if (drag?.kind === 'selection' && drag.pointerId === event.pointerId) {
    const bounds = selectionRect(event);
    drag = null;
    canvasView.setMarquee(null);
    const within = bounds.right - bounds.left >= 3 && bounds.bottom - bounds.top >= 3
      ? [...nodesLayer.children].filter((card) => {
        const rect = card.getBoundingClientRect();
        return rect.right > bounds.left && rect.left < bounds.right && rect.bottom > bounds.top && rect.top < bounds.bottom;
      })
      : [];
    updateSelection(nodeSelection(within.map((card) => card.dataset.id)));
    writeStatus(within.length ? 'Nodi selezionati: ' + within.length + '.' : 'Selezione rimossa.');
    return;
  }
  if (connection) {
    finishConnection(event.clientX, event.clientY);
    return;
  }
  if (drag?.kind === 'canvas') {
    drag = null;
    viewport.classList.remove('is-panning');
    saveCamera();
  }
});

viewport.addEventListener('pointercancel', () => {
  connection = null;
  drag = null;
  canvasView.setMarquee(null);
  viewport.classList.remove('is-panning');
  render();
});

viewport.addEventListener('focusin', (event) => {
  if (!event.target.matches(':focus-visible')) return;
  const item = event.target.closest('.board-node, .edge-group');
  if (!item) return;
  const rect = item.getBoundingClientRect();
  const frame = visibleBoardFrame(rect.width, rect.height);
  const offset = (start, end, minimum, maximum) => {
    if (end - start > maximum - minimum) return (minimum + maximum - start - end) / 2;
    if (start < minimum) return minimum - start;
    if (end > maximum) return maximum - end;
    return 0;
  };
  const dx = offset(rect.left, rect.right, frame.left, frame.right);
  const dy = offset(rect.top, rect.bottom, frame.top, frame.bottom);
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  camera.x += dx;
  camera.y += dy;
  applyCamera();
});

viewport.addEventListener('keydown', (event) => {
  if (event.target !== viewport) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!event.repeat) openNewNode();
    return;
  }
  const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!direction) return;
  event.preventDefault();
  camera.x -= direction[0] * 40;
  camera.y -= direction[1] * 40;
  applyCamera();
});

viewport.addEventListener('wheel', (event) => {
  event.preventDefault();
  setZoom(camera.zoom * Math.exp(-event.deltaY * .0012), event.clientX, event.clientY);
}, { passive: false });

viewport.addEventListener('dblclick', (event) => {
  if (event.target.closest('.board-node') || event.target.closest('.edge-group')) return;
  openNewNode(event.clientX, event.clientY);
});

toggleNodes.addEventListener('click', () => {
  desktopNodesOpen = true;
  updatePanels();
  if (!nodesPanel.hidden) closeNodes.focus();
});
closeNodes.addEventListener('click', () => {
  desktopNodesOpen = false;
  updatePanels();
});
updatePanels();

get('zoom-in').addEventListener('click', () => setZoom(camera.zoom + .15));
get('zoom-out').addEventListener('click', () => setZoom(camera.zoom - .15));
fitButton.addEventListener('click', fitSelection);
fullscreenButton.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', updateFullscreenControl);
updateFullscreenControl();
new ResizeObserver(() => {
  const focused = document.activeElement;
  if (mapControls.contains(focused)) focused.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}).observe(mapControls);
const backupConfirm = get('backup-confirm');
let backupFileName = '';
function resetBackupConfirm() {
  backupConfirm.hidden = true;
  restoreBackupButton.hidden = false;
}
get('open-backup').addEventListener('click', (event) => {
  if (popovers.isOpen(backupDialog)) {
    popovers.close();
    return;
  }
  pendingBackup = undefined;
  backupFile.value = '';
  backupStatus.textContent = '';
  restoreBackupButton.disabled = true;
  resetBackupConfirm();
  popovers.open(backupDialog, {
    trigger: event.currentTarget,
    anchor: event.currentTarget,
    placement: 'right-start',
    focus: get('export-backup'),
    // After a file is chosen the restore is destructive: no light dismiss.
    isLocked: () => Boolean(pendingBackup) || restoringBackup,
    canClose: () => !restoringBackup,
    onClose: () => { backupRead += 1; pendingBackup = undefined; resetBackupConfirm(); },
  });
});
get('close-backup').addEventListener('click', () => popovers.close());

function downloadBackup() {
  const json = JSON.stringify(session.createBackup(), null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cashflow-studio-backup.json';
  backupDialog.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
get('export-backup').addEventListener('click', downloadBackup);
get('export-backup-before').addEventListener('click', () => {
  downloadBackup();
  backupStatus.textContent = 'Backup della board corrente scaricato.';
});

backupFile.addEventListener('change', async () => {
  const read = ++backupRead;
  const file = backupFile.files[0];
  pendingBackup = undefined;
  restoreBackupButton.disabled = true;
  resetBackupConfirm();
  backupStatus.textContent = file ? 'Verifica del file…' : '';
  if (!file) return;
  backupFileName = file.name;

  try {
    const restored = session.readBackup(JSON.parse(await file.text()));
    if (read !== backupRead) return;
    pendingBackup = restored;
    restoreBackupButton.disabled = false;
    backupStatus.textContent = 'Backup valido.';
  } catch {
    if (read !== backupRead) return;
    backupStatus.textContent = 'File non valido o versione non supportata.';
  }
});

restoreBackupButton.addEventListener('click', () => {
  if (!pendingBackup || restoringBackup) return;
  get('backup-confirm-text').textContent = describeRestore(backupFileName, pendingBackup.nodes.length);
  restoreBackupButton.hidden = true;
  backupConfirm.hidden = false;
  backupStatus.textContent = '';
  popovers.position();
  get('export-backup-before').focus();
});
get('cancel-restore').addEventListener('click', () => {
  resetBackupConfirm();
  restoreBackupButton.focus();
});
get('confirm-restore').addEventListener('click', async () => {
  if (!pendingBackup || restoringBackup) return;
  restoringBackup = true;
  const controls = [...backupDialog.querySelectorAll('button, input')];
  for (const control of controls) control.disabled = true;
  backupStatus.textContent = 'Ripristino…';
  const saved = await session.restoreBackup(pendingBackup);
  restoringBackup = false;
  for (const control of controls) control.disabled = false;
  if (!saved) {
    backupStatus.textContent = 'Ripristino non riuscito. La board corrente è ancora disponibile.';
    get('confirm-restore').focus();
    return;
  }

  history = [];
  future = [];
  session.selected = null;
  setConnectMode(false);
  if (quickEditor.matches(':popover-open')) quickEditor.hidePopover();
  quickTarget = null;
  pendingBackup = undefined;
  popovers.close({ force: true });
  render();
  fitView();
  writeStatus('Board ripristinata.');
});

get('add-node').addEventListener('click', (event) => openNewNode(null, null, connectFrom, event.currentTarget));
get('close-new-node').addEventListener('click', () => closeNewNode());
const newNodeForm = get('new-node-form');
newNodeForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const type = event.submitter?.value;
  if (!nodeDraft || !Object.hasOwn(types, type)) return;
  const node = makeNode(type, nodeDraft.position.x, nodeDraft.position.y);
  const origin = session.board.nodes.find(({ id }) => id === nodeDraft.origin);
  const transfer = origin ? makeTransfer(origin, node) : null;
  const transfers = transfer ? [...session.board.transfers, transfer] : session.board.transfers;
  const motion = { nodes: [node.id], transfers: transfer ? [transfer.id] : [] };
  boardMotion.mark(motion);
  if (commit({ nodes: [...session.board.nodes, node], transfers }, { kind: 'node', id: node.id },
    origin ? 'Elemento aggiunto e collegato.' : 'Elemento aggiunto.')) {
    closeNewNode(false);
    setConnectMode(false);
    openQuickEditor('node', node.id);
  } else {
    boardMotion.clear(motion);
  }
});

function setConnectMode(active) {
  connectFrom = null;
  viewport.classList.toggle('connect-mode', active);
  get('add-transfer').setAttribute('aria-pressed', String(active));
}

get('add-transfer').addEventListener('click', () => {
  const active = !viewport.classList.contains('connect-mode');
  setConnectMode(active);
  writeStatus(active ? 'Trascina un nodo sulla destinazione oppure seleziona i due nodi in sequenza.' : 'Modalità collegamento chiusa.');
});

function chooseConnectionNode(node) {
  if (!connectFrom) {
    connectFrom = node;
    writeStatus('Seleziona il nodo di destinazione oppure usa Aggiungi.');
    return;
  }
  if (!canConnect(connectFrom.id, node.id)) {
    writeStatus('Scegli una destinazione diversa e non ancora collegata.');
    return;
  }
  const transfer = makeTransfer(connectFrom, node);
  setConnectMode(false);
  const motion = { transfers: [transfer.id] };
  boardMotion.mark(motion);
  if (commit({ ...session.board, transfers: [...session.board.transfers, transfer] }, { kind: 'transfer', id: transfer.id }, 'Collegamento creato.')) {
    edgesLayer.querySelector('[data-id="' + CSS.escape(transfer.id) + '"]').focus({ preventScroll: true });
  } else {
    boardMotion.clear(motion);
  }
}

nodesLayer.addEventListener('click', (event) => {
  if (!viewport.classList.contains('connect-mode')) return;
  const element = event.target.closest('.board-node');
  if (element) chooseConnectionNode(session.board.nodes.find(({ id }) => id === element.dataset.id));
});

get('quick-type').addEventListener('change', updateEditorFields);
get('quick-share-enabled').addEventListener('change', updateEditorFields);
get('quick-share-total').addEventListener('input', updateShareQuote);
get('quick-share-people').addEventListener('input', updateShareQuote);
get('quick-schedule').addEventListener('change', updateScheduleFields);
get('quick-transfer-mode').addEventListener('change', updateEditorFields);
get('close-quick-editor').addEventListener('click', () => applyQuickEditor());
get('quick-delete').addEventListener('click', () => {
  if (deleteSelection(quickTarget)) closeQuickEditor();
});
get('quick-form').addEventListener('input', clearEditorError);
get('quick-observed-movements').addEventListener('change', renderObservedMovementCount);
get('quick-balance-snapshot').addEventListener('toggle', () => {
  if (quickTarget?.kind !== 'node') return;
  if (get('quick-balance-snapshot').open) renderBalanceReconciliation();
  const node = boardElement('node', quickTarget.id);
  if (node) placePopover(quickEditor, node.getBoundingClientRect());
});
for (const id of ['quick-observed-date', 'quick-observed-balance']) {
  get(id).addEventListener('change', () => {
    renderBalanceReconciliation();
    const node = quickTarget?.kind === 'node' && boardElement('node', quickTarget.id);
    if (node) placePopover(quickEditor, node.getBoundingClientRect());
  });
}

for (const popover of [newNodeDialog, quickEditor]) {
  popover.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (popover === newNodeDialog) closeNewNode();
    else closeQuickEditor();
  });
}
get('quick-form').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !event.target.matches('input') || event.isComposing) return;
  event.preventDefault();
  applyQuickEditor();
});
get('quick-form').addEventListener('submit', (event) => {
  event.preventDefault();
  applyQuickEditor();
});
get('quick-position').addEventListener('toggle', () => {
  if (quickTarget?.kind !== 'node') return;
  const node = boardElement('node', quickTarget.id);
  if (node) placePopover(quickEditor, node.getBoundingClientRect());
});

function dismissOutside(event) {
  if (nodeDraft && !newNodeDialog.contains(event.target)) closeNewNode(false);
  if (!quickTarget || quickEditor.contains(event.target)) return;
  const saved = applyQuickEditor(false);
  if (saved && event.target.isConnected) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

document.addEventListener('pointerdown', dismissOutside, true);
document.addEventListener('click', dismissOutside, true);

const scenarioTabs = get('scenario-tabs');
const scenarioStrip = scenarioTabs.parentElement;
const scenarioOptions = get('scenario-options');
const scenarioActions = get('scenario-actions');
const scenarioEditor = get('scenario-editor');
const scenarioRenameForm = get('scenario-inline-form');
const scenarioRenameName = get('scenario-inline-name');
let renamingScenario = null;
let pendingActivation;

function positionScenarioActions() {
  if (!scenarioActions.matches(':popover-open')) return;
  const anchor = scenarioOptions.getBoundingClientRect();
  const strip = scenarioStrip.getBoundingClientRect();
  if (anchor.right <= strip.left || anchor.left >= strip.right) {
    scenarioActions.hidePopover();
    return;
  }
  placePopover(scenarioActions, anchor);
}

function positionScenarioControls() {
  const tab = scenarioTabs.querySelector('[aria-selected="true"]');
  const parent = scenarioOptions.offsetParent ?? scenarioOptions.parentElement;
  const tabBox = tab.getBoundingClientRect();
  const parentBox = parent.getBoundingClientRect();
  const inset = 4;
  scenarioOptions.style.left = Math.floor(tabBox.right - parentBox.left - scenarioOptions.offsetWidth - inset) + 'px';
  scenarioOptions.style.top = Math.round(tabBox.top - parentBox.top + (tabBox.height - scenarioOptions.offsetHeight) / 2) + 'px';
  scenarioRenameForm.style.left = (tabBox.left - parentBox.left) + 'px';
  scenarioRenameForm.style.width = tabBox.width + 'px';
  positionScenarioActions();
  syncScenarioOverflow();
}

function syncScenarioOverflow() {
  const maxScroll = scenarioStrip.scrollWidth - scenarioStrip.clientWidth;
  scenarioStrip.classList.toggle('is-overflow-start', scenarioStrip.scrollLeft > 1);
  scenarioStrip.classList.toggle('is-overflow-end', maxScroll - scenarioStrip.scrollLeft > 1);
}

function displayCurrencyKey() {
  return 'cashflow-studio.display-currency.' + session.archive.activeId;
}

function setDisplayCurrency(code, rate) {
  displayCurrency = code;
  displayRate = rate;
  displayFormatter = new Intl.NumberFormat('it-IT', { style: 'currency', currency: code });
  const button = get('open-currency');
  if (button) {
    button.querySelector('[data-currency-code]')?.replaceChildren(({ EUR: '€', USD: '$', GBP: '£' })[code] ?? code);
    button.setAttribute('aria-label', 'Valuta di visualizzazione: ' + code);
  }
}

function loadDisplayCurrency() {
  try {
    const saved = JSON.parse(localStorage.getItem(displayCurrencyKey()) ?? 'null');
    if (saved && currencyCodes.has(saved.code) && Number.isFinite(saved.rate) && saved.rate > 0 && saved.rate <= 100000) {
      setDisplayCurrency(saved.code, saved.code === 'EUR' ? 1 : saved.rate);
      return;
    }
  } catch {
    // Una preferenza non disponibile non cambia l’unità contabile.
  }
  setDisplayCurrency('EUR', 1);
}

const currencyDialog = get('currency-view');
const currencySelect = get('display-currency');
const rateInput = get('currency-rate');
function showRateField() {
  const code = currencySelect.value;
  get('currency-rate-field').hidden = code === 'EUR';
  get('currency-rate-label').textContent = '1 EUR = … ' + code;
  get('currency-error').textContent = '';
}
let currencyInitial = { code: 'EUR', rate: '' };
get('open-currency')?.addEventListener('click', (event) => {
  if (popovers.isOpen(currencyDialog)) {
    popovers.close();
    return;
  }
  currencySelect.value = displayCurrency;
  rateInput.value = displayCurrency === 'EUR' ? '' : decimalInput(displayRate);
  showRateField();
  currencyInitial = { code: currencySelect.value, rate: rateInput.value };
  popovers.open(currencyDialog, {
    trigger: event.currentTarget,
    anchor: event.currentTarget,
    placement: 'right-start',
    focus: currencySelect,
    isDirty: () => isCurrencyDirty(currencyInitial, { code: currencySelect.value, rate: rateInput.value }),
  });
});
currencySelect.addEventListener('change', () => {
  rateInput.value = currencySelect.value === displayCurrency && displayCurrency !== 'EUR' ? decimalInput(displayRate) : '';
  showRateField();
  popovers.position();
});
get('close-currency').addEventListener('click', () => popovers.close());
get('currency-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const code = currencySelect.value;
  try {
    if (!currencyCodes.has(code)) throw new RangeError('Scegli una valuta supportata.');
    if (session.getPrivacy() && code !== 'EUR') throw new Error('Mostra gli importi per inserire e verificare il tasso.');
    const rate = code === 'EUR' ? 1 : parseDecimal(rateInput.value, 'Tasso', .000001, 100000, 6);
    try {
      localStorage.setItem(displayCurrencyKey(), JSON.stringify({ code, rate }));
    } catch {
      // La scelta vale per la sessione corrente.
    }
    setDisplayCurrency(code, rate);
    render();
    popovers.close({ force: true });
  } catch (error) {
    get('currency-error').textContent = error.message;
  }
});

function renderScenarioTabs(focus = false) {
  const { scenarios, activeId } = session.archive;
  renderBoardShell('dark');
  const active = get('scenario-tab-' + activeId);
  scenarioOptions.hidden = false;
  const optionsLabel = 'Azioni per ' + active.textContent;
  scenarioOptions.setAttribute('aria-label', optionsLabel);
  scenarioOptions.title = optionsLabel;
  get('scenario-panel').setAttribute('aria-labelledby', active.id);
  get('scenario-delete').disabled = scenarios.length <= 1;
  positionScenarioControls();
  if (focus) active.focus({ preventScroll: true });
  active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  syncScenarioOverflow();
}

function endScenarioRename(restoreFocus = false) {
  if (!renamingScenario) return;
  const { tab, trigger } = renamingScenario;
  renamingScenario = null;
  scenarioRenameForm.hidden = true;
  scenarioOptions.hidden = false;
  tab.classList.remove('is-renaming');
  tab.tabIndex = 0;
  positionScenarioControls();
  if (restoreFocus) trigger.focus({ preventScroll: true });
}

function startScenarioRename(tab, trigger = tab) {
  if (session.scenarioChanging || renamingScenario) return;
  scenarioActions.hidePopover();
  renamingScenario = { tab, trigger };
  tab.classList.add('is-renaming');
  tab.tabIndex = -1;
  scenarioOptions.hidden = true;
  scenarioRenameName.setCustomValidity('');
  scenarioRenameName.value = tab.textContent;
  scenarioRenameForm.hidden = false;
  positionScenarioControls();
  tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  scenarioRenameName.focus({ preventScroll: true });
  scenarioRenameName.select();
}

async function changeScenario(operation, replaceBoard = true) {
  if (session.scenarioChanging) return false;
  session.scenarioChanging = true;
  scenarioTabs.setAttribute('aria-busy', 'true');
  try {
    await session.runScenario(operation, replaceBoard);
    endScenarioRename();
    if (replaceBoard) {
      canvasProjection = null;
      canvasSim.hidden = true;
      canvasSimButton.hidden = false;
      canvasSimButton.setAttribute('aria-expanded', 'false');
      loadDisplayCurrency();
      history = [];
      future = [];
      session.selected = null;
      drag = null;
      connection = null;
      setConnectMode(false);
      viewport.classList.remove('is-panning');
      canvasView.setMarquee(null);
      render();
      fitView();
    }
    if (popovers.isOpen(scenarioEditor)) popovers.close({ restoreFocus: false, force: true });
    renderScenarioTabs(true);
    return true;
  } catch (error) {
    if (popovers.isOpen(scenarioEditor)) get('scenario-error').textContent = error.message;
    else writeStatus(error.message);
    return false;
  } finally {
    session.scenarioChanging = false;
    scenarioTabs.setAttribute('aria-busy', 'false');
  }
}

function activateScenario(id) {
  if (id === session.archive.activeId) return Promise.resolve(true);
  if (pendingActivation?.id === id) return pendingActivation.result;
  if (session.scenarioChanging) return Promise.resolve(false);
  endScenarioRename();
  scenarioActions.hidePopover();
  const result = changeScenario((storage) => storage.activateScenario(id));
  pendingActivation = { id, result };
  void result.then(() => { pendingActivation = null; });
  return result;
}

scenarioTabs.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-scenario-id]');
  if (tab) void activateScenario(tab.dataset.scenarioId);
});
scenarioTabs.addEventListener('dblclick', async (event) => {
  const tab = event.target.closest('[data-scenario-id]');
  if (tab && await activateScenario(tab.dataset.scenarioId)) startScenarioRename(tab);
});

scenarioTabs.addEventListener('keydown', (event) => {
  const tab = event.target.closest('[data-scenario-id]');
  const tabs = [...scenarioTabs.children];
  if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const index = tabs.indexOf(tab);
  const targetIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
    : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
  void activateScenario(tabs[targetIndex].dataset.scenarioId);
});

scenarioOptions.addEventListener('click', (event) => {
  event.preventDefault();
  if (scenarioActions.matches(':popover-open')) {
    scenarioActions.hidePopover();
    return;
  }
  scenarioActions.showPopover({ source: scenarioOptions });
  positionScenarioActions();
});
scenarioStrip.addEventListener('scroll', () => {
  positionScenarioActions();
  syncScenarioOverflow();
});
window.addEventListener('resize', positionScenarioControls);

let scenarioInitialName = '';
function openScenarioEditor(action, trigger) {
  const { activeId, scenarios } = session.archive;
  const active = scenarios.find(({ id }) => id === activeId);
  scenarioAction = action;
  endScenarioRename();
  scenarioActions.hidePopover();
  get('scenario-editor-title').textContent = action === 'copy' ? 'Duplica scenario' : 'Nuovo scenario';
  get('scenario-error').textContent = '';
  get('scenario-links-field').hidden = action !== 'copy';
  get('scenario-demo-create').hidden = action !== 'create';
  get('scenario-keep-links').checked = true;
  const name = get('scenario-name');
  name.value = action === 'copy' ? (active.name + ' (copia)').slice(0, 60) : '';
  scenarioInitialName = name.value;
  const createButton = get('scenario-create');
  popovers.open(scenarioEditor, {
    trigger,
    focusReturn: action === 'copy' ? scenarioOptions : createButton,
    anchor: action === 'copy' ? () => scenarioTabs.querySelector('[aria-selected="true"]') ?? scenarioOptions : createButton,
    placement: 'bottom-start',
    focus: name,
    isDirty: () => name.value !== scenarioInitialName,
    isLocked: () => session.scenarioChanging,
    canClose: () => !session.scenarioChanging,
  });
  name.select();
}

function duplicateBoard() {
  const keyMap = new Map(session.board.nodes.map((node) => [node.id, id()]));
  return {
    ...session.board,
    nodes: session.board.nodes.map((node) => ({ ...node, id: keyMap.get(node.id) })),
    transfers: session.board.transfers.map((transfer) => ({
      ...transfer, id: id(), from: keyMap.get(transfer.from), to: keyMap.get(transfer.to),
    })),
  };
}

get('scenario-create').addEventListener('click', (event) => {
  if (popovers.isOpen(scenarioEditor)) popovers.close();
  else openScenarioEditor('create', event.currentTarget);
});
get('scenario-rename').addEventListener('click', () => startScenarioRename(scenarioTabs.querySelector('[aria-selected="true"]'), scenarioOptions));
get('scenario-copy').addEventListener('click', (event) => openScenarioEditor('copy', event.currentTarget));
get('scenario-cancel').addEventListener('click', () => popovers.close());
get('scenario-name').addEventListener('input', () => { get('scenario-error').textContent = ''; });
get('scenario-inline-cancel').addEventListener('click', () => endScenarioRename(true));
scenarioRenameName.addEventListener('input', () => scenarioRenameName.setCustomValidity(''));
scenarioRenameForm.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || session.scenarioChanging) return;
  event.preventDefault();
  event.stopPropagation();
  endScenarioRename(true);
});
scenarioRenameForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = scenarioRenameName.value.trim();
  if (!name) {
    scenarioRenameName.setCustomValidity('Inserisci il nome dello scenario.');
    scenarioRenameName.reportValidity();
    return;
  }
  const id = renamingScenario.tab.dataset.scenarioId;
  const renamed = await changeScenario((storage) => storage.renameScenario(id, name), false);
  if (!renamed) scenarioRenameName.focus({ preventScroll: true });
});
get('scenario-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = get('scenario-name').value.trim();
  const nameError = validateScenarioName(name);
  if (nameError) {
    get('scenario-error').textContent = nameError;
    get('scenario-name').focus();
    return;
  }
  const save = get('scenario-save');
  save.disabled = true;
  if (scenarioAction === 'copy') {
    const { activeId, scenarios } = session.archive;
    const source = scenarios.find(({ id }) => id === activeId);
    const snapshot = duplicateBoard();
    const initial = get('scenario-keep-links').checked ? snapshot : { ...snapshot, transfers: [] };
    await changeScenario((storage) => storage.createScenario(name, initial, { name: source.name, board: snapshot }));
  } else {
    await changeScenario((storage) => storage.createScenario(name));
  }
  save.disabled = false;
});

get('scenario-delete').addEventListener('click', () => {
  scenarioActions.hidePopover();
  scenarioOptions.focus({ preventScroll: true });
  const { activeId, scenarios } = session.archive;
  const active = scenarios.find(({ id }) => id === activeId);
  if (confirm('Eliminare lo scenario «' + active.name + '»?')) {
    void changeScenario((storage) => storage.deleteScenario(activeId));
  }
});

get('scenario-demo-create').addEventListener('click', () => {
  void changeScenario((storage) => storage.createScenario('Demo', makeDemoBoard()));
});

function makeDemoBoard() {
  const salary = applySignedFlow(makeNode('source', 160, 520), 240_000);
  salary.name = 'Stipendio';
  const bank = makeNode('bank', 520, 480);
  Object.assign(bank, { name: 'Conto principale', openingCents: 120_000 });
  const bills = applySignedFlow(makeNode('expense', 950, 260), -135_000);
  bills.name = 'Spese mensili';
  const deposit = makeNode('deposit', 950, 560);
  Object.assign(deposit, { name: 'Conto deposito', openingCents: 500_000, annualRate: 2 });
  const investment = makeNode('investment', 950, 820);
  Object.assign(investment, { name: 'Investimenti', openingCents: 800_000, annualRate: 4 });
  const savings = makeNode('savings', 160, 800);
  Object.assign(savings, { name: 'Fondo risparmio', openingCents: 300_000 });
  const cash = makeNode('cash', 160, 200);
  Object.assign(cash, { name: 'Contanti', openingCents: 40_000 });
  const transfers = [
    { ...makeTransfer(salary, bank), mode: 'percent', amountCents: 0, percent: 100 },
    { ...makeTransfer(bank, bills), amountCents: 135_000 },
    { ...makeTransfer(bank, deposit), amountCents: 60_000 },
    { ...makeTransfer(bank, investment), amountCents: 30_000 },
    { ...makeTransfer(bank, savings), amountCents: 20_000 },
  ];
  return { nodes: [salary, bank, bills, deposit, investment, savings, cash], transfers };
}

const canvasSim = get('canvas-simulation');
const canvasSimButton = get('open-simulation');
const targetList = get('canvas-sim-targets');
const extraTargets = get('canvas-sim-extra');
const simOptions = get('canvas-sim-options');
const monthFormat = new Intl.DateTimeFormat('it-IT', { month: 'short', year: 'numeric', timeZone: 'UTC' });

function monthCaption(month, fallback) {
  if (!month) return fallback;
  const date = new Date(month + '-01T00:00:00Z');
  if (!Number.isFinite(date.valueOf())) return fallback;
  const label = monthFormat.format(date);
  return label[0].toUpperCase() + label.slice(1);
}

function addMonthPicker(input, limits = null) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = input.id + '-picker';
  button.className = 'simulation-month-trigger';
  button.setAttribute('aria-haspopup', 'dialog');
  const label = input.getAttribute('aria-label');
  const refresh = () => {
    button.textContent = monthCaption(input.value, label);
    button.setAttribute('aria-label', input.value ? label + ': ' + button.textContent : label);
  };
  for (const fieldLabel of input.labels) fieldLabel.htmlFor = button.id;
  input.hidden = true;
  input.after(button);
  input.addEventListener('change', refresh);
  button.addEventListener('click', () => {
    if (limits) limits(input);
    openMonthPicker(input, canvasSimStart || currentMonth(), button);
  });
  refresh();
  return { button, refresh };
}

const canvasStartPicker = addMonthPicker(get('canvas-sim-start'));
const projectionStartPicker = addMonthPicker(get('projection-start'));

function calculateCanvasProjection() {
  const target = canvasTargets[canvasTargetIndex];
  canvasProjection = null;
  const status = get('canvas-sim-status');
  status.textContent = '';
  status.classList.add('visually-hidden');
  get('add-simulation-period').disabled = true;
  simOptions.hidden = !canvasTargets[0] && canvasTargets.length === 1;
  if (canvasSim.hidden) return;
  if (target && canvasSimStart) {
    try {
      const months = monthIndex(target) - monthIndex(canvasSimStart) + 1;
      if (months < 1 || months > 120) throw new RangeError('Scegli un mese tra quello iniziale e i 119 successivi.');
      canvasProjection = simulateBoard(session.board, months, canvasSimStart).at(-1);
      status.textContent = 'Sulla board: proiezione al ' + target + '.';
      get('add-simulation-period').disabled = false;
    } catch (error) {
      status.textContent = error.message;
      status.classList.remove('visually-hidden');
    }
  } else {
    status.textContent = 'Scegli il mese di arrivo.';
  }
}

function renderCanvasTargets(focusIndex = null) {
  const rows = canvasTargets.map((date, index) => {
    const row = document.createElement('div');
    row.className = 'canvas-sim-target';
    const label = document.createElement('div');
    label.className = 'simulation-month';
    const input = document.createElement('input');
    input.type = 'month';
    input.id = 'canvas-target-' + index;
    input.value = date;
    input.setAttribute('aria-label', index === 0 ? 'Mese di arrivo' : 'Mese di arrivo ' + (index + 1));
    input.addEventListener('change', () => {
      canvasTargets[index] = input.value;
      canvasTargetIndex = index;
      for (const button of extraTargets.querySelectorAll('[data-show-target]')) {
        const targetIndex = Number(button.dataset.showTarget);
        button.setAttribute('aria-pressed', String(targetIndex === index));
        button.disabled = !canvasTargets[targetIndex];
      }
      render();
    });
    label.append(input);
    const { button } = addMonthPicker(input, (field) => {
      field.min = canvasSimStart;
      field.max = formatMonth(Math.min(monthIndex(canvasSimStart) + 119, monthIndex('9999-12')));
    });
    const show = document.createElement('button');
    show.type = 'button';
    show.dataset.showTarget = index;
    show.textContent = 'Mostra';
    show.disabled = !date;
    show.setAttribute('aria-label', 'Mostra proiezione ' + (index + 1) + ' sulla board');
    show.setAttribute('aria-pressed', String(index === canvasTargetIndex));
    show.addEventListener('click', () => {
      canvasTargetIndex = index;
      for (const item of extraTargets.querySelectorAll('[data-show-target]')) item.setAttribute('aria-pressed', String(item === show));
      render();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'icon-button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Rimuovi periodo ' + (index + 1));
    remove.disabled = canvasTargets.length === 1;
    remove.addEventListener('click', () => {
      canvasTargets.splice(index, 1);
      if (index < canvasTargetIndex) canvasTargetIndex -= 1;
      else if (canvasTargetIndex >= canvasTargets.length) canvasTargetIndex = canvasTargets.length - 1;
      renderCanvasTargets(canvasTargetIndex);
      render();
    });
    if (index === 0) {
      if (canvasTargets.length > 1) show.textContent = 'Mostra primo periodo';
      return { label, button, controls: canvasTargets.length > 1 ? show : null };
    }
    row.append(label, show, remove);
    return { label, button, controls: row };
  });
  targetList.replaceChildren(rows[0].label);
  extraTargets.replaceChildren(...rows.flatMap(({ controls }) => controls ? [controls] : []));
  if (focusIndex !== null) rows[focusIndex].button.focus();
}

function closeCanvasSimulation(restoreFocus = true) {
  canvasSim.hidden = true;
  canvasSimButton.hidden = false;
  canvasSimButton.setAttribute('aria-expanded', 'false');
  canvasProjection = null;
  if (restoreFocus) canvasSimButton.focus({ preventScroll: true });
  render();
}

canvasSimButton.addEventListener('click', () => {
  if (!canvasSim.hidden) {
    closeCanvasSimulation();
    return;
  }
  canvasSim.hidden = false;
  canvasSimButton.hidden = true;
  simOptions.open = false;
  canvasSimButton.setAttribute('aria-expanded', 'true');
  canvasSimStart = currentMonth();
  get('canvas-sim-start').value = canvasSimStart;
  canvasStartPicker.refresh();
  canvasTargets = [''];
  canvasTargetIndex = 0;
  renderCanvasTargets(0);
  render();
});
get('close-canvas-simulation').addEventListener('click', () => closeCanvasSimulation());
canvasSim.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  closeCanvasSimulation();
});
get('canvas-sim-start').addEventListener('change', (event) => {
  canvasSimStart = event.currentTarget.value;
  canvasStartPicker.refresh();
  render();
});
get('add-simulation-period').addEventListener('click', () => {
  canvasTargets.push('');
  renderCanvasTargets(canvasTargets.length - 1);
});
// Simulation: bottom-docked, non-blocking panel (replaces the old modal).
let panel = initialPanel(window.innerHeight);
const panelHandle = get('sim-panel-handle');
const panelToggle = get('sim-panel-toggle');
const panelSizeButtons = new Map([
  [get('sim-panel-smaller'), 'ArrowDown'],
  [get('sim-panel-larger'), 'ArrowUp'],
]);
const panelTriggers = [get('simulation-details'), get('open-table')];
function applyPanel() {
  panel.height = clampPanelHeight(panel.height, window.innerHeight);
  document.documentElement.style.setProperty('--sim-panel-height', panel.height + 'px');
  simulationView.update('layout', {
    open: panel.open,
    collapsed: panel.collapsed,
    percent: Math.round(panel.height / window.innerHeight * 100),
    canShrink: resizeByKey('ArrowDown', panel.height, window.innerHeight) !== panel.height,
    canGrow: resizeByKey('ArrowUp', panel.height, window.innerHeight) !== panel.height,
  });
  for (const trigger of panelTriggers) trigger.setAttribute('aria-expanded', String(panel.open));
  document.documentElement.style.setProperty('--sim-top', Math.round(header.getBoundingClientRect().bottom + 8) + 'px');
  const offset = !panel.open ? 0 : simulation.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--sim-offset', offset + 'px');
}
function dispatchPanel(action) {
  panel = panelReducer(panel, action);
  applyPanel();
}
function updatePanelSummary(periods) {
  const { months, finalBalance } = panelSummary(periods, session.board.nodes, (node) => accountTypes.has(node.type));
  simulationView.update('summary', { months, amount: money(finalBalance) });
}
function openPanel(month) {
  if (month !== undefined) {
    get('projection-month').value = String(month);
    drawProjection(simulateBoard(session.board, horizon, projectionStart), String(month));
  }
  dispatchPanel('open');
  projectionStartPicker.button.focus({ preventScroll: true });
}
get('simulation-details').addEventListener('click', () => {
  if (canvasProjection) {
    const months = monthIndex(canvasProjection.date) - monthIndex(canvasSimStart) + 1;
    horizon = Math.max(horizon, months);
    projectionStart = canvasSimStart;
    get('projection-start').value = projectionStart;
    projectionStartPicker.refresh();
    get('projection-length').value = horizon;
    render();
    openPanel(months);
  } else {
    openPanel();
  }
});
get('open-table').addEventListener('click', () => {
  get('projection-event-details').open = true;
  if (canvasProjection) get('simulation-details').click();
  else openPanel(1);
});
get('close-simulation').addEventListener('click', () => {
  const returnTo = panelTriggers.find((trigger) => trigger.offsetParent) ?? get('open-table');
  dispatchPanel('close');
  returnTo.focus({ preventScroll: true });
});
panelToggle.addEventListener('click', () => dispatchPanel('toggle'));
simulation.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || panel.collapsed) return;
  event.preventDefault();
  event.stopPropagation();
  dispatchPanel('escape');
  panelToggle.focus({ preventScroll: true });
});
panelHandle.addEventListener('keydown', (event) => {
  const height = resizeByKey(event.key, panel.height, window.innerHeight);
  if (height === null) return;
  event.preventDefault();
  panel.height = height;
  applyPanel();
});
for (const [button, key] of panelSizeButtons) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    panel.height = resizeByKey(key, panel.height, window.innerHeight);
    applyPanel();
    get('sim-panel-size-status').textContent = 'Altezza pannello: ' + panelHandle.getAttribute('aria-valuetext') + '.';
  });
}
panelHandle.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  panelHandle.setPointerCapture(event.pointerId);
  const move = (moveEvent) => {
    panel.height = clampPanelHeight(window.innerHeight - moveEvent.clientY, window.innerHeight);
    applyPanel();
  };
  const end = () => {
    panelHandle.removeEventListener('pointermove', move);
    panelHandle.removeEventListener('pointerup', end);
    panelHandle.removeEventListener('pointercancel', end);
  };
  panelHandle.addEventListener('pointermove', move);
  panelHandle.addEventListener('pointerup', end);
  panelHandle.addEventListener('pointercancel', end);
});
window.addEventListener('resize', applyPanel);
new ResizeObserver(applyPanel).observe(simulation);
get('simulation-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new FormData(event.currentTarget);
  const months = Number(fields.get('months'));
  const start = String(fields.get('startMonth'));
  try {
    simulateBoard(session.board, months, start);
    horizon = months;
    projectionStart = start;
    render();
  } catch (error) {
    get('simulation-status').textContent = error.message;
  }
});
get('projection-month').addEventListener('change', () => drawProjection(simulateBoard(session.board, horizon, projectionStart), get('projection-month').value));

document.addEventListener('keydown', (event) => {
  if (!desktopViewport.matches || popovers.current || event.target.matches('input, select, textarea') || quickTarget || nodeDraft) return;
  if (drag?.kind === 'node' && event.key !== 'Escape') return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    event.shiftKey ? redo() : undo();
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    redo();
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    deleteSelection();
  } else if (event.key === 'Escape') {
    if (document.fullscreenElement) return;
    setConnectMode(false);
    if (connection) {
      connection = null;
      render();
    }
    if (drag?.kind === 'node') {
      const { id: draggedId } = drag;
      drag = null;
      render();
      nodesLayer.querySelector('[data-id="' + CSS.escape(draggedId) + '"]').focus({ preventScroll: true });
    } else if (drag?.kind === 'selection') {
      drag = null;
      canvasView.setMarquee(null);
    }
    if (session.selected) updateSelection(null);
    updatePanels();
  }
});

if (!cameraRestored) centerBoard();
render();
renderScenarioTabs();
