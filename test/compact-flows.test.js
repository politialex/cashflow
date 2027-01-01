import assert from 'node:assert/strict';
import test from 'node:test';
import { simulateBoard } from '../public/board-model.js';
import { createBoardBackup, readBoardBackup } from '../public/board-storage.js';
import { monthIndex, occurrence, readSchedule } from '../public/flow-calendar.js';
import { makeNode, makeTransfer } from '../src/board-geometry.js';
import { baseBoardMonth, describeCards } from '../src/board-view.js';
import { applyQuickEdit, editorDraft } from '../src/quick-edit.js';

function edit(board, patch) {
  const target = { kind: 'node', id: board.nodes[1].id };
  return applyQuickEdit(board, target, { ...editorDraft(board, target).fields, ...patch });
}

test('960 annual expense uses the simulation start, not today or the monthly equivalent', () => {
  const bank = makeNode('bank', 0, 0);
  const cost = makeNode('expense', 300, 0);
  const board = edit({ nodes: [bank, cost], transfers: [makeTransfer(bank, cost)] },
    { 'quick-flow': '960', 'quick-schedule': 'annual' }).board;
  const backup = JSON.stringify(createBoardBackup(board));
  const restored = readBoardBackup(JSON.parse(backup), (data) => { simulateBoard(data, 1); return data; });
  for (const start of ['2032-09', '2041-02']) {
    const first = monthIndex(start);
    const rule = readSchedule(restored.nodes[1].schedule, first);
    assert.equal(occurrence(rule, first - 1), null);
    const months = simulateBoard(restored, 24, start);
    assert.equal(months[0].nodes[0].opening, 0);
    for (const [i, month] of months.entries()) {
      assert.equal(month.nodes[0].outflow, i % 12 ? 0 : 96000);
      assert.equal(month.nodes[1].balance, 0);
    }
    assert.equal(months[23].nodes[0].balance, -192000);
    const month = baseBoardMonth(restored, start);
    assert.equal(month.nodes[0].balance, -8000);
    const cards = describeCards({ board: restored, month, money: (amount) => amount / 100 + '€' });
    assert.equal(cards[1].balance, '−960€/y');
    assert.equal(cards[0].balance, '-80€/m');
  }
  assert.equal(JSON.stringify(createBoardBackup(restored)), backup);
  const monthly = edit(restored, { 'quick-schedule': '' }).board;
  assert.equal(simulateBoard(monthly, 2, '2032-09')[1].nodes[0].balance, -192000);
});

test('saving or renaming a legacy flow preserves dates, shares, provider and transfer', () => {
  for (const cadence of [{ frequency: 'once' }, { frequency: 'interval', intervalMonths: 3 },
    { frequency: 'annual', annualDistribution: 'installments' }, { frequency: 'monthly' }]) {
    const bank = makeNode('bank', 0, 0);
    const cost = { ...makeNode('expense', 300, 0), provider: 'Demo', sharedExpense: { totalCents: 192000, participants: 2 },
      schedule: { ...cadence, startDate: '2032-09-17', excludedDates: ['2033-09-17'] } };
    const board = { nodes: [bank, cost], transfers: [makeTransfer(bank, cost)] };
    assert.equal(edit(board, {}).unchanged, true);
    const after = edit(board, { 'quick-name': 'Nuovo' }).board;
    assert.deepEqual(after, { ...board, nodes: [bank, { ...cost, name: 'Nuovo' }] });
    const months = simulateBoard(after, 12, '2032-09');
    if (cadence.annualDistribution) assert.ok(months.every((month) => month.nodes[0].outflow === 8000));
    if (cadence.frequency === 'once') {
      const cards = describeCards({ board, month: months[0], money: String });
      assert.doesNotMatch(cards[1].balance, /\/[my]/);
    }
  }
});

test('annual income starts in Simula and keeps its full amount on the card', () => {
  const bank = makeNode('bank', 0, 0);
  const income = makeNode('source', 300, 0);
  const board = edit({ nodes: [bank, income], transfers: [makeTransfer(income, bank)] },
    { 'quick-flow': '960', 'quick-schedule': 'annual' }).board;
  const month = baseBoardMonth(board, '2031-08');
  const cards = describeCards({ board, month, money: (amount) => amount / 100 + '€' });
  assert.equal(cards[1].balance, '+960€/y');
  assert.equal(cards[0].balance, '80€/m');
  const months = simulateBoard(board, 13, '2031-08');
  assert.equal(months[11].nodes[0].balance, 96000);
  assert.equal(months[12].nodes[0].balance, 192000);
});

test('all account types distinguish monthly availability, opening and projected balances', () => {
  const nodes = ['bank', 'cash', 'savings', 'investment', 'deposit', 'other'].map((type, i) => ({
    ...makeNode(type, 200 * i, 100), openingCents: 10000, monthlyInCents: 1200,
  }));
  nodes.push({ ...makeNode('bank', 0, 300), openingCents: 20000,
    balanceSnapshot: { date: '2030-02-04', balanceCents: 90000 } });
  const board = { nodes, transfers: [] };
  const month = baseBoardMonth(board, '2030-02');
  const props = { board, month, money: (amount) => amount / 100 + '€' };
  const cards = describeCards(props);
  assert.deepEqual(cards.slice(0, 5).map((card) => card.balance), Array(5).fill('112€/m'));
  assert.equal(cards[5].balance, '+12€/m');
  assert.equal(cards[6].balance, '200€');
  assert.equal(cards[6].caption, 'Saldo iniziale');
  const projected = describeCards({ ...props, projected: true });
  assert.equal(projected[0].balance, '112€');
  assert.equal(projected[0].caption, 'Proiezione · 2030-02');
});

test('an actual one-off or interval payment is dated, not a monthly amount', () => {
  for (const rule of [{ frequency: 'once' }, { frequency: 'interval', intervalMonths: 3 }]) {
    const bank = makeNode('bank', 0, 0);
    const expense = { ...makeNode('expense', 300, 0), schedule: { ...rule, startDate: '2031-03-05' } };
    const board = { nodes: [bank, expense], transfers: [makeTransfer(bank, expense)] };
    const month = baseBoardMonth(board, '2031-03');
    const cards = describeCards({ board, month, money: String });
    assert.equal(cards[0].balance, '-50000');
    assert.equal(cards[0].caption, 'Saldo · 2031-03');
    assert.equal(cards[1].caption, rule.frequency === 'once' ? 'Una tantum' : 'Ogni 3 mesi');
  }
});

test('renaming an account preserves gross flows through backup and simulation', () => {
  const account = { ...makeNode('deposit', 300, 0), openingCents: 20000, annualRate: 12,
    monthlyInCents: 3000, monthlyOutCents: 1000, provider: 'Demo' };
  const board = { nodes: [makeNode('bank', 0, 0), account], transfers: [] };
  const renamed = edit(board, { 'quick-name': 'Riserva' }).board;
  const restored = readBoardBackup(JSON.parse(JSON.stringify(createBoardBackup(renamed))), (data) => data);
  const month = simulateBoard(restored, 1, '2027-01')[0].nodes[1];
  assert.equal(month.balance, 22209);
  assert.deepEqual(restored.nodes[1], { ...account, name: 'Riserva' });
  assert.deepEqual([month.inflow, month.outflow], [3000, 1000]);
});

test('account metadata edits keep both amounts, intentional edits replace the net flow', () => {
  for (const type of ['bank', 'deposit', 'investment', 'cash', 'savings']) {
    const account = { ...makeNode(type, 300, 0), openingCents: 20000, annualRate: type === 'bank' ? 0 : 12,
      monthlyInCents: 1000, monthlyOutCents: 3000,
      schedule: { frequency: 'annual', anchor: 'simulation' },
      balanceSnapshot: { date: '2027-01-03', balanceCents: 20100 },
      observedMovements: [{ date: '2027-01-02', amountCents: 100, description: 'Verificato', id: 'demo' }] };
    const board = { nodes: [makeNode('bank', 0, 0), account], transfers: [] };
    const renamed = edit(board, { 'quick-name': 'Riserva' }).board;
    assert.deepEqual(renamed.nodes[1], { ...account, name: 'Riserva' });
    const month = simulateBoard(renamed, 1, '2027-01')[0].nodes[1];
    assert.deepEqual([month.inflow, month.outflow], [1000, 3000]);
    assert.deepEqual(edit(board, { 'quick-provider': 'Demo' }).board.nodes[1], { ...account, provider: 'Demo' });
    for (const [amount, monthlyInCents, monthlyOutCents] of [['+15', 1500, 0], ['-15', 0, 1500], ['0', 0, 0]]) {
      const updated = edit(board, { 'quick-flow': amount }).board.nodes[1];
      assert.deepEqual(updated, { ...account, monthlyInCents, monthlyOutCents });
    }
  }
});
