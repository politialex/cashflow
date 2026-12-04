import assert from 'node:assert/strict';
import test from 'node:test';
import { compareAccountBalances, flowOrder, forecastBalanceOnDate, sharedExpenseShareCents, simulateBoard } from '../public/board-model.js';

function node(id, overrides = {}) {
  return {
    id,
    openingCents: 0,
    monthlyInCents: 0,
    monthlyOutCents: 0,
    annualRate: 0,
    ...overrides,
  };
}

function transfer(id, from, to, overrides = {}) {
  return { id, from, to, mode: 'fixed', amountCents: 1_000, frequency: 'monthly', ...overrides };
}

test('reconciles at the end of the observation day and applies interest at month end', () => {
  const board = {
    nodes: [node('a', { openingCents: 10_000, annualRate: 12 }), node('b')],
    transfers: [transfer('ab', 'a', 'b', { schedule: { frequency: 'monthly', startDate: '2028-02-15' } })],
  };
  const balance = (date) => forecastBalanceOnDate(board, 'a', date, '2028-02', 1);
  assert.equal(balance('2028-01-31'), null);
  assert.equal(balance('2028-02-14'), 10_000);
  assert.equal(balance('2028-02-15'), 9_000);
  assert.equal(balance('2028-02-28'), 9_000);
  assert.equal(balance('2028-02-29'), simulateBoard(board, 1, '2028-02')[0].nodes[0].balance);
  assert.ok(balance('2028-02-29') > 9_000);
  assert.equal(balance('2028-03-01'), null);
});

test('applies a fixed transfer override only on its scheduled date and preserves the total', () => {
  const rule = transfer('ab', 'a', 'b', {
    amountCents: 2_000,
    schedule: { frequency: 'monthly', startDate: '2027-01-15', excludedDates: ['2027-03-15'] },
    amountOverrides: { '2027-02-15': 0 },
  });
  const board = { nodes: [node('a', { openingCents: 20_000 }), node('b')], transfers: [rule] };
  const periods = simulateBoard(board, 4, '2027-01');
  assert.deepEqual(periods.map(({ timeline }) => timeline.map(({ amount }) => amount)), [[2_000], [0], [], [2_000]]);
  for (const { nodes } of periods) assert.equal(nodes[0].balance + nodes[1].balance, 20_000);
  rule.amountOverrides['2027-03-15'] = 5_000;
  assert.throws(() => simulateBoard(board, 4, '2027-01'), /Nessuna occorrenza/);
});

test('validates a dated observed account balance without replacing the forecast opening', () => {
  const account = node('bank', { type: 'bank', openingCents: 100_000 });
  const withSnapshot = (balanceSnapshot) => ({ nodes: [{ ...account, balanceSnapshot }], transfers: [] });
  const observed = { date: '2028-02-29', balanceCents: -1234 };
  assert.deepEqual(simulateBoard(withSnapshot(observed), 1, '2028-02'),
    simulateBoard({ nodes: [account], transfers: [] }, 1, '2028-02'));
  assert.throws(() => simulateBoard(withSnapshot({ ...observed, date: '2027-02-29' }), 1), /Giorno/);
  assert.throws(() => simulateBoard(withSnapshot({ ...observed, balanceCents: 0.1 }), 1), /Saldo rilevato/);
});

test('compares the same month after a €50 monthly transfer increase', () => {
  const reference = {
    nodes: [node('a', { name: 'A', type: 'bank', openingCents: 500_000 }), node('b', { name: 'B', type: 'cash' })],
    transfers: [transfer('ab', 'a', 'b', { amountCents: 20_000 })],
  };
  const variant = structuredClone(reference);
  variant.transfers[0].amountCents += 5_000;
  const last = (board) => simulateBoard(board, 12, '2027-01').at(-1);
  const { rows, total } = compareAccountBalances([reference, last(reference)], [variant, last(variant)]);
  assert.deepEqual(rows.map(({ reference, variant }) => variant - reference), [-60_000, 60_000]);
  assert.deepEqual(total, { reference: 500_000, variant: 500_000 });
  assert.equal(reference.transfers[0].amountCents, 20_000);
});

test('rounds shared expenses to the nearest cent, rounding half a cent up', () => {
  assert.equal(sharedExpenseShareCents(1_699, 6), 283);
  assert.equal(sharedExpenseShareCents(1_701, 6), 284);
  assert.equal(sharedExpenseShareCents(1, 3), 0);
  assert.equal(sharedExpenseShareCents(0, 2), 0);
  assert.throws(() => sharedExpenseShareCents(1_699, 0), /partecipanti/);
  assert.throws(() => sharedExpenseShareCents(1_699, 2.5), /partecipanti/);
  assert.throws(() => sharedExpenseShareCents(-1, 6), /Totale/);
});

test('charges the personal share once in the selected month, with or without an account', () => {
  const expense = node('spread', {
    type: 'expense', monthlyOutCents: 1_699,
    sharedExpense: { totalCents: 1_699, participants: 6 },
    schedule: { frequency: 'once', startDate: '2027-01-15' },
  });
  const account = node('bank', { type: 'bank', openingCents: 12_000 });
  const linked = {
    nodes: [account, expense],
    transfers: [transfer('pay', 'bank', 'spread', { amountCents: 1_699 })],
  };
  const [december, january, february] = simulateBoard(linked, 3, '2026-12');
  assert.equal(december.nodes[0].outflow, 0);
  assert.equal(january.nodes[0].balance, 11_717);
  assert.equal(january.nodes[1].outflow, 283);
  assert.equal(january.nodes[1].balance, 0);
  assert.equal(february.nodes[0].outflow, 0);
  assert.equal(january.timeline.find(({ kind }) => kind === 'transfer').day, 15);
  const standalone = simulateBoard({ nodes: [expense], transfers: [] }, 1, '2027-01');
  assert.equal(standalone[0].nodes[0].balance, -283);
  assert.equal(linked.transfers[0].amountCents, 1_699);
});

test('rejects a shared expense with multiple accounts or an incompatible direction', () => {
  const nodes = [
    node('a', { type: 'bank' }), node('b', { type: 'cash' }),
    node('shared', { type: 'expense', sharedExpense: { totalCents: 1_699, participants: 6 } }),
  ];
  assert.throws(() => simulateBoard({
    nodes, transfers: [transfer('a-s', 'a', 'shared'), transfer('b-s', 'b', 'shared')],
  }, 1), /un solo conto/);
  assert.throws(() => simulateBoard({ nodes, transfers: [transfer('s-a', 'shared', 'a')] }, 1), /un solo conto/);
});

test('applies external flows and then distributes same-month credits across multiple hops', () => {
  const board = {
    nodes: [node('a', { openingCents: 5_000, monthlyInCents: 1_400, monthlyOutCents: 200 }), node('b'), node('c')],
    transfers: [
      transfer('ab', 'a', 'b', { mode: 'percent', percent: 50 }),
      transfer('bc', 'b', 'c', { mode: 'percent', percent: 25 }),
      transfer('ac', 'a', 'c', { mode: 'percent', percent: 50 }),
    ],
  };

  const original = structuredClone(board);
  assert.deepEqual(simulateBoard(board, 1), [{
    month: 1,
    nodes: [
      { id: 'a', opening: 5_000, inflow: 1_400, outflow: 1_600, interest: 0, balance: 4_800 },
      { id: 'b', opening: 0, inflow: 700, outflow: 175, interest: 0, balance: 525 },
      { id: 'c', opening: 0, inflow: 875, outflow: 0, interest: 0, balance: 875 },
    ],
  }]);
  assert.deepEqual(board, original);

  board.transfers.reverse();
  assert.equal(simulateBoard(board, 1)[0].nodes[2].balance, 875);
});

test('evaluates each edge once in cyclic graphs and rounds percentage transfers to cents', () => {
  const board = {
    nodes: [node('a', { monthlyInCents: 5 }), node('b')],
    transfers: [
      transfer('ab', 'a', 'b', { mode: 'percent', percent: 50 }),
      transfer('ba', 'b', 'a', { mode: 'percent', percent: 50 }),
    ],
  };

  assert.deepEqual(simulateBoard(board, 2).map(({ nodes }) => nodes.map(({ balance }) => balance)), [
    [4, 1],
    [8, 2],
  ]);
});

test('rounds a half-cent transfer up when the percentage has a repeating binary representation', () => {
  const [month] = simulateBoard({
    nodes: [node('a', { monthlyInCents: 50 }), node('b')],
    transfers: [transfer('ab', 'a', 'b', { mode: 'percent', percent: 29 })],
  }, 1);

  assert.equal(month.nodes[1].inflow, 15);
});

test('compounds at the equivalent monthly rate and carries each closing balance forward', () => {
  const simulation = simulateBoard({
    nodes: [node('savings', { openingCents: 100_000, annualRate: 2 })],
    transfers: [],
  }, 12);

  assert.deepEqual(simulation[0].nodes[0], {
    id: 'savings', opening: 100_000, inflow: 0, outflow: 0, interest: 165, balance: 100_165,
  });
  assert.equal(simulation[1].nodes[0].opening, 100_165);
  assert.equal(simulation[11].nodes[0].balance, 102_000);
});

test('applies signed rates only to a positive closing balance after flows', () => {
  const [month] = simulateBoard({
    nodes: [
      node('debt', { openingCents: 1_000, monthlyOutCents: 500, annualRate: 2 }),
      node('covered', { openingCents: -1_000, monthlyInCents: 3_000, annualRate: 2 }),
      node('loss', { openingCents: 123, annualRate: -100 }),
    ],
    transfers: [transfer('payout', 'debt', 'covered')],
  }, 1);

  assert.deepEqual(month.nodes.map(({ balance, interest }) => [balance, interest]), [
    [-500, 0],
    [3_005, 5],
    [0, -123],
  ]);
});

test('applies monthly, annual and one-time transfers in their respective periods', () => {
  const periods = simulateBoard({
    nodes: [node('a'), node('b')],
    transfers: [
      transfer('monthly', 'a', 'b', { amountCents: 100 }),
      transfer('annual', 'a', 'b', { amountCents: 1_000, frequency: 'annual' }),
      transfer('once', 'a', 'b', { amountCents: 10_000, frequency: 'once' }),
    ],
  }, 14);

  assert.deepEqual(periods.map(({ nodes }) => nodes[1].inflow), [
    11_100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 1_100, 100,
  ]);
  assert.equal(periods[12].month, 13);
  assert.equal(periods[13].nodes[0].balance, -13_400);
});

test('rejects invalid limits and malformed graphs', () => {
  const empty = { nodes: [], transfers: [] };
  assert.deepEqual(simulateBoard(empty, 1), [{ month: 1, nodes: [] }]);
  assert.equal(simulateBoard(empty, 120).length, 120);
  for (const months of [0, 121, 1.5, '2']) {
    assert.throws(() => simulateBoard(empty, months), /mesi/);
  }

  assert.throws(() => simulateBoard({ nodes: [], transfers: [transfer('ab', 'a', 'b')] }, 1), /nodi esistenti/);
  assert.throws(() => simulateBoard({ nodes: [node('a'), node('a')], transfers: [] }, 1), /duplicato/);
  assert.throws(() => simulateBoard({ nodes: [node('a', { monthlyInCents: 1_000_000_000 })], transfers: [] }, 1), /intervallo/);
  assert.throws(() => simulateBoard({ nodes: [node('a', { annualRate: -101 })], transfers: [] }, 1), /intervallo/);

  const a = node('a');
  for (const overrides of [
    { mode: 'percent', percent: 101 },
    { mode: 'fixed', amountCents: 1.5 },
    { mode: 'unknown' },
    { frequency: 'unknown' },
  ]) {
    const edge = transfer('aa', 'a', 'a', overrides);
    assert.throws(() => simulateBoard({ nodes: [a], transfers: [edge] }, 1), RangeError);
  }
});

test('keeps large cyclic flow totals precise after automatic ordering', () => {
  const board = {
    nodes: [node('a', { monthlyInCents: 999_999_999 }), node('b')],
    transfers: Array.from({ length: 50 }, (_, index) => {
      const [from, to] = index % 2 === 0 ? ['a', 'b'] : ['b', 'a'];
      return transfer(String(index), from, to, { mode: 'percent', percent: 100 });
    }),
  };

  const [period] = simulateBoard(board, 1);
  assert.ok(period.nodes.every(({ inflow, outflow, balance }) =>
    [inflow, outflow, balance].every(Number.isSafeInteger)));
});

test('keeps layout and display data out of financial results and conserves account transfers', () => {
  const board = {
    nodes: [node('a', { openingCents: 100_000 }), node('b', { openingCents: 10_000 })],
    transfers: [transfer('ab', 'a', 'b', { amountCents: 20_000 })],
  };
  const moved = { ...board, nodes: board.nodes.map((value) => ({ ...value, x: 320, y: 40, provider: 'Esempio' })) };
  const [period] = simulateBoard(board, 1, '2027-01');
  assert.deepEqual(simulateBoard(moved, 1, '2027-01'), [period]);
  assert.deepEqual(period.nodes.map(({ balance }) => balance), [80_000, 30_000]);
});

test('orders dated flows within a month and records their effects without duplicating them', () => {
  const [month] = simulateBoard({
    nodes: [node('a', { openingCents: 100_000 }), node('income'), node('expense')],
    transfers: [
      transfer('credit', 'income', 'a', { amountCents: 50_000, schedule: { frequency: 'once', startDate: '2027-01-20' } }),
      transfer('debit', 'a', 'expense', { amountCents: 20_000, schedule: { frequency: 'once', startDate: '2027-01-10' } }),
    ],
  }, 1, '2027-01');
  assert.deepEqual(month.timeline.map(({ day, id, fromBalance, toBalance }) => [day, id, fromBalance, toBalance]), [
    [10, 'debit', 80_000, 20_000],
    [20, 'credit', -50_000, 130_000],
  ]);
  assert.equal(month.nodes[0].balance, 130_000);
});

test('clamps short months, restores the anchor day, and honors inclusive end dates and exceptions', () => {
  const board = {
    nodes: [node('a', { monthlyOutCents: 100, schedule: {
      frequency: 'monthly', startDate: '2028-01-31', endDate: '2028-04-30', excludedDates: ['2028-02-29'],
    } })],
    transfers: [],
  };
  const forecast = simulateBoard(board, 5, '2028-01');
  assert.deepEqual(forecast.map(({ timeline }) => timeline[0]?.day ?? null), [31, null, 31, 30, null]);
  const leapDay = structuredClone(board);
  leapDay.nodes[0].schedule.excludedDates = [];
  assert.equal(simulateBoard(leapDay, 2, '2028-01')[1].timeline[0].day, 29);
});

test('projects whole annual credits and explicit installments over 24 months in exact cents', () => {
  const schedule = { frequency: 'annual', startDate: '2027-03-05' };
  const amount = 1_200_005;
  const board = { nodes: [
    node('whole', { monthlyInCents: amount, schedule }),
    node('parts', { monthlyInCents: amount, schedule: { ...schedule, annualDistribution: 'installments' } }),
  ], transfers: [] };
  const forecast = simulateBoard(board, 24, '2027-03');
  assert.equal(forecast[0].nodes[0].balance, amount);
  assert.equal(forecast[0].nodes[1].balance, 100_001);
  assert.deepEqual(forecast[11].nodes.map(({ balance }) => balance), [amount, amount]);
  assert.deepEqual(forecast[23].nodes.map(({ balance }) => balance), [amount * 2, amount * 2]);
});

test('runs one-time and interval rules on anchored dates and rejects impossible schedules', () => {
  const makeBoard = (schedule) => ({ nodes: [node('a', { monthlyOutCents: 500, schedule })], transfers: [] });
  const once = simulateBoard(makeBoard({ frequency: 'once', startDate: '2027-02-12' }), 3, '2027-01');
  assert.deepEqual(once.map(({ nodes }) => nodes[0].balance), [0, -500, -500]);
  const interval = simulateBoard(makeBoard({
    frequency: 'interval', intervalMonths: 2, occurrences: 2, startDate: '2027-01-15',
  }), 6, '2027-01');
  assert.deepEqual(interval.map(({ nodes }) => nodes[0].outflow), [500, 0, 500, 0, 0, 0]);
  assert.throws(() => simulateBoard(makeBoard({ frequency: 'once', startDate: '2027-02-29' }), 1), /Giorno/);
});

test('orders table nodes by graph relationships regardless of their board coordinates', () => {
  const board = {
    nodes: [node('expense', { x: 100 }), node('account', { x: 20 }), node('income', { x: 800 })],
    transfers: [transfer('out', 'account', 'expense'), transfer('in', 'income', 'account')],
  };
  assert.deepEqual([...flowOrder(board).keys()], ['income', 'account', 'expense']);
  const [period] = simulateBoard(board, 1, '2027-01');
  assert.deepEqual(period.timeline.map(({ id }) => id), ['in', 'out']);
  board.transfers.push(transfer('cycle', 'expense', 'account'));
  assert.deepEqual([...flowOrder(board).keys()], [...flowOrder(structuredClone(board)).keys()]);
});
