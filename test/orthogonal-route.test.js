import assert from 'node:assert/strict';
import test from 'node:test';
import { describeEdges } from '../src/board-view.js';
import { renderRoute, shortestRoute } from '../src/orthogonal-route.js';

const at = (x, y, side) => ({ point: { x, y }, side });

test('all four sides can be used without changing the direction of a transfer', () => {
  for (const [x, y, fromSide, toSide] of [
    [424, 220, 'right', 'left'], [56, 220, 'left', 'right'],
    [240, 120, 'top', 'bottom'], [240, 320, 'bottom', 'top'],
  ]) {
    const node = (id, x, y) => ({ id, x, y, type: 'bank', name: id });
    const [from, to] = [node('from', 240, 220), node('to', x, y)];
    const { edges: [edge] } = describeEdges({
      board: { nodes: [from, to], transfers: [{ id: 'one', from: 'from', to: 'to', mode: 'fixed', amountCents: 100 }] },
      month: { nodes: [] }, money: String,
    });
    assert.deepEqual([edge.from, edge.to, edge.fromSide, edge.toSide], ['from', 'to', fromSide, toSide]);
    assert.match(edge.hitPath, /^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/);
  }
});

test('16-unit gap is straight and has no minimum-length spur', () => {
  const route = shortestRoute([at(0, 0, 'bottom')], [at(0, 16, 'top')], []);
  assert.equal(route.length, 16);
  assert.equal(renderRoute(route, []).hitPath, 'M 0 0 L 0 16');
});

test('uses the nearer of two detours and rounds all elbows', () => {
  const boxes = [{ left: 40, right: 60, top: -10, bottom: 26 }];
  const route = shortestRoute([at(0, 0, 'right'), at(0, 0, 'top')], [at(100, 0, 'left'), at(100, 0, 'top')], boxes);
  assert.equal(route.length, 124);
  assert.deepEqual(route.points, [{ x: 0, y: 0 }, { x: 0, y: -12 }, { x: 100, y: -12 }, { x: 100, y: 0 }]);
  assert.equal(renderRoute(route, boxes).hitPath.match(/ Q /g).length, 2);
});

test('short diagonals use a small rounded elbow', () => {
  const route = shortestRoute([at(10, 10, 'right')], [at(13, 13, 'top')], []);
  assert.equal(route.length, 6);
  assert.equal(renderRoute(route, []).hitPath, 'M 10 10 L 11.5 10 Q 13 10 13 11.5 L 13 13');
});

test('roomy elbows start after a lead and never add length', () => {
  const route = shortestRoute([at(0, 0, 'right')], [at(100, 40, 'left')], []);
  assert.equal(route.length, 140);
  assert.ok(route.points[1].x >= 24);
  assert.ok(100 - route.points.at(-2).x >= 24);
  const match = renderRoute(route, []).hitPath.match(/^M 0 0 L ([\d.]+) 0 Q /);
  assert.ok(match && Number(match[1]) >= 15);
});

test('a nearby card reduces the lead instead of creating a loop', () => {
  const route = shortestRoute([at(0, 0, 'right')], [at(0, 28, 'right')],
    [{ left: 7, right: 100, top: -50, bottom: 60 }]);
  assert.ok(route.points[1].x < 7);
  assert.equal(route.points[1].x, 2);
  assert.equal(route.length, 32);
});

test('a same-face turn can add a bounded lead instead of bending at the card', () => {
  const route = shortestRoute([at(0, 0, 'right')], [at(0, 50, 'right')], []);
  assert.equal(route.points[1].x, 16);
  assert.equal(route.length, 82);
});
