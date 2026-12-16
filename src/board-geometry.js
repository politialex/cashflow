import { accountTypes, sharedExpenseShareCents } from '../public/board-model.js';
import { dateParts } from '../public/flow-calendar.js';

export { accountTypes };

export const GRID = 20;
export const WORLD = { width: 6400, height: 4400 };
export const MIN_ZOOM = 0.01;
export const MAX_ZOOM = 2;
export const NODE_TYPES = {
  bank: 'Conto bancario', deposit: 'Conto deposito', investment: 'Investimento',
  savings: 'Risparmio', cash: 'Liquidità', source: 'Entrata', expense: 'Spesa', other: 'Altro',
};

export const nodeIsAccount = (node) => accountTypes.has(node.type);
export const nodeSize = (node) => nodeIsAccount(node) ? { width: 160, height: 84 } : { width: 160, height: 58 };
export const snap = (value) => Math.round(value / GRID) * GRID;
export const newId = () => crypto.randomUUID();

export function boundPosition(type, x, y, snapToGrid = false) {
  return boundBox(nodeSize({ type }), x, y, snapToGrid);
}

export function textPosition(x, y) {
  return boundBox({ width: 320, height: 84 }, x, y, true);
}

function boundBox({ width, height }, x, y, snapToGrid) {
  const limit = (value, max) => Math.max(0, Math.min(
    snapToGrid ? snap(value) : value,
    snapToGrid ? Math.floor(max / GRID) * GRID : max,
  ));
  return { x: limit(x, WORLD.width - width), y: limit(y, WORLD.height - height) };
}

export function moneyInput(cents) {
  return (cents / 100).toFixed(2).replace('.', ',');
}

export function decimalInput(number) {
  return String(number).replace('.', ',');
}

export function parseDecimal(raw, label, minimum, maximum, digits = 2) {
  const text = String(raw ?? '').trim().replace(',', '.');
  const pattern = new RegExp('^[+-]?\\d+(?:\\.\\d{1,' + digits + '})?$');
  if (!pattern.test(text)) throw new RangeError(label + ': inserisci un numero valido.');
  const value = Number(text);
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new RangeError(label + ': valore compreso tra ' + minimum + ' e ' + maximum + '.');
  }
  return value;
}

export function toCents(raw, label, signed = false) {
  // A lone group such as 1.234 could also be a decimal with too many digits.
  const text = String(raw ?? '').trim().replace(/\s*€$/, '');
  const grouped = /^[+-]?[1-9]\d{0,2}(?:\.\d{3})+,\d{1,2}$/.test(text);
  const amount = grouped ? text.replaceAll('.', '') : text;
  return Math.round(parseDecimal(amount, label, signed ? -9_999_999.99 : 0, 9_999_999.99) * 100);
}

export function applySignedFlow(target, cents) {
  return { ...target, monthlyInCents: Math.max(0, cents), monthlyOutCents: Math.max(0, -cents) };
}

export function providerName(node) {
  return typeof node.provider === 'string' ? node.provider.trim() : '';
}

export function signedFlow(node) {
  return node.monthlyInCents - (node.sharedExpense
    ? sharedExpenseShareCents(node.sharedExpense.totalCents, node.sharedExpense.participants)
    : node.monthlyOutCents);
}

export function formatMoney(cents, { code, rate, formatter }) {
  return (code === 'EUR' ? '' : '≈ ') + formatter.format(cents * rate / 100);
}

export function makeNode(type, x, y) {
  const defaults = {
    bank: ['Nuovo conto', 0], deposit: ['Conto deposito', 0], investment: ['Investimento', 0],
    savings: ['Risparmio', 0], cash: ['Liquidità', 0], source: ['Nuova entrata', 250_000],
    expense: ['Nuova spesa', -50_000], other: ['Altro', 0],
  };
  const [name, flow] = defaults[type] ?? defaults.other;
  return applySignedFlow({
    id: newId(), name, type, ...boundPosition(type, x, y, true), openingCents: 0,
    monthlyInCents: 0, monthlyOutCents: 0, annualRate: 0,
  }, flow);
}

export function makeFlowCopy(node) {
  if (!node || !['source', 'expense'].includes(node.type)) return null;
  const { width } = nodeSize(node);
  const step = width + GRID;
  const x = node.x + step <= WORLD.width - width ? node.x + step : node.x - step;
  return { ...structuredClone(node), id: newId(), name: node.name.slice(0, 52) + ' (copia)',
    ...boundPosition(node.type, x, node.y) };
}

export function inferredTransferAmount(from, to) {
  if (from.type === 'source' && from.monthlyInCents) return from.monthlyInCents;
  if (to.type === 'expense' && to.monthlyOutCents) return to.monthlyOutCents;
  return 0;
}

export function linkedFlowNode(from, to) {
  if (from.type === 'source' && nodeIsAccount(to)) return from;
  if (to.type === 'expense' && nodeIsAccount(from)) return to;
  return null;
}

export function syncFlowTransfer(transfer, node) {
  const updated = { ...transfer, mode: 'fixed', amountCents: Math.abs(signedFlow(node)), percent: 0, frequency: 'monthly' };
  if (node.schedule) updated.schedule = node.schedule;
  else delete updated.schedule;
  return updated;
}

export function makeTransfer(from, to) {
  const transfer = {
    id: newId(), from: from.id, to: to.id, mode: 'fixed',
    amountCents: inferredTransferAmount(from, to), percent: 0, frequency: 'monthly',
  };
  const owner = linkedFlowNode(from, to);
  return owner?.schedule || owner?.sharedExpense ? syncFlowTransfer(transfer, owner) : transfer;
}

export function allowsTransferDates(transfer, nodes) {
  const from = nodes.find((node) => node.id === transfer.from);
  const to = nodes.find((node) => node.id === transfer.to);
  const { schedule } = transfer;
  return from && to && nodeIsAccount(from) && nodeIsAccount(to)
    && (!schedule || (schedule.frequency !== 'interval' && !schedule.annualDistribution));
}

export function canConnect(board, from, to, exceptId) {
  if (from === to) return false;
  const source = board.nodes.find((node) => node.id === from);
  const target = board.nodes.find((node) => node.id === to);
  if (!source || !target) return false;
  // Parallel rules are independent payments between accounts only. Income/expense
  // connections can inherit the same node amount and must not silently duplicate it.
  if (nodeIsAccount(source) && nodeIsAccount(target)) return true;
  return !board.transfers.some((transfer) =>
    transfer.id !== exceptId && transfer.from === from && transfer.to === to);
}

// Keep the role of each endpoint and any schedule owned by a linked flow.
export function canReconnect(board, transfer, from, to) {
  if (!canConnect(board, from, to, transfer.id)) return false;
  const node = (id) => board.nodes.find((item) => item.id === id);
  return ['from', 'to'].every((end) => {
    const original = node(transfer[end]);
    const next = node(end === 'from' ? from : to);
    if (original === next) return true;
    if (nodeIsAccount(original)) return nodeIsAccount(next);
    return original.type === next.type && !original.sharedExpense && !next.sharedExpense
      && !original.schedule && !next.schedule;
  });
}

export function transferLabel(transfer) {
  return typeof transfer?.label === 'string' ? transfer.label.trim().slice(0, 60) : '';
}

export function selectedIdSet(selection) {
  if (selection?.kind !== 'node') return new Set();
  return new Set(selection.ids ?? [selection.id]);
}

export function nodeSelection(ids, lead = ids.at(-1)) {
  if (!ids.length) return null;
  return ids.length === 1 ? { kind: 'node', id: lead } : { kind: 'node', id: lead, ids: new Set(ids) };
}

export function selectionForMove(selection, node) {
  return selectedIdSet(selection).has(node.id) ? { ...selection, id: node.id } : { kind: 'node', id: node.id };
}

export function moveNodes(nodes, selection, dx, dy, snapToGrid = true) {
  if (!selection.ids) {
    const node = nodes.find(({ id }) => id === selection.id);
    const position = boundPosition(node.type, node.x + dx, node.y + dy, snapToGrid);
    if (position.x === node.x && position.y === node.y) return nodes;
    return nodes.map((item) => item === node ? { ...item, ...position } : item);
  }
  let left = -Infinity;
  let right = Infinity;
  let top = -Infinity;
  let bottom = Infinity;
  for (const node of nodes) {
    if (!selection.ids.has(node.id)) continue;
    const size = nodeSize(node);
    left = Math.max(left, -node.x);
    right = Math.min(right, WORLD.width - node.x - size.width);
    top = Math.max(top, -node.y);
    bottom = Math.min(bottom, WORLD.height - node.y - size.height);
  }
  const offsetX = snapToGrid
    ? Math.max(Math.ceil(left / GRID) * GRID, Math.min(snap(dx), Math.floor(right / GRID) * GRID))
    : Math.max(left, Math.min(dx, right));
  const offsetY = snapToGrid
    ? Math.max(Math.ceil(top / GRID) * GRID, Math.min(snap(dy), Math.floor(bottom / GRID) * GRID))
    : Math.max(top, Math.min(dy, bottom));
  if (offsetX === 0 && offsetY === 0) return nodes;
  return nodes.map((node) => selection.ids.has(node.id) ? { ...node, x: node.x + offsetX, y: node.y + offsetY } : node);
}

export function connectionAnchor(node, side, offset = 0) {
  const size = nodeSize(node);
  return {
    left: { x: node.x, y: node.y + size.height / 2 + offset },
    right: { x: node.x + size.width, y: node.y + size.height / 2 + offset },
    top: { x: node.x + size.width / 2 + offset, y: node.y },
    bottom: { x: node.x + size.width / 2 + offset, y: node.y + size.height },
  }[side];
}

export function bestSides(from, to) {
  const fromSize = nodeSize(from);
  const toSize = nodeSize(to);
  const dx = (to.x + toSize.width / 2) - (from.x + fromSize.width / 2);
  const dy = (to.y + toSize.height / 2) - (from.y + fromSize.height / 2);
  const fromSide = dy > 0 && (dx <= 0 || dy >= dx) ? 'bottom' : 'right';
  const toSide = fromSide === 'bottom' ? (dy >= 0 ? 'top' : 'bottom') : (dx >= 0 ? 'left' : 'right');
  return [fromSide, toSide];
}

function edgeCurve(start, end, startSide, bend = 0) {
  const horizontal = startSide === 'left' || startSide === 'right';
  const distance = Math.max(48, Math.min(180, (horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) * .48));
  const direction = startSide === 'left' || startSide === 'top' ? -1 : 1;
  const first = horizontal ? { x: start.x + distance * direction, y: start.y } : { x: start.x, y: start.y + distance * direction };
  const second = horizontal ? { x: end.x - distance * direction, y: end.y } : { x: end.x, y: end.y - distance * direction };
  if (horizontal) {
    first.y += bend;
    second.y += bend;
  } else {
    first.x += bend;
    second.x += bend;
  }
  return { start, first, second, end };
}

function cubicPath(p0, p1, p2, p3) {
  return 'M ' + p0.x + ' ' + p0.y + ' C ' + p1.x + ' ' + p1.y + ', ' + p2.x + ' ' + p2.y + ', ' + p3.x + ' ' + p3.y;
}

export function edgePath(start, end, startSide, bend = 0) {
  const curve = edgeCurve(start, end, startSide, bend);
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

export function flowArrowGeometry(start, end, startSide, bend = 0) {
  const { start: p0, first, second, end: tip } = edgeCurve(start, end, startSide, bend);
  const unit = cubicEndUnit(p0, first, second, tip);
  const length = 7;
  const width = 6;
  const base = { x: tip.x - unit.x * length, y: tip.y - unit.y * length };
  const left = { x: base.x - unit.y * (width / 2), y: base.y + unit.x * (width / 2) };
  const right = { x: base.x + unit.y * (width / 2), y: base.y - unit.x * (width / 2) };
  return {
    hitPath: cubicPath(p0, first, second, tip),
    labelPoint: {
      x: (p0.x + 3 * first.x + 3 * second.x + tip.x) / 8,
      y: (p0.y + 3 * first.y + 3 * second.y + tip.y) / 8,
    },
    strokePath: cubicPath(p0, first, second, base),
    arrowPoints: [left, tip, right].map(({ x, y }) => x + ',' + y).join(' '),
  };
}

export function screenToWorld(clientX, clientY, viewportRect, camera) {
  return {
    x: snap((clientX - viewportRect.left - camera.x) / camera.zoom),
    y: snap((clientY - viewportRect.top - camera.y) / camera.zoom),
  };
}

export function makeDemoBoard() {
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

export function duplicateBoard(board) {
  const keyMap = new Map(board.nodes.map((node) => [node.id, newId()]));
  return {
    ...board,
    nodes: board.nodes.map((node) => ({ ...node, id: keyMap.get(node.id) })),
    transfers: board.transfers.map((transfer) => ({
      ...transfer, id: newId(), from: keyMap.get(transfer.from), to: keyMap.get(transfer.to),
    })),
  };
}

export function placeContextPopover(popover, rect) {
  const margin = 12;
  const gap = 12;
  const { offsetWidth: width, offsetHeight: height } = popover;
  const right = rect.right + gap;
  const left = right + width <= innerWidth - margin ? right : rect.left - width - gap;
  popover.style.left = Math.max(margin, Math.min(left, innerWidth - width - margin)) + 'px';
  popover.style.top = Math.max(margin, Math.min(rect.top, innerHeight - height - margin)) + 'px';
}

export function parseObservedMovements(value) {
  const movements = [];
  for (const [index, line] of String(value ?? '').split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const match = /^\s*(\d{4}-\d{2}-\d{2})\s*;([^;]+)(?:;(.*))?$/.exec(line);
    try {
      if (!match) throw new RangeError();
      const [, date, amount, description = ''] = match;
      dateParts(date);
      movements.push({ date, amountCents: toCents(amount, 'Importo del movimento', true), description: description.trim() });
    } catch (error) {
      if (error instanceof RangeError && error.message.startsWith('Importo')) throw error;
      throw new RangeError('Controlla data e importo alla riga ' + (index + 1) + '.', { cause: error });
    }
  }
  return movements;
}
