import test from 'node:test';
import assert from 'node:assert/strict';
import {
  placePopover, shouldCloseOnOutside, validateScenarioName, describeRestore, isCurrencyDirty,
} from '../public/anchored-popover.js';

const viewport = { width: 1600, height: 1000 };
const size = { width: 300, height: 200 };

test('bottom-start sits 8px under the anchor, aligned to its left edge', () => {
  const anchor = { left: 500, top: 10, right: 532, bottom: 42 };
  assert.deepEqual(placePopover(anchor, size, viewport, 'bottom-start'), { left: 500, top: 50, docked: false });
});

test('right-start sits 8px right of the anchor, aligned to its top edge', () => {
  const anchor = { left: 8, top: 300, right: 50, bottom: 342 };
  assert.deepEqual(placePopover(anchor, size, viewport, 'right-start'), { left: 58, top: 300, docked: false });
});

test('repositions inside the viewport when it would overflow', () => {
  const nearRight = { left: 1500, top: 10, right: 1532, bottom: 42 };
  assert.equal(placePopover(nearRight, size, viewport, 'bottom-start').left, 1600 - 300 - 8);
  const nearBottom = { left: 500, top: 900, right: 532, bottom: 932 };
  assert.equal(placePopover(nearBottom, size, viewport, 'bottom-start').top, 900 - 8 - 200);
  const lowRight = { left: 8, top: 950, right: 50, bottom: 992 };
  assert.equal(placePopover(lowRight, size, viewport, 'right-start').top, 1000 - 200 - 8);
  const rightEdge = { left: 1500, top: 300, right: 1542, bottom: 342 };
  assert.equal(placePopover(rightEdge, size, viewport, 'right-start').left, 1500 - 8 - 300);
});

test('docks to the bottom below 600px', () => {
  const anchor = { left: 10, top: 10, right: 40, bottom: 40 };
  assert.deepEqual(placePopover(anchor, size, { width: 599, height: 800 }, 'bottom-start'), { docked: true });
});

test('click outside closes only when clean and not locked', () => {
  assert.equal(shouldCloseOnOutside({ dirty: false, locked: false }), true);
  assert.equal(shouldCloseOnOutside({ dirty: true, locked: false }), false);
  assert.equal(shouldCloseOnOutside({ dirty: false, locked: true }), false);
});

test('scenario name must not be blank', () => {
  assert.equal(validateScenarioName('   '), 'Inserisci il nome dello scenario.');
  assert.equal(validateScenarioName(' Casa '), '');
});

test('restore confirmation names the file and the node count', () => {
  assert.equal(
    describeRestore('backup.json', 7),
    'La board corrente sarà sostituita da «backup.json» (7 nodi). Le modifiche non salvate in un backup andranno perse.',
  );
  assert.match(describeRestore('a.json', 1), /\(1 nodo\)/);
});

test('currency form is dirty only when currency or rate changed', () => {
  const initial = { code: 'EUR', rate: '' };
  assert.equal(isCurrencyDirty(initial, { code: 'EUR', rate: '' }), false);
  assert.equal(isCurrencyDirty(initial, { code: 'USD', rate: '' }), true);
  assert.equal(isCurrencyDirty({ code: 'USD', rate: '1,1' }, { code: 'USD', rate: '1,2' }), true);
});
