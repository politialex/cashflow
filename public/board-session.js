import { ScenarioConflictError, createBoardBackup, openBoardStorage, readBoardBackup } from './board-storage.js?v=layout-storage';

const privacyKey = 'cashflow-studio.privacy.v1';

export function createBoardSession() {
  let board = { nodes: [], transfers: [] };
  let selected = null;
  let storage;
  let validateBoard;
  let onSaveError;
  let revision = 0;
  let scenarioChanging = false;
  let scenarioSnapshot = { scenarios: [], activeId: null };
  let saveStatus = 'Caricamento…';
  let privacyMode = false;
  const listeners = new Set();

  function notify() {
    for (const listener of listeners) listener();
  }

  function publishScenarios() {
    const { scenarios, activeId } = storage.archive;
    scenarioSnapshot = { scenarios: scenarios.map(({ id, name }) => ({ id, name })), activeId };
    notify();
  }

  function publishStatus(status) {
    if (saveStatus === status) return;
    saveStatus = status;
    notify();
  }

  let conflict = false;
  function reportConflict(error) {
    if (!(error instanceof ScenarioConflictError)) return false;
    conflict = true;
    publishStatus('Conflitto tra schede');
    return true;
  }

  async function save(next) {
    if (conflict) return false;
    const currentRevision = ++revision;
    publishStatus('Salvataggio…');
    try {
      await storage.save(next);
      if (currentRevision === revision) publishStatus('Salvato nel browser');
      return true;
    } catch (error) {
      if (currentRevision === revision && !reportConflict(error)) {
        publishStatus('Salvataggio non riuscito');
        onSaveError(error);
      }
      return false;
    }
  }

  async function runScenario(operation, replaceBoard) {
    try {
      await operation(storage);
    } catch (error) {
      reportConflict(error);
      throw error;
    }
    if (replaceBoard) {
      board = storage.board;
      selected = null;
    }
    publishScenarios();
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSaveStatus: () => saveStatus,
    getScenarios: () => scenarioSnapshot,
    getPrivacy: () => privacyMode,
    get board() { return board; },
    set board(value) { board = value; notify(); },
    get selected() { return selected; },
    set selected(value) { selected = value; notify(); },
    get scenarioChanging() { return scenarioChanging; },
    set scenarioChanging(value) { scenarioChanging = value; },
    get conflict() { return conflict; },
    get readOnly() { return storage?.readOnly ?? false; },
    get archive() { return storage.archive; },
    get reference() { return storage.reference; },
    async initialize({ validate, createDemo, onError }) {
      validateBoard = validate;
      onSaveError = onError;
      storage = await openBoardStorage(validate, createDemo);
      board = storage.board;
      publishScenarios();
      publishStatus(storage.readOnly ? 'Archivio in sola lettura' : storage.readError ? 'Verifica il backup' : 'Salvato nel browser');
      return !storage.readError;
    },
    loadPrivacy() {
      try {
        privacyMode = sessionStorage.getItem(privacyKey) === 'on';
      } catch {
        // La modalità privacy rimane disponibile durante la sessione.
      }
      notify();
    },
    togglePrivacy() {
      privacyMode = !privacyMode;
      try {
        sessionStorage.setItem(privacyKey, privacyMode ? 'on' : 'off');
      } catch {
        // La preferenza resta valida finché la pagina rimane aperta.
      }
      notify();
    },
    save,
    createBackup: () => createBoardBackup(board),
    readBackup: (value) => readBoardBackup(value, validateBoard),
    async restoreBackup(value) {
      if (!await save(value)) return false;
      board = value;
      selected = null;
      notify();
      return true;
    },
    runScenario,
  };
}
