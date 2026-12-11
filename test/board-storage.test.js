import assert from 'node:assert/strict';
import test from 'node:test';
import { simulateBoard } from '../public/board-model.js';
import { createBoardBackup, openBoardStorage, readBoardBackup, readScenarioArchive } from '../public/board-storage.js';

const legacyKey = 'cashflow-studio.board.v1';
const archiveKey = 'cashflow-studio.saved-board';
const initialBoard = {
  nodes: [
    {
      id: 'bank', name: 'Conto prova', type: 'bank', x: 40, y: 80,
      openingCents: 5000, monthlyInCents: 300, monthlyOutCents: 100, annualRate: 0,
      schedule: { frequency: 'monthly', startDate: '2026-11-01' },
    },
    {
      id: 'saving', name: 'Deposito prova', type: 'deposit', x: 280, y: 80,
      openingCents: 1000, monthlyInCents: 0, monthlyOutCents: 0, annualRate: 0,
    },
  ],
  transfers: [
    { id: 'monthly-saving', from: 'bank', to: 'saving', mode: 'fixed', amountCents: 200, frequency: 'monthly' },
  ],
  notes: { example: true },
};

function validateBoard(board) {
  simulateBoard(board, 12);
  return board;
}

function setupLocalStorage(context, key = legacyKey, record = initialBoard) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const entries = new Map([[key, JSON.stringify(record)]]);
  const storage = {
    getItem: (name) => entries.get(name) ?? null,
    setItem(name, value) { entries.set(name, value); },
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  context.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  return storage;
}

function boardWithOpening(openingCents) {
  const board = structuredClone(initialBoard);
  board.nodes[0].openingCents = openingCents;
  return board;
}

test('migrates legacy and singular versioned records without changing board data', async (context) => {
  for (const [key, record] of [[legacyKey, initialBoard], [archiveKey, createBoardBackup(initialBoard)]]) {
    await context.test(key, async (child) => {
      const raw = setupLocalStorage(child, key, record);
      const store = await openBoardStorage(validateBoard, () => assert.fail('Unexpected demo seed'));
      assert.equal(store.archive.scenarios.length, 1);
      assert.equal(store.archive.scenarios[0].name, 'Scenario principale');
      assert.deepEqual(store.board, initialBoard);
      const persisted = JSON.parse(raw.getItem(archiveKey));
      assert.equal(persisted.format, 'cashflow-studio-scenarios');
      assert.equal(persisted.schemaVersion, 2);
      assert.deepEqual(persisted.scenarios[0].layout, initialBoard.nodes.map(({ id, x, y }) => ({ id, x, y })));
      assert.ok(persisted.scenarios[0].data.nodes.every((node) => !('x' in node) && !('y' in node)));
      const reopened = await openBoardStorage(validateBoard);
      assert.deepEqual(reopened.archive.scenarios, store.archive.scenarios);
    });
  }
});

test('seeds a deletable demo once in a new archive', async (context) => {
  setupLocalStorage(context, archiveKey, null);
  const first = await openBoardStorage(validateBoard, () => initialBoard);
  assert.equal(first.archive.scenarios.length, 2);
  const demo = first.archive.scenarios.find(({ name }) => name === 'Demo');
  assert.deepEqual(demo.board, initialBoard);
  assert.notEqual(first.archive.activeId, demo.id);

  await first.deleteScenario(demo.id);
  const reopened = await openBoardStorage(validateBoard, () => assert.fail('Unexpected demo reseed'));
  assert.deepEqual(reopened.archive.scenarios, first.archive.scenarios);
});

test('applies a queued save to the scenario that produced the edit during a switch', async (context) => {
  setupLocalStorage(context);
  const store = await openBoardStorage(validateBoard);
  const original = store.archive.activeId;
  const copied = await store.createScenario('  Secondo scenario  ', initialBoard);
  const alternate = copied.activeId;
  const switchBack = store.activateScenario(original);
  const saveAlternate = store.save(boardWithOpening(7000));
  await Promise.all([switchBack, saveAlternate]);

  assert.notEqual(original, alternate);
  assert.equal(store.archive.activeId, original);
  assert.deepEqual(store.board, initialBoard);
  assert.equal(store.archive.scenarios[1].name, 'Secondo scenario');
  assert.deepEqual(store.archive.scenarios[1].board, boardWithOpening(7000));

  const exposed = store.archive;
  exposed.scenarios[0].board.nodes[0].openingCents = 0;
  assert.deepEqual(store.board, initialBoard);

  const reopened = await openBoardStorage(validateBoard);
  await reopened.activateScenario(alternate);
  const backup = createBoardBackup(reopened.board);
  assert.deepEqual(readBoardBackup(backup, validateBoard), boardWithOpening(7000));
  assert.equal(Object.hasOwn(backup, 'scenarios'), false);
});

test('keeps the saved archive after an invalid update or failed write and permits a retry', async (context) => {
  const raw = setupLocalStorage(context);
  const store = await openBoardStorage(validateBoard);
  const id = store.archive.activeId;
  const before = raw.getItem(archiveKey);
  await assert.rejects(store.renameScenario(id, ' '), /nome dello scenario/);
  await assert.rejects(store.deleteScenario(id), /almeno uno scenario/);
  await assert.rejects(store.save({ nodes: [], transfers: initialBoard.transfers }), /due nodi esistenti/);
  const write = raw.setItem;
  raw.setItem = () => { throw new Error('quota'); };
  await assert.rejects(store.createScenario('Secondo'), /quota/);
  assert.equal(raw.getItem(archiveKey), before);
  assert.equal(store.archive.activeId, id);
  assert.deepEqual(store.board, initialBoard);
  raw.setItem = write;
  await store.renameScenario(id, 'Bilancio');
  const reopened = await openBoardStorage(validateBoard);
  assert.equal(reopened.archive.scenarios[0].name, 'Bilancio');
});

test('rejects archives with an unsupported version, duplicate ID or missing active scenario', () => {
  const archive = readScenarioArchive(initialBoard, validateBoard);
  assert.throws(() => readScenarioArchive({ ...archive, schemaVersion: 3 }, validateBoard), /Versione o formato/);
  assert.throws(() => readScenarioArchive({ ...archive, activeId: 'missing' }, validateBoard), /Scenario attivo/);
  assert.throws(() => readScenarioArchive({
    ...archive, scenarios: [...archive.scenarios, archive.scenarios[0]],
  }, validateBoard), /duplicato/);
});

test('preserves the financial record and projection when a version-one scenario is moved and saved', async (context) => {
  const board = {
    nodes: initialBoard.nodes.map((node, index) => ({
      ...node, openingCents: index === 0 ? 100_000 : 10_000, monthlyInCents: 0, monthlyOutCents: 0, schedule: undefined,
    })),
    transfers: [{ ...initialBoard.transfers[0], amountCents: 20_000 }],
  };
  const raw = setupLocalStorage(context, archiveKey, readScenarioArchive(board, validateBoard));
  const store = await openBoardStorage(validateBoard);
  const original = simulateBoard(store.board, 1, '2026-12')[0].nodes.map(({ id, balance }) => ({ id, balance }));
  assert.deepEqual(original.map(({ balance }) => balance), [80_000, 30_000]);

  const moved = store.board;
  moved.nodes[0].x += 40;
  moved.nodes[0].y += 60;
  await store.save(moved);
  const stored = JSON.parse(raw.getItem(archiveKey)).scenarios[0];
  const expectedData = JSON.parse(JSON.stringify(board));
  for (const node of expectedData.nodes) {
    delete node.x;
    delete node.y;
  }
  assert.deepEqual(stored.data, expectedData);
  assert.deepEqual(stored.layout[0], { id: 'bank', x: moved.nodes[0].x, y: moved.nodes[0].y });
  const reopened = await openBoardStorage(validateBoard);
  assert.deepEqual(simulateBoard(reopened.board, 1, '2026-12')[0].nodes.map(({ id, balance }) => ({ id, balance })), original);
});

test('protects a newer scenario archive from a stale open tab', async (context) => {
  setupLocalStorage(context);
  const first = await openBoardStorage(validateBoard);
  const second = await openBoardStorage(validateBoard);
  await second.createScenario('Altro');
  await assert.rejects(first.save(boardWithOpening(6000)), /cambiati in un’altra scheda/);
  const reopened = await openBoardStorage(validateBoard);
  assert.equal(reopened.archive.scenarios.length, 2);
  assert.deepEqual(reopened.archive.scenarios[0].board, initialBoard);
});

test('keeps a damaged archive intact while valid scenarios remain available for export', async (context) => {
  const raw = setupLocalStorage(context);
  const original = await openBoardStorage(validateBoard);
  await original.createScenario('Valido', initialBoard);
  await original.createScenario('Danneggiato', initialBoard);
  const record = JSON.parse(raw.getItem(archiveKey));
  record.scenarios.at(-1).data.nodes = [{ id: 'incompleto' }];
  const before = JSON.stringify(record);
  raw.setItem(archiveKey, before);
  const reopened = await openBoardStorage(validateBoard);
  assert.deepEqual(reopened.archive.scenarios.map(s => s.name), ['Scenario principale', 'Valido']);
  await reopened.activateScenario(record.scenarios[1].id);
  assert.deepEqual(reopened.board, initialBoard);
  await assert.rejects(reopened.save(boardWithOpening(6000)), /sola lettura/);
  await assert.rejects(reopened.createScenario('Nuovo'), /sola lettura/);
  assert.equal(raw.getItem(archiveKey), before);
});

test('protects an unreadable primary record even when a valid legacy backup exists', async (context) => {
  const raw = setupLocalStorage(context);
  raw.setItem(archiveKey, 'invalid-json');
  const reopened = await openBoardStorage(validateBoard);
  assert.deepEqual(reopened.board, initialBoard);
  await assert.rejects(reopened.save(boardWithOpening(6000)), /sola lettura/);
  assert.equal(raw.getItem(archiveKey), 'invalid-json');
});
