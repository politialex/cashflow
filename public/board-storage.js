const format = 'cashflow-studio';
const scenarioFormat = 'cashflow-studio-scenarios';
const schemaVersion = 1;
const splitLayoutVersion = 2;
const fallbackKey = 'cashflow-studio.saved-board';
const legacyKey = 'cashflow-studio.board.v1';

export function createBoardBackup(board) {
  return { format, schemaVersion, board };
}

export function readBoardBackup(value, validateBoard) {
  if (value && Object.hasOwn(value, 'format')) {
    if (value.format !== format || value.schemaVersion !== schemaVersion) {
      throw new RangeError('Formato o versione del backup non supportati.');
    }
    return validateBoard(value.board);
  }
  return validateBoard(value);
}

function scenarioName(value) {
  if (typeof value !== 'string' || !value.trim()) throw new RangeError('Inserisci il nome dello scenario.');
  return value.trim();
}

function writeScenarioArchive(archive) {
  const scenarios = archive.scenarios.map(({ board, ...scenario }) => {
    const layout = [];
    const nodes = board.nodes.map(({ x, y, ...node }) => {
      layout.push({ id: node.id, x, y });
      return node;
    });
    return { ...scenario, data: { ...board, nodes }, layout };
  });
  return { ...archive, schemaVersion: splitLayoutVersion, scenarios };
}

function readSplitScenario({ data, layout, ...scenario }) {
  if (!Array.isArray(data?.nodes) || !Array.isArray(layout) || layout.length !== data.nodes.length) {
    throw new RangeError('Layout dello scenario non valido.');
  }
  const positions = new Map(layout.map(({ id, x, y }) => [id, { x, y }]));
  if (positions.size !== layout.length || data.nodes.some(({ id }) => !positions.has(id))) {
    throw new RangeError('Coordinate dello scenario mancanti o duplicate.');
  }
  return { ...scenario, board: { ...data, nodes: data.nodes.map((node) => ({ ...node, ...positions.get(node.id) })) } };
}

export function readScenarioArchive(value, validateBoard) {
  if (value?.format !== scenarioFormat) {
    return {
      format: scenarioFormat,
      schemaVersion,
      activeId: 'scenario-principale',
      scenarios: [{ id: 'scenario-principale', name: 'Scenario principale', board: readBoardBackup(value, validateBoard) }],
    };
  }
  if (![schemaVersion, splitLayoutVersion].includes(value.schemaVersion) || !Array.isArray(value.scenarios)) {
    throw new RangeError('Versione o formato degli scenari non supportati.');
  }
  const ids = new Set();
  const scenarios = value.scenarios.map((savedScenario) => {
    const scenario = value.schemaVersion === splitLayoutVersion ? readSplitScenario(savedScenario) : savedScenario;
    if (typeof scenario?.id !== 'string' || !scenario.id.trim() || ids.has(scenario.id)) {
      throw new RangeError('Identificatore dello scenario mancante o duplicato.');
    }
    ids.add(scenario.id);
    const entry = { ...scenario, name: scenarioName(scenario.name), board: validateBoard(scenario.board) };
    const reference = scenario.reference;
    if (reference) {
      entry.reference = { ...reference, name: scenarioName(reference.name), board: validateBoard(reference.board) };
    }
    return entry;
  });
  if (!ids.has(value.activeId)) throw new RangeError('Scenario attivo mancante.');
  return { ...value, schemaVersion, scenarios };
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cashflow-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('boards');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Archivio locale bloccato.'));
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

function transact(database, mode, run) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('boards', mode);
    let failure;
    const request = run(transaction.objectStore('boards'), (error) => {
      failure = error;
      transaction.abort();
    });
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Salvataggio interrotto.'));
  });
}

export class ScenarioConflictError extends Error {}

function assertRevision(record, expectedRevision) {
  if (record?.savedAt !== expectedRevision) {
    throw new ScenarioConflictError('Gli scenari sono cambiati in un’altra scheda. Operazione non salvata.');
  }
}

function localRecord(key) {
  return JSON.parse(localStorage.getItem(key) ?? 'null');
}

export async function openBoardStorage(validateBoard, createDemoBoard) {
  let database;
  try {
    database = await openDatabase();
  } catch {
    // For example, private contexts and local file URLs may disallow IndexedDB.
  }

  const storage = {
    async read() {
      if (database) return transact(database, 'readonly', (store) => store.get('current'));
      return localRecord(fallbackKey);
    },
    async write(record, expectedRevision) {
      const persisted = writeScenarioArchive(record);
      if (database) {
        return transact(database, 'readwrite', (store, abort) => {
          const previous = store.get('current');
          previous.onsuccess = () => {
            try {
              assertRevision(previous.result, expectedRevision);
              store.put(persisted, 'current');
            } catch (error) {
              abort(error);
            }
          };
          return previous;
        });
      }
      let previous;
      try {
        previous = localRecord(fallbackKey);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
      assertRevision(previous, expectedRevision);
      localStorage.setItem(fallbackKey, JSON.stringify(persisted));
    },
  };

  let snapshot;
  let readError = false;
  try {
    snapshot = await storage.read();
  } catch {
    readError = true;
  }
  let revision = snapshot?.savedAt;

  let fallback;
  let legacy;
  try {
    if (database) fallback = localRecord(fallbackKey);
    if (!snapshot && !fallback) legacy = localRecord(legacyKey);
  } catch (error) {
    // A failed legacy read must not seed a new archive over the only remaining data.
    if (snapshot == null && error instanceof SyntaxError) readError = true;
  }

  let readOnly = readError;
  const candidates = [];
  for (const record of [snapshot, fallback, legacy]) {
    if (record == null) continue;
    try {
      candidates.push({ record, archive: readScenarioArchive(record, validateBoard) });
    } catch {
      // A broken older fallback cannot endanger an already validated primary archive.
      if (record === fallback && candidates.some(candidate => candidate.record === snapshot)
          && (record.savedAt ?? 0) <= (snapshot.savedAt ?? 0)) continue;
      readError = true;
      readOnly = true;
      // Decode each known-format entry independently. Keep the original record on disk.
      if (record.format !== scenarioFormat || !Array.isArray(record.scenarios)) continue;
      const recovered = [];
      const ids = new Set();
      for (const entry of record.scenarios) {
        try {
          const single = readScenarioArchive({ ...record, activeId: entry.id, scenarios: [entry] }, validateBoard);
          if (!ids.has(entry.id)) recovered.push(single.scenarios[0]);
          ids.add(entry.id);
        } catch { /* An unreadable entry must not hide its siblings. */ }
      }
      if (recovered.length) candidates.push({ record, archive: {
        ...record, schemaVersion, activeId: ids.has(record.activeId) ? record.activeId : recovered[0].id,
        scenarios: recovered,
      } });
    }
  }
  candidates.sort((a, b) => (b.record.savedAt ?? 0) - (a.record.savedAt ?? 0));
  const best = candidates[0];
  let archive = best?.archive;
  if (best && !readOnly && (best.record !== snapshot || best.record.format !== scenarioFormat)) {
    try {
      const savedAt = Math.max(Date.now(), (revision ?? 0) + 1, best.record.savedAt ?? 0);
      await storage.write({ ...archive, savedAt }, revision);
      revision = savedAt;
    } catch {
      readError = true;
    }
  }

  if (!archive) {
    archive = readScenarioArchive({ nodes: [], transfers: [] }, validateBoard);
    if (createDemoBoard && !readError) {
      archive.scenarios.push({ id: 'scenario-demo', name: 'Demo', board: validateBoard(createDemoBoard()) });
      try {
        const savedAt = Date.now();
        await storage.write({ ...archive, savedAt }, revision);
        revision = savedAt;
        archive = { ...archive, savedAt };
      } catch {
        readError = true;
      }
    }
  }
  let queue = Promise.resolve();

  function scenario(id, current = archive) {
    const entry = current.scenarios.find((item) => item.id === id);
    if (!entry) throw new RangeError('Scenario non trovato.');
    return entry;
  }

  function update(change) {
    const result = queue.then(async () => {
      if (readOnly) throw new Error('Archivio in sola lettura. Esporta gli scenari leggibili dal menu Backup.');
      const next = change(archive);
      const savedAt = Math.max(Date.now(), (revision ?? 0) + 1);
      await storage.write({ ...next, savedAt }, revision);
      revision = savedAt;
      archive = { ...next, savedAt };
      return structuredClone(archive);
    });
    queue = result.catch(() => {});
    return result;
  }

  return {
    get board() { return structuredClone(scenario(archive.activeId).board); },
    get archive() { return structuredClone(archive); },
    get reference() { return structuredClone(scenario(archive.activeId).reference); },
    readError,
    readOnly,
    save(next) {
      // An edit waiting behind a scenario switch still belongs to the board that produced it.
      const id = archive.activeId;
      const board = structuredClone(next);
      return update((current) => {
        scenario(id, current);
        const valid = validateBoard(board);
        const scenarios = current.scenarios.map((entry) => entry.id === id ? { ...entry, board: valid } : entry);
        return { ...current, scenarios };
      });
    },
    createScenario(name, value = { nodes: [], transfers: [] }, reference) {
      const board = structuredClone(value);
      const snapshot = structuredClone(reference);
      return update((current) => {
        const id = crypto.randomUUID();
        const entry = { id, name: scenarioName(name), board: validateBoard(board) };
        if (snapshot) entry.reference = { name: scenarioName(snapshot.name), board: validateBoard(snapshot.board) };
        return { ...current, activeId: id, scenarios: [...current.scenarios, entry] };
      });
    },
    renameScenario(id, name) {
      return update((current) => {
        scenario(id, current);
        const valid = scenarioName(name);
        return {
          ...current,
          scenarios: current.scenarios.map((entry) => entry.id === id ? { ...entry, name: valid } : entry),
        };
      });
    },
    activateScenario(id) {
      if (readOnly) {
        scenario(id);
        archive = { ...archive, activeId: id };
        return Promise.resolve(structuredClone(archive));
      }
      return update((current) => {
        scenario(id, current);
        return { ...current, activeId: id };
      });
    },
    restoreScenario(entry, index) {
      return update((current) => {
        if (current.scenarios.some(({ id }) => id === entry.id)) throw new Error('Scenario già presente.');
        const scenarios = current.scenarios.slice();
        scenarios.splice(index, 0, structuredClone(entry));
        return { ...current, activeId: entry.id, scenarios };
      });
    },
    deleteScenario(id) {
      return update((current) => {
        scenario(id, current);
        if (current.scenarios.length === 1) throw new RangeError('Conserva almeno uno scenario.');
        const scenarios = current.scenarios.filter((entry) => entry.id !== id);
        return { ...current, activeId: current.activeId === id ? scenarios[0].id : current.activeId, scenarios };
      });
    },
  };
}
