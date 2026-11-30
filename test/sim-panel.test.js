import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPanelHeight, resizeByKey, panelReducer, panelSummary, initialPanel } from '../public/sim-panel.js';

test('height defaults to 40% and clamps between 25% and 70% of the viewport', () => {
  assert.equal(initialPanel(1000).height, 400);
  assert.equal(clampPanelHeight(100, 1000), 250);
  assert.equal(clampPanelHeight(900, 1000), 700);
  assert.equal(clampPanelHeight(512.4, 1000), 512);
});

test('keyboard resize: arrows step 5%, Page 10%, Home/End to limits, clamped', () => {
  assert.equal(resizeByKey('ArrowUp', 400, 1000), 450);
  assert.equal(resizeByKey('ArrowDown', 400, 1000), 350);
  assert.equal(resizeByKey('PageUp', 650, 1000), 700);
  assert.equal(resizeByKey('Home', 400, 1000), 250);
  assert.equal(resizeByKey('End', 400, 1000), 700);
  assert.equal(resizeByKey('ArrowDown', 260, 1000), 250);
  assert.equal(resizeByKey('a', 400, 1000), null);
});

test('open expands, Esc collapses without closing, close hides', () => {
  let state = { open: false, collapsed: false };
  state = panelReducer(state, 'open');
  assert.deepEqual(state, { open: true, collapsed: false });
  state = panelReducer(state, 'escape');
  assert.deepEqual(state, { open: true, collapsed: true });
  state = panelReducer(state, 'escape');
  assert.deepEqual(state, { open: true, collapsed: true });
  state = panelReducer(state, 'toggle');
  assert.deepEqual(state, { open: true, collapsed: false });
  state = panelReducer(state, 'close');
  assert.deepEqual(state, { open: false, collapsed: false });
  assert.deepEqual(panelReducer({ open: false, collapsed: false }, 'escape'), { open: false, collapsed: false });
});

test('summary follows the latest simulation (live update)', () => {
  const isAccount = (node) => node.type !== 'source' && node.type !== 'expense';
  const nodes = [{ id: 'a', type: 'bank' }, { id: 's', type: 'source' }];
  const periods = (balance) => [
    { nodes: [{ id: 'a', balance: 0 }, { id: 's', balance: 0 }] },
    { nodes: [{ id: 'a', balance }, { id: 's', balance: 999 }] },
  ];
  assert.deepEqual(panelSummary(periods(100), nodes, isAccount), { months: 2, finalBalance: 100 });
  assert.deepEqual(panelSummary(periods(250), nodes, isAccount), { months: 2, finalBalance: 250 });
  assert.deepEqual(panelSummary([], nodes, isAccount), { months: 0, finalBalance: 0 });
});
