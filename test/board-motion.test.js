import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoardMotionMarkers } from '../public/board-motion.js';

test('consumes pending node and transfer markers only once', () => {
  const markers = createBoardMotionMarkers();
  markers.mark({ nodes: ['new-node'], transfers: ['new-transfer'] });

  assert.equal(markers.consumeNode('new-node'), true);
  assert.equal(markers.consumeNode('new-node'), false);
  assert.equal(markers.consumeNode('existing-node'), false);
  assert.equal(markers.consumeTransfer('new-transfer'), true);
  assert.equal(markers.consumeTransfer('new-transfer'), false);
  assert.equal(markers.consumeTransfer('existing-transfer'), false);
});

test('clears markers for entities rejected by a board commit', () => {
  const markers = createBoardMotionMarkers();
  markers.mark({ nodes: ['rejected-node'], transfers: ['rejected-transfer'] });

  markers.clear({ nodes: ['rejected-node'], transfers: ['rejected-transfer'] });

  assert.equal(markers.consumeNode('rejected-node'), false);
  assert.equal(markers.consumeTransfer('rejected-transfer'), false);
});
