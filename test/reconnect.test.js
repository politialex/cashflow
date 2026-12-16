import test from 'node:test';
import assert from 'node:assert/strict';
import { canReconnect, makeDemoBoard } from '../src/board-geometry.js';
import { applyQuickEdit, editorDraft } from '../src/quick-edit.js';

test('endpoint changes preserve the complete payment rule and reject a self-loop', () => {
  const board = makeDemoBoard();
  const payment = board.transfers[2];
  const cash = board.nodes.find((node) => node.type === 'cash');
  Object.assign(payment, {
    label: 'Quota',
    schedule: { frequency: 'monthly', startDate: '2026-01-17', endDate: '2026-09-17', excludedDates: ['2026-02-17'] },
    amountOverrides: { '2026-04-17': 3456 },
  });
  const target = { kind: 'transfer', id: payment.id };
  const { fields } = editorDraft(board, target);
  for (const end of ['from', 'to']) {
    const next = applyQuickEdit(board, target, { ...fields, ['quick-transfer-' + end]: cash.id });
    assert.deepEqual(next.board.transfers[2], { ...payment, [end]: cash.id });
  }
  assert.throws(() => applyQuickEdit(board, target, { ...fields, 'quick-transfer-to': payment.from }), /conti diversi/);
});

test('a dated income can switch accounts without losing its owner or duplicating a flow', () => {
  const board = makeDemoBoard();
  const income = board.transfers[0];
  const source = board.nodes.find((node) => node.id === income.from);
  const cash = board.nodes.find((node) => node.type === 'cash');
  source.schedule = income.schedule = { frequency: 'monthly', startDate: '2026-01-17' };
  const target = { kind: 'transfer', id: income.id };
  const { fields } = editorDraft(board, target);
  const next = applyQuickEdit(board, target, { ...fields, 'quick-transfer-to': cash.id });
  assert.deepEqual(next.board.transfers[0], { ...income, to: cash.id });
  assert.equal(canReconnect(board, income, cash.id, income.to), false);
  board.transfers.push({ ...income, id: 'existing', to: cash.id });
  assert.equal(canReconnect(board, income, income.from, cash.id), false);
});
