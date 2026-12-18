import { compareAccountBalances, flowOrder, simulateBoard } from '../public/board-model.js';
import { formatMonth, monthIndex } from '../public/flow-calendar.js';
import {
  bestSides, connectionAnchor, edgePath, flowArrowGeometry, linkedFlowNode, nodeIsAccount, nodeSize,
  selectedIdSet, signedFlow, transferLabel,
} from './board-geometry.js';
import { NODE_TYPES } from './board-geometry.js';
import { renderRoute, shortestRoute } from './orthogonal-route.js';

function averagedFlow(transfer, nodes) {
  const { schedule } = transfer;
  if (schedule?.frequency !== 'annual' || transfer.mode !== 'fixed' || transfer.amountOverrides
      || schedule.endDate || schedule.occurrences || schedule.excludedDates?.length || schedule.annualDistribution) return null;
  const from = nodes.get(transfer.from);
  const flow = linkedFlowNode(from, nodes.get(transfer.to));
  if (!flow || flow.sharedExpense || (flow === from && schedule.anchor !== 'simulation')
      || flow.schedule?.frequency !== 'annual') return null;
  return flow;
}

// The base board shows a typical month. Explicit projections still use dated cash movements.
export function baseBoardMonth(board, startMonth) {
  const nodes = new Map(board.nodes.map(node => [node.id, node]));
  const annualTotals = new Map();
  const transfers = board.transfers.map(transfer => {
    const flow = averagedFlow(transfer, nodes);
    if (!flow) return transfer;

    // Round the sum once per account, even when several annual amounts have fractional cents.
    const key = flow.id === transfer.from ? 'in:' + transfer.to : 'out:' + transfer.from;
    const previous = annualTotals.get(key) ?? 0;
    const total = previous + transfer.amountCents;
    annualTotals.set(key, total);
    return { ...transfer, schedule: undefined, frequency: 'monthly',
      amountCents: Math.round(total / 12) - Math.round(previous / 12) };
  });
  return simulateBoard({ ...board, transfers }, 1, startMonth)[0];
}

export function transferAmount(transfer, firstMonth) {
  if (transfer.mode === 'fixed') return transfer.amountCents;
  const origin = firstMonth.nodes.find(({ id }) => id === transfer.from);
  return Math.round(origin.inflow * transfer.percent / 100);
}

// Only movements actually included in this month can turn the displayed
// availability into a point-in-time balance. A normalized annual cost is monthly.
function datedAccounts(board, month) {
  const dated = new Set();
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  const links = new Map(board.transfers.map((link) => [link.id, link]));
  for (const event of month.timeline ?? []) {
    const transfer = event.kind === 'transfer' ? links.get(event.id) : null;
    const item = transfer ?? nodes.get(event.id);
    const frequency = item.schedule?.frequency ?? item.frequency ?? 'monthly';
    if (frequency === 'monthly' || item.schedule?.annualDistribution === 'installments') continue;
    if (transfer) {
      if (!event.amount || averagedFlow(transfer, nodes)) continue;
      dated.add(transfer.from);
      dated.add(transfer.to);
    } else dated.add(event.id);
  }
  return dated;
}

function cardPeriod(node, result, month, projected, dated) {
  if (nodeIsAccount(node)) {
    if (projected) return ['', 'Proiezione · ' + month.date];
    if (!result.inflow && !result.outflow && !result.interest) return ['', 'Saldo iniziale'];
    if (dated.has(node.id)) return ['', 'Saldo · ' + month.date];
    return ['/m', 'Disponibilità mensile'];
  }
  switch (node.schedule?.frequency) {
    case 'once': return ['', 'Una tantum'];
    case 'interval': return ['', 'Ogni ' + node.schedule.intervalMonths + ' mesi'];
    case 'annual': return ['/y', 'Importo annuale'];
    default: return ['/m', 'Importo mensile'];
  }
}

export function describeCards({ board, month, selection, money, percent, projected, positions, enteringNodes, settle, settleToken = 0 }) {
  const results = new Map(month.nodes.map((result) => [result.id, result]));
  const selected = selectedIdSet(selection);
  const dated = projected ? null : datedAccounts(board, month);
  return board.nodes.map((node) => {
    const position = positions?.get(node.id) ?? node;
    const result = results.get(node.id);
    const { balance } = result;
    const account = nodeIsAccount(node);
    const flow = signedFlow(node);
    const [suffix, caption] = cardPeriod(node, result, month, projected, dated);
    const amount = account ? money(balance) : (flow >= 0 ? '+' : '−') + money(Math.abs(flow));
    const provider = typeof node.provider === 'string' ? node.provider.trim() : '';
    return {
      id: node.id,
      name: node.name,
      type: node.type,
      x: position.x,
      y: position.y,
      account,
      provider,
      projected: account && projected,
      entering: Boolean(enteringNodes?.has(node.id)),
      settle: settle?.get(node.id) ?? null,
      settleToken: settle?.has(node.id) ? settleToken : 0,
      selected: selected.has(node.id),
      metadata: provider ? NODE_TYPES[node.type] + ' · ' + provider : NODE_TYPES[node.type],
      // The Italian formatter spells out USD. Keep the full code for speech.
      balance: amount.replace(/USD$/, '$') + suffix,
      amountDescription: caption + ', ' + amount,
      showPeriod: !suffix,
      balanceClass: 'node-balance' + (account && balance ? (balance > 0 ? ' balance-credit' : ' balance-debit') : ''),
      caption,
      rate: account && node.annualRate ? percent.format(node.annualRate) + '% annuo' : '',
    };
  });
}

const routeCache = new WeakMap();
const sides = ['right', 'left', 'bottom', 'top'];

function routeBoard(nodes) {
  const boxes = new Map(nodes.map((node) => {
    const { width, height } = nodeSize(node);
    return [node.id, { left: node.x, right: node.x + width, top: node.y, bottom: node.y + height }];
  }));
  return { boxes, rects: [...boxes.values()], links: new Map() };
}

function routeTransfer(router, from, to, fromOffset, toOffset = fromOffset) {
  const key = JSON.stringify([from.id, to.id, fromOffset, toOffset]);
  if (router.links.has(key)) return router.links.get(key);
  const ports = (node, offset) => sides.map((side) => {
    const { width, height } = nodeSize(node);
    const limit = (side === 'top' || side === 'bottom' ? width : height) / 2 - 7;
    return { side, point: connectionAnchor(node, side, Math.max(-limit, Math.min(limit, offset))) };
  });
  const { boxes, rects } = router;
  const route = shortestRoute(ports(from, fromOffset), ports(to, toOffset), rects, boxes.get(from.id), boxes.get(to.id));
  const result = route && {
    ...renderRoute(route, rects),
    start: route.from.point, end: route.to.point, straight: route.turns === 0,
    fromSide: route.from.side, toSide: route.to.side,
  };
  router.links.set(key, result);
  return result;
}

export function describeEdges({ board, month, selection, money, positions, preview, enteringEdges }) {
  const nodes = board.nodes.map((node) => positions?.has(node.id) ? { ...node, ...positions.get(node.id) } : node);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const router = (!positions && routeCache.get(board)) || routeBoard(nodes);
  if (!positions) routeCache.set(board, router);
  const groups = new Map();
  const laneKey = ({ from, to }) => JSON.stringify([from, to]);
  for (const transfer of board.transfers) {
    const key = laneKey(transfer);
    if (!groups.has(key)) groups.set(key, { count: 0, index: 0 });
    groups.get(key).count += 1;
  }
  const planned = board.transfers.map((transfer) => {
    const from = nodeById.get(transfer.from);
    const to = nodeById.get(transfer.to);
    const group = groups.get(laneKey(transfer));
    const index = group.index++;
    const lane = index - (group.count - 1) / 2;
    const spacing = Math.min(40, 44 / Math.max(1, group.count - 1));
    const offset = lane * spacing;
    return { transfer, from, to, group, index, lane, spacing, offset, fromOffset: offset, toOffset: offset,
      geometry: routeTransfer(router, from, to, offset) };
  });
  const sharedPorts = new Map();
  for (const edge of planned) {
    if (!edge.geometry) continue;
    for (const [node, side, point, other, field] of [
      [edge.from, edge.geometry.fromSide, edge.geometry.start, edge.geometry.end, 'fromOffset'],
      [edge.to, edge.geometry.toSide, edge.geometry.end, edge.geometry.start, 'toOffset'],
    ]) {
      const along = side === 'left' || side === 'right' ? 'y' : 'x';
      const key = JSON.stringify([node.id, side, point[along]]);
      if (!sharedPorts.has(key)) sharedPorts.set(key, []);
      sharedPorts.get(key).push({ edge, field, target: other[along] });
    }
  }
  for (const links of sharedPorts.values()) {
    if (links.length < 2) continue;
    links.sort((a, b) => a.target - b.target);
    // Keep an unobstructed straight line straight; spread the other mouths.
    const center = links.findIndex(({ edge }) => edge.geometry.straight);
    const anchor = center < 0 ? (links.length - 1) / 2 : center;
    const step = Math.min(18, 35 / Math.max(1, anchor, links.length - 1 - anchor));
    links.forEach(({ edge, field }, i) => { edge[field] += (i - anchor) * step; });
  }
  const edges = planned.map(({ transfer, from, to, group, index, lane, offset, spacing, fromOffset, toOffset, geometry: initial }) => {
    let geometry = fromOffset === offset && toOffset === offset ? initial
      : routeTransfer(router, from, to, fromOffset, toOffset) ?? initial;
    // During a drag, cards can completely overlap; keep the transfer selectable.
    if (!geometry) {
      const [fromSide, toSide] = bestSides(from, to);
      const start = connectionAnchor(from, fromSide, offset);
      const end = connectionAnchor(to, toSide, offset);
      geometry = { ...flowArrowGeometry(start, end, fromSide, lane * (44 - spacing) / .75), start, end, fromSide, toSide };
    }
    const name = transferLabel(transfer);
    const flow = linkedFlowNode(from, to);
    const followsFlow = flow && (transfer.schedule || (transfer.frequency === 'monthly'
      && ((transfer.mode === 'fixed' && transfer.amountCents === Math.abs(signedFlow(flow)))
        || (flow.type === 'source' && transfer.mode === 'percent' && transfer.percent === 100))));
    let label;
    if (!followsFlow) {
      const amount = transferAmount(transfer, month);
      const cadence = { monthly: '/m', annual: '/y', once: ' una tantum' }[transfer.frequency];
      label = { x: geometry.labelPoint.x, y: geometry.labelPoint.y - 7, amount: money(Math.abs(amount)) + (cadence ?? '') };
    }
    return {
      id: transfer.id,
      from: transfer.from,
      to: transfer.to,
      flowType: flow?.type,
      name: (name ? name + ': ' : group.count > 1 ? 'Movimento ' + (index + 1) + ': ' : '') + from.name + ' verso ' + to.name,
      caption: name.length > 23 ? name.slice(0, 22) + '…' : name,
      selected: selection?.kind === 'transfer' && selection.id === transfer.id,
      entering: Boolean(enteringEdges?.has(transfer.id)),
      ...geometry,
      label,
    };
  });
  if (preview?.transferId) {
    const edge = edges.find(({ id }) => id === preview.transferId);
    if (!edge) return { edges, previewPath: null };
    const tail = preview.endpoint === 'from';
    const curve = flowArrowGeometry(tail ? preview.point : edge.start, tail ? edge.end : preview.point, tail ? { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[edge.toSide] : edge.fromSide);
    return { edges, previewPath: curve.strokePath, previewArrow: curve.arrowPoints };
  }
  const previewPath = preview
    ? edgePath(connectionAnchor(nodeById.get(preview.from), preview.side), preview.point, preview.side)
    : null;
  return { edges, previewPath };
}

export function describeNodeList(board, month, selection) {
  const results = new Map(month.nodes.map((result) => [result.id, result]));
  const accounts = new Map(board.nodes.filter(nodeIsAccount).map((node) => [node.id, { node, incoming: [], outgoing: [] }]));
  const linkedAccounts = new Map();
  for (const { from, to } of board.transfers) {
    const accountId = accounts.has(from) ? from : to;
    const nodeId = accountId === from ? to : from;
    if (!accounts.has(accountId) || accounts.has(nodeId)) continue;
    if (!linkedAccounts.has(nodeId)) linkedAccounts.set(nodeId, new Set());
    linkedAccounts.get(nodeId).add(accountId);
  }
  const shared = [];
  const unassigned = [];
  for (const node of board.nodes) {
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
  const selected = selectedIdSet(selection);
  function makeItem(node, label = node.name) {
    const result = results.get(node.id);
    const flow = signedFlow(node);
    const cashFlow = !nodeIsAccount(node);
    return {
      id: node.id,
      type: node.type,
      name: node.name,
      label,
      selected: selected.has(node.id),
      amount: cashFlow ? (flow < 0 ? '− ' : '+ ') + 'AMOUNT' : 'AMOUNT',
      cents: cashFlow ? Math.abs(flow) : result.balance,
      signed: cashFlow ? flow : null,
      amountClass: 'list-value' + (cashFlow ? (flow < 0 ? ' is-outgoing' : ' is-incoming') : ''),
    };
  }
  const groups = [...accounts.values()].map(({ node, incoming, outgoing }, index) => ({
    key: 'account-' + node.id,
    title: node.name,
    defaultOpen: index === 0,
    items: [makeItem(node, 'Saldo'), ...incoming.map((flow) => makeItem(flow)), ...outgoing.map((flow) => makeItem(flow))],
  }));
  if (shared.length) groups.push({ key: 'shared', title: 'Collegati a più conti', defaultOpen: true, items: shared.map((node) => makeItem(node)) });
  if (unassigned.length) groups.push({ key: 'unassigned', title: 'Non assegnati', defaultOpen: true, items: unassigned.map((node) => makeItem(node)) });
  return groups;
}

export function canvasProjectionState(board, canvas) {
  if (!canvas.open) return { projection: null, status: '', error: false, canAdd: false, optionsHidden: !canvas.targets[0] && canvas.targets.length === 1 };
  const target = canvas.targets[canvas.index];
  if (!(target && canvas.start)) {
    return { projection: null, status: 'Scegli il mese di arrivo.', error: false, canAdd: false, optionsHidden: !canvas.targets[0] && canvas.targets.length === 1 };
  }
  try {
    const months = monthIndex(target) - monthIndex(canvas.start) + 1;
    if (months < 1 || months > 120) throw new RangeError('Scegli un mese tra quello iniziale e i 119 successivi.');
    const projection = simulateBoard(board, months, canvas.start).at(-1);
    return {
      projection, status: 'Sulla board: proiezione al ' + target + '.', error: false, canAdd: true,
      optionsHidden: !canvas.targets[0] && canvas.targets.length === 1,
    };
  } catch (error) {
    return { projection: null, status: error.message, error: true, canAdd: false, optionsHidden: !canvas.targets[0] && canvas.targets.length === 1 };
  }
}

export function periodOptions(periods) {
  const years = [...new Set(periods.map(({ date }) => date.slice(0, 4)))];
  return [
    ...periods.map(({ month, date }) => ({ value: String(month), label: 'Mese ' + month + ' · ' + date })),
    ...years.map((year) => ({ value: 'y' + year, label: 'Anno ' + year })),
  ];
}

export function resolvePeriod(periods, choice, horizon) {
  const options = periodOptions(periods);
  if (choice && options.some(({ value }) => value === choice)) return choice;
  return String(Math.min(Number(choice) || horizon, horizon));
}

export function describeProjection(board, periods, selection) {
  const year = String(selection).startsWith('y') ? selection.slice(1) : null;
  const selectedPeriods = year ? periods.filter(({ date }) => date.startsWith(year)) : [periods[Number(selection) - 1]];
  const first = selectedPeriods[0];
  const totals = first.nodes.map((node, index) => selectedPeriods.slice(1).reduce((sum, { nodes }) => {
    const current = nodes[index];
    return { ...sum, inflow: sum.inflow + current.inflow, outflow: sum.outflow + current.outflow, interest: sum.interest + current.interest, balance: current.balance };
  }, node));
  const ranks = flowOrder(board);
  totals.sort((left, right) => ranks.get(left.id) - ranks.get(right.id));
  const nodeRules = new Map(board.nodes.map((node) => [node.id, node]));
  const transferRules = new Map(board.transfers.map((transfer) => [transfer.id, transfer]));
  const name = (id) => board.nodes.find((node) => node.id === id)?.name ?? 'Elemento';
  const movements = selectedPeriods.flatMap(({ date, timeline }) => timeline.flatMap((event, eventIndex) => {
    const isTransfer = event.kind === 'transfer';
    const rule = (isTransfer ? transferRules : nodeRules).get(event.id);
    const schedule = rule?.schedule;
    const frequency = schedule?.annualDistribution === 'installments' ? '12 quote annue'
      : schedule?.frequency === 'interval' ? 'Ogni ' + schedule.intervalMonths + ' mesi'
      : { monthly: 'Mensile', annual: 'Annuale', once: 'Una tantum' }[schedule?.frequency ?? rule?.frequency ?? 'monthly'];
    const day = date + '-' + String(event.day).padStart(2, '0');
    const rows = isTransfer ? [[name(event.from), name(event.to), event.amount, transferLabel(rule)],
      ...(event.feeCents ? [[name(event.from), 'Esterno', event.feeCents, 'Commissione']] : [])]
      : [['Esterno', name(event.id), event.inflow], [name(event.id), 'Esterno', event.outflow]].filter((item) => item[2]);
    return rows.map(([from, to, amount, label], index) => ({
      key: date + '-' + eventIndex + '-' + index,
      day, from, to, frequency, amount, label: label ?? '',
    }));
  }));
  return {
    status: year ? 'Anno ' + year + ' · ' + selectedPeriods.length + ' mesi simulati' : 'Mese ' + first.month + ' di ' + periods.length,
    balances: totals.map((result) => ({ ...result, name: name(result.id) })),
    movements,
    comparisonPeriod: selectedPeriods.at(-1),
  };
}

export function describeComparison(board, reference, period, start) {
  if (!reference || !period) return null;
  const baseline = simulateBoard(reference.board, period.month, start).at(-1);
  const { rows, total } = compareAccountBalances([reference.board, baseline], [board, period]);
  return { caption: reference.name + ' · ' + period.date, rows: [...rows, { ...total, name: 'Totale' }] };
}

export function monthLimits(start) {
  return { min: start, max: formatMonth(Math.min(monthIndex(start) + 119, monthIndex('9999-12'))) };
}
