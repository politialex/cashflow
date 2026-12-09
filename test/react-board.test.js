import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { moveNodes, nodeSelection } from '../src/board-geometry.js';
import { EditError, applyQuickEdit } from '../src/quick-edit.js';

test('the page loads the React bundle instead of the vanilla controller', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /public\/cashflow\.js/);
  assert.doesNotMatch(html, /public\/app\.js/);
});

test('keyboard movement snaps a node by one grid step', () => {
  const nodes = [{ id: 'a', type: 'bank', x: 40, y: 40 }];
  const moved = moveNodes(nodes, nodeSelection(['a']), 20, 0);
  assert.equal(moved[0].x, 60);
  assert.equal(moved[0].y, 40);
  assert.equal(moveNodes(nodes, nodeSelection(['a']), 0, 0), nodes);
});

test('the quick editor rejects a position outside the board', () => {
  const board = {
    nodes: [{
      id: 'a', type: 'bank', name: 'Conto', x: 40, y: 40, openingCents: 0,
      monthlyInCents: 0, monthlyOutCents: 0, annualRate: 0,
    }],
    transfers: [],
  };
  const fields = {
    'quick-name': 'Conto', 'quick-provider': '', 'quick-type': 'bank',
    'quick-opening': '0,00', 'quick-observed-date': '', 'quick-observed-balance': '',
    'quick-observed-movements': '', 'quick-position-x': '99999', 'quick-position-y': '40',
    'quick-flow': '+0,00', 'quick-rate': '0', 'quick-share-enabled': false,
    'quick-schedule': '', 'quick-schedule-start': '', 'quick-schedule-interval': '2',
  };
  assert.throws(() => applyQuickEdit(board, { kind: 'node', id: 'a' }, fields), (error) => {
    assert.ok(error instanceof EditError);
    assert.equal(error.field, 'quick-position-x');
    assert.equal(error.section, 'position');
    return true;
  });
});
