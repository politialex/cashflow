import { currentMonth, dateParts, formatMonth, monthIndex, occurrence, occurrenceAmount, readSchedule } from './flow-calendar.js?v=balance-snapshot';

const MAX_CENTS = 999_999_999;
const MAX_MONTHS = 120;
const FREQUENCIES = new Set(['monthly', 'annual', 'once']);
export const accountTypes = new Set(['bank', 'deposit', 'investment', 'savings', 'cash']);

export function validateTransferOverrides(overrides, mode, schedule) {
  if (overrides === undefined) return;
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) || mode !== 'fixed' || !schedule) {
    throw new RangeError('Gli importi per data richiedono un bonifico datato a importo fisso.');
  }
  const rule = readSchedule(schedule);
  for (const [date, amount] of Object.entries(overrides)) {
    const month = monthIndex(date.slice(0, 7));
    const event = occurrence(rule, month);
    if (!event || date !== formatMonth(month) + '-' + String(event.day).padStart(2, '0')) {
      throw new RangeError('Nessuna occorrenza del bonifico il ' + date + '.');
    }
    validateCents(amount, 0, 'Importo per data');
  }
}

export function compareAccountBalances(reference, variant) {
  const accounts = new Map();
  for (const [board, period, column] of [
    [...reference, 'reference'], [...variant, 'variant'],
  ]) {
    const balances = new Map(period.nodes.map(({ id, balance }) => [id, balance]));
    for (const node of board.nodes) {
      if (!accountTypes.has(node.type)) continue;
      const row = accounts.get(node.id) ?? { reference: 0, variant: 0 };
      accounts.set(node.id, { ...row, name: node.name, [column]: balances.get(node.id) });
    }
  }
  const rows = [...accounts.values()];
  const total = rows.reduce((sum, row) => ({
    reference: sum.reference + row.reference, variant: sum.variant + row.variant,
  }), { reference: 0, variant: 0 });
  return { rows, total };
}

function validateCents(value, minimum, field) {
  if (!Number.isSafeInteger(value) || value < minimum || value > MAX_CENTS) {
    throw new RangeError(`${field} fuori intervallo.`);
  }
}

export function sharedExpenseShareCents(totalCents, participants) {
  validateCents(totalCents, 0, 'Totale della spesa');
  if (!Number.isSafeInteger(participants) || participants < 1) {
    throw new RangeError('Inserisci un numero intero positivo di partecipanti.');
  }
  const share = Math.floor(totalCents / participants);
  return share + Number(totalCents % participants >= Math.ceil(participants / 2));
}

function validatePercentage(value, minimum, field) {
  if (!Number.isFinite(value) || value < minimum || value > 100) {
    throw new RangeError(`${field} fuori intervallo.`);
  }
}

function validateId(item, ids, field) {
  if (!item || typeof item.id !== 'string' || item.id.trim() === '' || ids.has(item.id)) {
    throw new RangeError(`ID ${field} mancante o duplicato.`);
  }

  ids.add(item.id);
}

function validateBoard(board, months) {
  if (board?.boardTexts !== undefined && (!Array.isArray(board.boardTexts) || board.boardTexts.some(note =>
    typeof note?.id !== "string" || typeof note.text !== "string" || !["title", "subtitle", "body"].includes(note.style) ||
    !Number.isFinite(note.x) || !Number.isFinite(note.y)))) throw new RangeError("Testi della lavagna non validi.");
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) {
    throw new RangeError(`Seleziona un periodo da 1 a ${MAX_MONTHS} mesi.`);
  }

  if (!Array.isArray(board?.nodes) || !Array.isArray(board?.transfers)) {
    throw new RangeError('La lavagna deve contenere gli elenchi di nodi e bonifici.');
  }

  const nodeIds = new Set();
  for (const node of board.nodes) {
    validateId(node, nodeIds, 'del nodo');
    validateCents(node.openingCents, -MAX_CENTS, 'Saldo iniziale');
    if (node.balanceSnapshot !== undefined) {
      if (!accountTypes.has(node.type) || !node.balanceSnapshot) {
        throw new RangeError('Lo snapshot del saldo si applica solo ai conti.');
      }
      dateParts(node.balanceSnapshot.date);
      validateCents(node.balanceSnapshot.balanceCents, -MAX_CENTS, 'Saldo rilevato');
    }
    if (node.observedMovements !== undefined) {
      if (!accountTypes.has(node.type) || !Array.isArray(node.observedMovements)) {
        throw new RangeError('I movimenti verificati si applicano solo ai conti.');
      }
      for (const movement of node.observedMovements) {
        dateParts(movement?.date);
        validateCents(movement.amountCents, -MAX_CENTS, 'Importo del movimento');
        if (typeof movement.description !== 'string' || /[\r\n]/.test(movement.description)) {
          throw new RangeError('Descrizione del movimento non valida.');
        }
      }
    }
    validateCents(node.monthlyInCents, 0, 'Entrata mensile');
    validateCents(node.monthlyOutCents, 0, 'Uscita mensile');
    validatePercentage(node.annualRate, -100, 'Tasso annuo');
    if (node.sharedExpense !== undefined && (!node.sharedExpense || node.type !== 'expense' || node.monthlyInCents !== 0)) {
      throw new RangeError('La quota personale si applica solo alle spese.');
    }
  }

  const transferIds = new Set();
  const accounts = new Set(board.nodes.filter(node => accountTypes.has(node.type)).map(node => node.id));
  for (const transfer of board.transfers) {
    validateId(transfer, transferIds, 'del bonifico');
    validateTransferOverrides(transfer.amountOverrides, transfer.mode, transfer.schedule);

    if (!nodeIds.has(transfer.from) || !nodeIds.has(transfer.to)) {
      throw new RangeError('Il bonifico deve collegare due nodi esistenti.');
    }

    if (transfer.feeCents !== undefined) {
      validateCents(transfer.feeCents, 0, 'Commissione del bonifico');
      if (!accounts.has(transfer.from) || !accounts.has(transfer.to)) {
        throw new RangeError('La commissione si applica ai trasferimenti tra conti.');
      }
    }

    if (!FREQUENCIES.has(transfer.frequency)) {
      throw new RangeError('Frequenza del bonifico non valida.');
    }

    switch (transfer.mode) {
      case 'fixed':
        validateCents(transfer.amountCents, 0, 'Importo del bonifico');
        break;
      case 'percent':
        validatePercentage(transfer.percent, 0, 'Percentuale del bonifico');
        break;
      default:
        throw new RangeError('Modalità del bonifico non valida.');
    }
  }
}

function checkedCents(value) {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('La simulazione supera il limite di precisione degli importi.');
  }
  return value;
}

function roundCents(value) {
  const magnitude = Math.round(Math.abs(value));
  return value < 0 && magnitude !== 0 ? -magnitude : magnitude;
}

function transferOccurs(frequency, month) {
  return frequency === 'monthly'
    || (frequency === 'annual' && (month - 1) % 12 === 0)
    || (frequency === 'once' && month === 1);
}

// A zero-valued fixed rule with no positive dated overrides is just a link.
export function isZeroFixedTransfer(transfer) {
  return transfer.mode === 'fixed' && transfer.amountCents === 0
    && !Object.values(transfer.amountOverrides ?? {}).some((amount) => amount > 0);
}

export function flowOrder({ nodes, transfers }) {
  const incoming = new Map(nodes.map(({ id }) => [id, 0]));
  const outgoing = new Map(nodes.map(({ id }) => [id, []]));
  for (const transfer of transfers) {
    incoming.set(transfer.to, incoming.get(transfer.to) + 1);
    outgoing.get(transfer.from).push(transfer.to);
  }

  const rank = new Map();
  const queue = nodes.filter(({ id }) => incoming.get(id) === 0).map(({ id }) => id);
  for (let index = 0; index < queue.length; index += 1) {
    const id = queue[index];
    rank.set(id, index);
    for (const destination of outgoing.get(id)) {
      incoming.set(destination, incoming.get(destination) - 1);
      if (incoming.get(destination) === 0) queue.push(destination);
    }
  }

  // Cycles have no unique upstream node. Their original node order is a stable tie-breaker.
  for (const { id } of nodes) {
    if (!rank.has(id)) rank.set(id, rank.size);
  }

  return rank;
}

function transfersInFlowOrder(nodes, transfers) {
  const rank = flowOrder({ nodes, transfers });
  return transfers.map((transfer, index) => ({ transfer, index }))
    .sort((left, right) => rank.get(left.transfer.from) - rank.get(right.transfer.from) || left.index - right.index)
    .map(({ transfer }) => transfer);
}

export function forecastBalanceOnDate(board, id, date, startMonth, horizon) {
  const { month, day } = dateParts(date);
  const periods = month - monthIndex(startMonth) + 1;
  if (periods < 1 || periods > horizon) return null;
  const result = simulateBoard(board, periods, startMonth).at(-1);
  const node = result.nodes.find((entry) => entry.id === id);
  if (!node) return null;
  const lastDay = new Date(Date.UTC(Math.floor(month / 12), month % 12 + 1, 0)).getUTCDate();
  if (day === lastDay) return node.balance;
  let balance = node.opening;
  for (const event of result.timeline) {
    if (event.day > day) break;
    if (event.kind === 'flow' && event.id === id) balance = event.balance;
    if (event.kind === 'transfer' && event.from === id) balance = event.fromBalance;
    if (event.kind === 'transfer' && event.to === id) balance = event.toBalance;
  }
  return balance;
}

export function simulateBoard(board, months, startMonth = null) {
  validateBoard(board, months);
  const first = monthIndex(startMonth ?? currentMonth());
  if (first + months > 10000 * 12) throw new RangeError('La simulazione supera il calendario disponibile.');

  const financialNodes = board.nodes.map(({
    id, type, openingCents, annualRate, monthlyInCents, monthlyOutCents, schedule, sharedExpense,
  }) => ({
    id, type, openingCents, annualRate, monthlyInCents, sharedExpense,
    monthlyOutCents: sharedExpense ? sharedExpenseShareCents(sharedExpense.totalCents, sharedExpense.participants) : monthlyOutCents,
    schedule: readSchedule(schedule, first),
  }));
  const financialNodesById = new Map(financialNodes.map((node) => [node.id, node]));
  const linkedSharedExpenses = new Set();
  const activeTransfers = board.transfers.filter((transfer) => !(isZeroFixedTransfer(transfer)
    && accountTypes.has(financialNodesById.get(transfer.from)?.type)
    && accountTypes.has(financialNodesById.get(transfer.to)?.type)));
  const orderedTransfers = transfersInFlowOrder(financialNodes, activeTransfers).map((transfer) => {
    const from = financialNodesById.get(transfer.from);
    const to = financialNodesById.get(transfer.to);
    if (from.sharedExpense || (to.sharedExpense && (!accountTypes.has(from.type) || linkedSharedExpenses.has(to.id)))) {
      throw new RangeError('Collega una spesa condivisa a un solo conto, con una freccia dal conto alla spesa.');
    }
    if (to.sharedExpense) {
      linkedSharedExpenses.add(to.id);
      return { ...transfer, mode: 'fixed', amountCents: to.monthlyOutCents, frequency: 'monthly', schedule: to.schedule };
    }
    const schedule = readSchedule(transfer.schedule, first);
    if (schedule?.installments && transfer.mode === 'percent') {
      throw new RangeError('Le rate annuali richiedono un bonifico di importo fisso.');
    }
    return { ...transfer, schedule };
  });
  const monthlyRates = financialNodes.map(({ annualRate }) => Math.expm1(Math.log1p(annualRate / 100) / 12));
  let openings = financialNodes.map(({ openingCents }) => openingCents);
  const periods = [];

  for (let month = 1; month <= months; month += 1) {
    const index = first + month - 1;
    const nodes = financialNodes.map((node, nodeIndex) => ({
      id: node.id, opening: openings[nodeIndex], inflow: 0, outflow: 0, interest: 0, balance: 0,
    }));
    const nodesById = new Map(nodes.map((node) => [node.id, node]));
    const days = new Map();
    function addEvent(day, event) {
      if (!days.has(day)) days.set(day, []);
      days.get(day).push(event);
    }
    for (const node of financialNodes) {
      const event = occurrence(node.schedule, index);
      if (!event || (!node.monthlyInCents && !node.monthlyOutCents)) continue;
      addEvent(event.day, { kind: 'flow', id: node.id,
        inflow: occurrenceAmount(node.monthlyInCents, event), outflow: occurrenceAmount(node.monthlyOutCents, event) });
    }
    for (const transfer of orderedTransfers) {
      const event = transfer.schedule
        ? occurrence(transfer.schedule, index)
        : transferOccurs(transfer.frequency, month) ? { day: 1, installment: null } : null;
      if (event) addEvent(event.day, { kind: 'transfer', transfer, event });
    }

    const timeline = [];
    for (const day of [...days.keys()].sort((a, b) => a - b)) {
      for (const record of days.get(day)) {
        if (record.kind === 'flow') {
          const node = nodesById.get(record.id);
          node.inflow = checkedCents(node.inflow + record.inflow);
          node.outflow = checkedCents(node.outflow + record.outflow);
          if (startMonth) timeline.push({ day, ...record, balance: checkedCents(node.opening + (node.inflow - node.outflow)) });
        } else {
          const { transfer, event } = record;
          const origin = nodesById.get(transfer.from);
          const destination = nodesById.get(transfer.to);
          const date = formatMonth(index) + '-' + String(day).padStart(2, '0');
          const amount = transfer.mode === 'fixed'
            ? transfer.amountOverrides?.[date] ?? occurrenceAmount(transfer.amountCents, event)
            : roundCents(origin.inflow * transfer.percent / 100);
          const feeCents = amount > 0 ? transfer.feeCents ?? 0 : 0;
          origin.outflow = checkedCents(origin.outflow + amount + feeCents);
          destination.inflow = checkedCents(destination.inflow + amount);
          if (startMonth) timeline.push({ day, kind: 'transfer', id: transfer.id,
            from: transfer.from, to: transfer.to, amount, ...(feeCents ? { feeCents } : {}),
            fromBalance: checkedCents(origin.opening + (origin.inflow - origin.outflow)),
            toBalance: checkedCents(destination.opening + (destination.inflow - destination.outflow)) });
        }
      }
    }

    openings = nodes.map((node, nodeIndex) => {
      const closingBeforeInterest = checkedCents(node.opening + (node.inflow - node.outflow));
      if (closingBeforeInterest > 0) node.interest = roundCents(closingBeforeInterest * monthlyRates[nodeIndex]);
      node.balance = checkedCents(closingBeforeInterest + node.interest);
      return node.balance;
    });

    periods.push(startMonth ? { month, date: formatMonth(index), nodes, timeline } : { month, nodes });
  }

  return periods;
}
