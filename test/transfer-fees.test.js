import assert from 'node:assert/strict';
import test from 'node:test';
import { simulateBoard } from '../public/board-model.js';
import { createBoardBackup, readBoardBackup } from '../public/board-storage.js';
import { describeProjection } from '../src/board-view.js';
import { makeNode, makeTransfer } from '../src/board-geometry.js';
import { applyQuickEdit, editorDraft } from '../src/quick-edit.js';

function setup() {
  const payer = { ...makeNode('bank', 20, 20), name: 'Paga', openingCents: 50000 };
  const receiver = { ...makeNode('bank', 240, 20), name: 'Riceve' };
  const transfer = { ...makeTransfer(payer, receiver), amountCents: 10000,
    schedule: { frequency: 'monthly', startDate: '2026-12-10', excludedDates: ['2027-01-10'] },
  };
  return { nodes: [payer, receiver], transfers: [transfer] };
}

test('commission debits only the originating account on actual payments and is separately visible', () => {
  const original = setup();
  const [transfer] = original.transfers;
  const board = { ...original, transfers: [{ ...transfer, feeCents: 125 }] };
  const periods = simulateBoard(board, 2, '2026-12');
  assert.deepEqual(periods[0].nodes.map(node => node.balance), [39875, 10000]);
  assert.deepEqual(periods[1].nodes.map(node => node.balance), [39875, 10000]);
  assert.deepEqual(periods[0].timeline.map(event => [event.day, event.amount, event.feeCents]), [[10, 10000, 125]]);
  assert.deepEqual(describeProjection(board, periods, 1).movements.map(row => [row.from, row.to, row.amount, row.label]),
    [['Paga', 'Riceve', 10000, ''], ['Paga', 'Esterno', 125, 'Commissione']]);
  assert.deepEqual(simulateBoard(original, 1, '2026-12')[0].nodes.map(node => node.balance), [40000, 10000]);
  const imported = readBoardBackup(JSON.parse(JSON.stringify(createBoardBackup(board))), input => {
    simulateBoard(input, 2, '2026-12');
    return input;
  });
  assert.equal(imported.transfers[0].feeCents, 125);
});

test('editing or removing an optional fee preserves legacy recurrence and amount overrides', () => {
  const board = setup();
  board.transfers[0].amountOverrides = { '2026-12-10': 0 };
  const target = { kind: 'transfer', id: board.transfers[0].id };
  const fields = editorDraft(board, target).fields;
  const result = applyQuickEdit(board, target, { ...fields, 'quick-transfer-fee': '1,25' }).board;
  assert.equal(result.transfers[0].feeCents, 125);
  assert.equal(result.transfers[0].schedule, board.transfers[0].schedule);
  assert.equal(result.transfers[0].amountOverrides, board.transfers[0].amountOverrides);
  assert.deepEqual(simulateBoard(result, 1, '2026-12')[0].nodes.map(node => node.balance), [50000, 0]);
  const reset = applyQuickEdit(result, target, fields).board;
  assert.deepEqual(reset, board);
});

test('reject invalid fees and fees attached to non-account links', () => {
  const board = setup();
  const target = { kind: 'transfer', id: board.transfers[0].id };
  assert.throws(() => applyQuickEdit(board, target, { ...editorDraft(board, target).fields, 'quick-transfer-fee': '-1' }), /Commissione/);
  const expense = { ...board.nodes[1], type: 'expense' };
  assert.throws(() => simulateBoard({ nodes: [board.nodes[0], expense], transfers: [{ ...board.transfers[0], feeCents: 125 }] }, 1), /trasferimenti tra conti/);
});

test('a fixed zero account link has no effect on simulation, timeline, fee or transfer order', () => {
  const payer = { ...makeNode('bank', 20, 20), id: 'payer', openingCents: 50000, monthlyInCents: 10000 };
  const middle = { ...makeNode('bank', 220, 20), id: 'middle' };
  const receiver = { ...makeNode('bank', 420, 20), id: 'receiver' };
  const links = [
    { ...makeTransfer(payer, middle), amountCents: 10000 },
    { ...makeTransfer(middle, receiver), mode: 'percent', percent: 100 },
  ];
  // This inactive return link would otherwise introduce a cycle in which
  // the percentage transfer runs before its funding transfer.
  const zero = { ...makeTransfer(receiver, payer), amountCents: 0, feeCents: 125 };
  const board = { nodes: [middle, receiver, payer], transfers: links };
  const without = simulateBoard(board, 2, '2026-12');
  const withZero = { ...board, transfers: [...links, zero] };
  assert.deepEqual(simulateBoard(withZero, 2, '2026-12'), without);
  const stored = readBoardBackup(JSON.parse(JSON.stringify(createBoardBackup(withZero))), (value) => value);
  assert.deepEqual(stored.transfers.at(-1), zero);
  const target = { kind: 'transfer', id: zero.id };
  const fields = editorDraft(withZero, target).fields;
  const edited = applyQuickEdit(withZero, target, { ...fields, 'quick-transfer-value': '1,00' }).board;
  const reset = applyQuickEdit(edited, target, fields).board;
  assert.equal(edited.transfers.at(-1).amountCents, 100);
  assert.deepEqual(reset, withZero);
  assert.throws(() => applyQuickEdit(edited, target, { ...fields, 'quick-transfer-value': '-1' }), /compreso tra 0/);
  const active = { ...zero, schedule: { frequency: 'monthly', startDate: '2026-12-10' }, amountOverrides: { '2026-12-10': 500 } };
  const result = simulateBoard({ ...board, transfers: [...links, active] }, 1, '2026-12');
  assert.equal(result[0].timeline.find((event) => event.id === zero.id)?.feeCents, 125);
});
