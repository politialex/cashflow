import assert from 'node:assert/strict';
import test from 'node:test';
import { baseBoardMonth, canvasProjectionState } from '../src/board-view.js';
import { simulateBoard } from '../public/board-model.js';
import { createBoardBackup } from '../public/board-storage.js';

test('annual equivalent is display-only and leaves the dated forecast and backup intact', () => {
  const base = { openingCents: 0, annualRate: 0, monthlyInCents: 0, monthlyOutCents: 0 };
  const schedule = { frequency: 'annual', startDate: '2031-08-17' };
  const board = {
    nodes: [
      { ...base, id: 'account', type: 'bank', openingCents: 40000 },
      { ...base, id: 'cost', type: 'expense', monthlyOutCents: 10001, schedule },
    ],
    transfers: [{ id: 'link', from: 'account', to: 'cost', mode: 'fixed', frequency: 'monthly', amountCents: 10001, schedule }],
  };
  const backup = JSON.stringify(createBoardBackup(board));
  assert.equal(baseBoardMonth(board, '2031-08').nodes[0].balance, 39167);
  assert.equal(baseBoardMonth(board, '2031-09').nodes[0].balance, 39167);
  assert.equal(simulateBoard(board, 1, '2031-08')[0].nodes[0].balance, 29999);
  assert.equal(JSON.stringify(createBoardBackup(board)), backup);
  const once = { ...schedule, frequency: 'once' };
  board.nodes[1].schedule = once;
  board.transfers[0].schedule = once;
  assert.equal(baseBoardMonth(board, '2031-08').nodes[0].balance, 29999);
  assert.equal(baseBoardMonth(board, '2031-09').nodes[0].balance, 40000);
});

test('canvas advances from the current balance without counting December twice', () => {
  const board = {
    nodes: [{ id: 'account', type: 'bank', openingCents: 40000, annualRate: 0, monthlyInCents: 1200, monthlyOutCents: 200 }],
    transfers: [],
  };
  const start = '2026-12';
  const current = baseBoardMonth(board, start).nodes[0].balance;
  assert.equal(current, 41000);
  for (const [target, steps] of [['2026-12', 0], ['2028-01', 13], ['2030-03', 39]]) {
    const { projection } = canvasProjectionState(board, { open: true, start, targets: [target], index: 0 });
    assert.equal(projection.date, target);
    assert.equal(projection.nodes[0].balance, current + steps * 1000);
  }
});
