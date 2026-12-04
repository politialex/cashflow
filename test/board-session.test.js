import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoardSession } from '../public/board-session.js';

function setup() {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  globalThis.localStorage = storage;
  globalThis.sessionStorage = storage;
  const session = createBoardSession();
  const errors = [];
  const initialize = () => session.initialize({
    validate: (board) => {
      if (!Array.isArray(board?.nodes) || !Array.isArray(board?.transfers)) throw new Error('Board non valida');
      return board;
    },
    onError: (error) => errors.push(error.message),
  });
  return { session, initialize, errors };
}

test('publishes scenario identity only after persistence and retains independent boards on reload', async () => {
  const { session, initialize } = setup();
  await initialize();
  const primary = session.getScenarios().activeId;
  const original = { nodes: [{ id: 'a', x: 10, y: 20 }], transfers: [] };
  session.board = original;
  await session.save(session.board);
  session.selected = { kind: 'node', id: 'a' };
  const transaction = session.runScenario((storage) => storage.createScenario('Variante'), true);
  assert.equal(session.getScenarios().activeId, primary);
  await transaction;
  assert.equal(session.getScenarios().scenarios.at(-1).name, 'Variante');
  assert.equal(session.selected, null);
  assert.deepEqual(session.board.nodes, []);
  await initialize();
  await session.runScenario((storage) => storage.activateScenario(primary), true);
  assert.deepEqual(session.board, original);
});

test('exposes save status and commits a restore only after validation and persistence', async () => {
  const { session, initialize, errors } = setup();
  await initialize();
  const statuses = [];
  const unsubscribe = session.subscribe(() => statuses.push(session.getSaveStatus()));
  const backup = session.createBackup();
  assert.throws(() => session.readBackup({ ...backup, schemaVersion: 999 }));
  assert.equal(await session.restoreBackup({ nodes: null, transfers: [] }), false);
  assert.equal(errors.length, 1);
  assert.deepEqual(session.board, backup.board);
  assert.equal(await session.restoreBackup(session.readBackup(backup)), true);
  assert.ok(statuses.includes('Salvataggio…'));
  assert.ok(statuses.includes('Salvataggio non riuscito'));
  assert.equal(statuses.at(-1), 'Salvato nel browser');
  unsubscribe();
  const before = statuses.length;
  session.selected = { kind: 'node', id: 'a' };
  assert.equal(statuses.length, before);
});

test('reads and writes the existing session privacy preference', () => {
  const { session } = setup();
  session.loadPrivacy();
  assert.equal(session.getPrivacy(), false);
  session.togglePrivacy();
  const reopened = createBoardSession();
  reopened.loadPrivacy();
  assert.equal(reopened.getPrivacy(), true);
});
