import assert from 'node:assert/strict';
import test from 'node:test';
import { simulateBoard } from '../public/board-model.js';
import { canConnect } from '../src/board-geometry.js';
import { describeEdges, describeProjection } from '../src/board-view.js';
import { applyQuickEdit, editorDraft } from '../src/quick-edit.js';

function boardFixture() {
  const account = (id, x, openingCents = 0, type = 'bank') =>
    ({ id, type, name: id, x, y: 120, openingCents, monthlyInCents: 0, monthlyOutCents: 0, annualRate: 0 });
  const monthly = (id, label, amountCents, day) => ({
    id, from: 'Personale', to: 'Cointestato', mode: 'fixed', percent: 0, frequency: 'monthly', label, amountCents,
    schedule: { frequency: 'monthly', startDate: '2027-01-' + day },
  });
  return {
    nodes: [account('Personale', 120, 100000), account('Cointestato', 600), account('Spesa', 850, 0, 'expense')],
    transfers: [monthly('first', 'Quota mutuo', 30000, '05'), monthly('second', 'Quota bollette', 10000, '17')],
  };
}

test('repeated links represent independent account transfers, not repeated expense nodes', () => {
  const board = boardFixture();
  assert.ok(canConnect(board, 'Personale', 'Cointestato'));
  assert.ok(!canConnect(board, 'Personale', 'Personale'));
  const tied = { ...board, transfers: [...board.transfers, { id: 'expense', from: 'Cointestato', to: 'Spesa' }] };
  assert.ok(!canConnect(tied, 'Cointestato', 'Spesa'));
  assert.ok(canConnect(tied, 'Cointestato', 'Spesa', 'expense'));
});

test('parallel transfers keep their dates and balances, with a different selectable curve for each', () => {
  const board = boardFixture();
  const result = simulateBoard(board, 2, '2027-01');
  assert.deepEqual(result[0].timeline.filter(({ kind }) => kind === 'transfer')
    .map(({ id, day, amount }) => [id, day, amount]), [['first', 5, 30000], ['second', 17, 10000]]);
  assert.deepEqual(result[0].nodes.slice(0, 2).map(({ balance }) => balance), [60000, 40000]);
  assert.deepEqual(result[1].nodes.slice(0, 2).map(({ balance }) => balance), [20000, 80000]);
  const { edges } = describeEdges({ board, month: result[0], money: String, selection: { kind: 'transfer', id: 'second' } });
  assert.equal(new Set(edges.map(edge => edge.hitPath)).size, 2);
  assert.equal(new Set(edges.map(edge => edge.arrowPoints)).size, 2);
  assert.ok(Math.abs(edges[0].label.y - edges[1].label.y) >= 40);
  assert.deepEqual(edges.map(edge => [edge.caption, edge.selected]), [['Quota mutuo', false], ['Quota bollette', true]]);
  assert.ok(edges[1].name.includes('Quota bollette'));
  assert.deepEqual(describeProjection(board, result, 1).movements.map(({ label, amount }) => [label, amount]), [['Quota mutuo', 30000], ['Quota bollette', 10000]]);
});

test('the editor edits a parallel rule by its own ID and accepts unnamed legacy transfers', () => {
  const board = boardFixture();
  const target = { kind: 'transfer', id: 'second' };
  const draft = editorDraft(board, target);
  const updated = applyQuickEdit(board, target, { ...draft.fields, 'quick-transfer-label': ' Spese casa ', 'quick-transfer-value': '125,00' });
  assert.equal(updated.board.transfers[0].label, 'Quota mutuo');
  assert.equal(updated.board.transfers[1].label, 'Spese casa');
  assert.equal(updated.board.transfers[1].amountCents, 12500);
  delete board.transfers[1].label;
  assert.equal(editorDraft(board, target).fields['quick-transfer-label'], '');
  assert.equal(applyQuickEdit(board, target, editorDraft(board, target).fields).unchanged, true);
});
