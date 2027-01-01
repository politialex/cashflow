import { validateTransferOverrides } from '../public/board-model.js';
import { dateParts, readSchedule } from '../public/flow-calendar.js';
import { sharedExpenseShareCents } from '../public/board-model.js';
import {
  WORLD, accountTypes, allowsTransferDates, applySignedFlow, canReconnect, linkedFlowNode,
  nodeSize, parseDecimal, parseObservedMovements, providerName, signedFlow,
  syncFlowTransfer, toCents, transferLabel,
} from './board-geometry.js';

export class EditError extends Error {
  constructor(message, field, section = null) {
    super(message);
    this.name = 'EditError';
    this.field = field;
    this.section = section;
  }
}

function sectionFor(field) {
  if (/^quick-transfer-(from|to|mode|start|end|exclusions|overrides)$/.test(field)) return 'transfer';
  if (field === 'quick-position-x' || field === 'quick-position-y') return 'position';
  if (field === 'quick-observed-date' || field === 'quick-observed-balance' || field === 'quick-observed-movements') return 'snapshot';
  return null;
}

// Pure editor commit. `fields` is keyed by the same element ids the form renders.
export function applyQuickEdit(board, target, fields) {
  const collection = target.kind === 'node' ? 'nodes' : 'transfers';
  const current = board[collection].find((item) => item.id === target.id);
  if (!current) return { unchanged: true };
  let field = null;
  const read = (id, parser = (value) => value) => {
    field = id;
    return parser(fields[id]);
  };
  let updated;
  let transfers = board.transfers;
  try {
    if (target.kind === 'node') {
      const name = read('quick-name', (value) => {
        if (!String(value ?? '').trim()) throw new RangeError('Inserisci il nome.');
        return String(value).trim();
      });
      const provider = read('quick-provider').trim();
      const type = read('quick-type');
      const account = accountTypes.has(type);
      const isFlow = ['source', 'expense'].includes(current.type) && ['source', 'expense'].includes(type);
      const sameAccount = account && type === current.type;
      const draft = isFlow || sameAccount ? editorDraft(board, target).fields : null;
      const readPosition = (axis, limit) => read('quick-position-' + axis, (value) => {
        if (String(value) === String(current[axis])) return current[axis];
        const position = Number(value);
        if (value === '' || value === undefined || !Number.isInteger(position) || position < 0 || position > limit) {
          throw new RangeError('Inserisci una posizione intera da 0 a ' + limit + ' px.');
        }
        return position;
      });
      const { width, height } = nodeSize({ type });
      const x = readPosition('x', WORLD.width - width);
      const y = readPosition('y', WORLD.height - height);
      let sharing;
      let flow;
      if (type === 'expense' && fields['quick-share-enabled']) {
        const totalCents = read('quick-share-total', (value) => toCents(value, 'Totale della spesa'));
        const participants = read('quick-share-people', Number);
        flow = -sharedExpenseShareCents(totalCents, participants);
        sharing = current.sharedExpense?.totalCents === totalCents && current.sharedExpense.participants === participants
          ? current.sharedExpense : { ...current.sharedExpense, totalCents, participants };
      } else {
        flow = read('quick-flow', (value) => toCents(value, 'Flusso', true));
      }
      if (isFlow) {
        if (!sharing && (fields['quick-flow'] !== draft['quick-flow'] || type !== current.type)) {
          flow = Math.abs(flow) * (type === 'expense' ? -1 : 1);
        }
        // Preserve hidden amounts and metadata, even in imported mixed flows.
        updated = { ...current, name, type, x, y };
        if (flow !== signedFlow(current) || type !== current.type) updated = applySignedFlow(updated, flow);
      } else {
        updated = {
          ...current, name, type, x, y,
          openingCents: account ? read('quick-opening', (value) => toCents(value, 'Saldo iniziale', true)) : 0,
          annualRate: account ? read('quick-rate', (value) => parseDecimal(value, 'Rendimento', -100, 100, 4)) : 0,
        };
        // The editor shows only the net amount of a potentially two-sided flow.
        if (!sameAccount || flow !== signedFlow(current)) updated = applySignedFlow(updated, flow);
        const observedDate = fields['quick-observed-date'];
        const observedBalance = fields['quick-observed-balance'];
        if (account && (observedDate || String(observedBalance ?? '').trim())) {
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
        if (!sameAccount || fields['quick-observed-movements'] !== draft['quick-observed-movements']) {
          const movements = account ? read('quick-observed-movements', parseObservedMovements) : [];
          if (!movements.length) delete updated.observedMovements;
          else if (JSON.stringify(movements) !== JSON.stringify(current.observedMovements)) updated.observedMovements = movements;
        }
      }
      if (sharing !== current.sharedExpense) updated.sharedExpense = sharing;
      if (provider !== providerName(current)) updated.provider = provider;
      const scheduleMode = read('quick-schedule');
      let schedule;
      if (draft && ['quick-schedule', 'quick-schedule-start', 'quick-schedule-interval']
        .every((key) => fields[key] === draft[key])) {
        schedule = current.schedule;
      } else if (isFlow && scheduleMode === 'annual' && !current.schedule?.startDate && !fields['quick-schedule-start']) {
        schedule = { frequency: 'annual', anchor: 'simulation' };
      } else if (scheduleMode) {
        const date = read('quick-schedule-start');
        if (!date) throw new RangeError('Seleziona la data del flusso.');
        let startDate = date;
        if (date.length === 7) startDate = current.schedule?.startDate?.startsWith(date) ? current.schedule.startDate : date + '-01';
        const frequency = scheduleMode === 'installments' ? 'annual' : scheduleMode;
        schedule = { ...current.schedule, frequency, startDate };
        delete schedule.anchor;
        if (scheduleMode === 'installments') schedule.annualDistribution = 'installments';
        else delete schedule.annualDistribution;
        if (scheduleMode === 'interval') schedule.intervalMonths = read('quick-schedule-interval', Number);
        else delete schedule.intervalMonths;
      }
      if (JSON.stringify(schedule) !== JSON.stringify(current.schedule) || signedFlow(updated) !== signedFlow(current)
        || sharing !== current.sharedExpense) {
        updated.schedule = schedule;
        const links = board.transfers.filter(({ from, to }) => from === target.id || to === target.id);
        const link = links.length === 1 ? links[0] : null;
        const previousSource = link && board.nodes.find((node) => node.id === link.from);
        const previousTarget = link && board.nodes.find((node) => node.id === link.to);
        const owner = link && linkedFlowNode(previousSource, previousTarget);
        const matching = owner?.id === target.id && (link.schedule
          || (link.frequency === 'monthly' && ((link.mode === 'fixed' && link.amountCents === Math.abs(signedFlow(current)))
            || (current.type === 'source' && link.mode === 'percent' && link.percent === 100))));
        if ((matching || (owner?.id === target.id && (sharing || current.sharedExpense))) && updated.type === current.type) {
          transfers = transfers.map((item) => item === link ? syncFlowTransfer(item, updated) : item);
        } else if (link?.schedule && updated.type !== current.type) {
          throw new RangeError('Rimuovi prima la cadenza collegata al nodo.');
        }
      }
    } else {
      const editableDates = allowsTransferDates(current, board.nodes);
      const accountLink = [current.from, current.to].every((id) =>
        accountTypes.has(board.nodes.find((node) => node.id === id)?.type));
      const from = fields['quick-transfer-from'] ?? current.from;
      const to = fields['quick-transfer-to'] ?? current.to;
      const moved = from !== current.from || to !== current.to;
      if (moved && !canReconnect(board, current, from, to)) {
        read('quick-transfer-to', () => { throw new RangeError('Scegli due conti diversi.'); });
      }
      // Simple changes must not rewrite a legacy/hidden recurrence.
      const draft = editorDraft(board, target).fields;
      const label = read('quick-transfer-label', (raw) => {
        const value = typeof raw === 'string' ? raw.trim() : transferLabel(current);
        if (value.length > 60 || /[\r\n]/.test(value)) throw new RangeError('Usa un nome di massimo 60 caratteri.');
        return value;
      });
      const feeCents = accountLink ? read('quick-transfer-fee', (raw) =>
        String(raw ?? '').trim() ? toCents(raw, 'Commissione') : 0) : 0;
      const simple = { ...current, from, to };
      if (label || current.label) simple.label = label;
      if (feeCents) simple.feeCents = feeCents;
      else delete simple.feeCents;
      const simpleKeys = new Set(['quick-transfer-from', 'quick-transfer-to', 'quick-transfer-label', 'quick-transfer-fee']);
      const simpleOnly = Object.keys(draft).every((key) => simpleKeys.has(key) || fields[key] === draft[key]);
      if (simpleOnly || !accountLink || !editableDates) {
        if (!moved && simple.label === current.label && simple.feeCents === current.feeCents) return { unchanged: true };
        return { board: { ...board, transfers: transfers.map((item) => item === current ? simple : item) } };
      }
      const mode = read('quick-transfer-mode');
      const frequency = read('quick-transfer-frequency');
      const value = read('quick-transfer-value', (raw) =>
        mode === 'fixed' ? toCents(raw, 'Valore') : parseDecimal(raw, 'Valore', 0, 100));
      updated = {
        ...simple, mode, frequency,
        amountCents: mode === 'fixed' ? value : 0,
        percent: mode === 'percent' ? value : 0,
      };
      if (editableDates) {
        const startDate = read('quick-transfer-start', (start) => {
          if (!start && (fields['quick-transfer-end'] || String(fields['quick-transfer-exclusions'] ?? '').trim())) {
            throw new RangeError('Inserisci la data di inizio.');
          }
          if (start) readSchedule({ frequency, startDate: start });
          return start;
        });
        const endDate = read('quick-transfer-end', (end) => {
          if (end) readSchedule({ frequency, startDate, endDate: end });
          return end;
        });
        if (startDate) {
          const schedule = { ...current.schedule, frequency, startDate };
          if (endDate) schedule.endDate = endDate;
          else delete schedule.endDate;
          const excludedDates = read('quick-transfer-exclusions', (raw) => {
            const dates = [...new Set(String(raw ?? '').split(',').map((date) => date.trim()).filter(Boolean))].sort();
            readSchedule({ ...schedule, excludedDates: dates });
            return dates;
          });
          if (excludedDates.length) schedule.excludedDates = excludedDates;
          else delete schedule.excludedDates;
          if (JSON.stringify(schedule) !== JSON.stringify(current.schedule)) updated.schedule = schedule;
        } else {
          delete updated.schedule;
        }
        const overrides = read('quick-transfer-overrides', (raw) => {
          const entries = new Map();
          for (const line of String(raw ?? '').split('\n').map((line) => line.trim()).filter(Boolean)) {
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
    throw new EditError(error.message, field, sectionFor(field));
  }
  const changed = updated.observedMovements !== current.observedMovements
    || updated.balanceSnapshot !== current.balanceSnapshot
    || updated.schedule !== current.schedule
    || transfers !== board.transfers
    || Object.keys(updated).some((key) => updated[key] !== current[key]);
  if (!changed) return { unchanged: true };
  return {
    board: {
      ...board,
      transfers,
      [collection]: board[collection].map((item) => item.id === target.id ? updated : item),
    },
  };
}

export function editorDraft(board, target) {
  if (target.kind === 'node') {
    const node = board.nodes.find(({ id }) => id === target.id);
    if (!node) return null;
    const schedule = node.schedule;
    const flow = signedFlow(node);
    return {
      kind: 'node',
      title: 'Modifica ' + node.name,
      canDuplicate: ['source', 'expense'].includes(node.type),
      typeLocked: Boolean(node.sharedExpense || board.transfers.some((link) => link.from === node.id || link.to === node.id)),
      fields: {
        'quick-name': node.name,
        'quick-provider': providerName(node),
        'quick-type': node.type,
        'quick-opening': money(node.openingCents),
        'quick-observed-date': node.balanceSnapshot?.date ?? '',
        'quick-observed-balance': node.balanceSnapshot ? money(node.balanceSnapshot.balanceCents) : '',
        'quick-observed-movements': (node.observedMovements ?? []).map(({ date, amountCents, description }) =>
          date + '; ' + money(amountCents) + (description ? '; ' + description : '')).join('\n'),
        'quick-position-x': String(node.x),
        'quick-position-y': String(node.y),
        'quick-flow': (flow >= 0 ? '+' : '') + money(flow),
        'quick-rate': String(node.annualRate).replace('.', ','),
        'quick-share-enabled': Boolean(node.sharedExpense),
        'quick-share-total': money(node.sharedExpense?.totalCents ?? Math.abs(flow)),
        'quick-share-people': String(node.sharedExpense?.participants ?? 2),
        'quick-schedule': schedule?.annualDistribution === 'installments' ? 'installments' : schedule?.frequency ?? '',
        'quick-schedule-start': schedule?.frequency === 'once' ? schedule.startDate.slice(0, 7) : schedule?.startDate ?? '',
        'quick-schedule-interval': String(schedule?.intervalMonths ?? 2),
      },
    };
  }
  const transfer = board.transfers.find(({ id }) => id === target.id);
  if (!transfer) return null;
  const shared = board.nodes.find((node) => node.id === transfer.to && node.sharedExpense);
  const accountLink = [transfer.from, transfer.to].every((id) =>
    accountTypes.has(board.nodes.find((node) => node.id === id)?.type));
  const name = (id) => board.nodes.find((node) => node.id === id)?.name ?? 'Elemento';
  return {
    kind: 'transfer',
    title: 'Modifica collegamento',
    route: name(transfer.from) + ' → ' + name(transfer.to),
    editableDates: allowsTransferDates(transfer, board.nodes),
    linked: !accountLink,
    canHaveFee: accountLink,

    fields: {
      'quick-transfer-label': transferLabel(transfer),
      'quick-transfer-fee': transfer.feeCents ? money(transfer.feeCents) : '',
      'quick-transfer-mode': shared ? 'fixed' : transfer.mode,
      'quick-transfer-frequency': shared ? 'monthly' : transfer.schedule?.frequency ?? transfer.frequency,
      'quick-transfer-start': transfer.schedule?.startDate ?? '',
      'quick-transfer-end': transfer.schedule?.endDate ?? '',
      'quick-transfer-exclusions': transfer.schedule?.excludedDates?.join(', ') ?? '',
      'quick-transfer-overrides': Object.entries(transfer.amountOverrides ?? {}).map(([date, amount]) => date + ' = ' + money(amount)).join('\n'),
      'quick-transfer-value': shared ? money(Math.abs(signedFlow(shared)))
        : transfer.mode === 'fixed' ? money(transfer.amountCents) : String(transfer.percent).replace('.', ','),
      'quick-transfer-from': transfer.from,
      'quick-transfer-to': transfer.to,
    },
  };
}

function money(cents) {
  return (cents / 100).toFixed(2).replace('.', ',');
}
