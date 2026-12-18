import { simulateBoard } from '../public/board-model.js';
import { currentMonth, monthIndex } from '../public/flow-calendar.js';
import { createBoardMotionMarkers } from '../public/board-motion.js';
import { isCurrencyDirty, validateScenarioName } from '../public/anchored-popover.js';
import { clampPanelHeight, initialPanel, panelReducer, resizeByKey } from '../public/sim-panel.js';
import { EditError, applyQuickEdit, editorDraft } from './quick-edit.js';
import {
  GRID, MAX_ZOOM, MIN_ZOOM, NODE_TYPES, WORLD, boundPosition, textPosition, canConnect, canReconnect, duplicateBoard,
  makeDemoBoard, makeFlowCopy, makeNode, makeTransfer, moveNodes, nodeIsAccount, nodeSelection, nodeSize,
  parseDecimal, screenToWorld, selectionForMove, snap,
} from './board-geometry.js';

const CAMERA_KEY = 'cashflow-studio.camera.v1';
const CURRENCY_CODES = new Set(['EUR', 'USD', 'GBP']);

export function createCashflowStore(session) {
  const motion = createBoardMotionMarkers();
  const percent = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
  const listeners = new Set();
  let snapshot = null;
  let history = [];
  let future = [];
  let drag = null;
  let editorNonce = 0;
  let nodeNonce = 0;
  let viewportApi = null;
  let cameraRestored = false;
  let backupRead = 0;
  let resolveReady = () => {};
  const readyPromise = new Promise((resolve) => { resolveReady = resolve; });
  const state = {
    status: '',
    camera: { x: 0, y: 0, zoom: 1 },
    privacy: false,
    saveStatus: session.getSaveStatus(),
    scenarios: session.getScenarios(),
    currencyCode: 'EUR',
    currencyRate: 1,
    formatter: new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }),
    connectMode: false,
    connectFrom: null,
    nodesOpen: true,
    previewNodes: null,
    connection: null,
    marquee: null,
    panning: false,
    editor: null,
    newNode: null,
    backupOpen: false,
    backupStatus: '',
    backupPending: null,
    backupRestoring: false,
    currencyOpen: false,
    scenarioEditor: null,
    renaming: null,
    scenarioBusy: false,
    canvas: { open: false, start: currentMonth(), targets: [''], index: 0 },
    horizon: 12,
    projectionStart: currentMonth(),
    periodChoice: '',
    panel: initialPanel(globalThis.innerHeight || 900),
    simulationStatus: '',
    movementsOpen: false,
    focus: null,
    needsFit: 0,
    ready: false,
    enterNodes: new Set(),
    enterEdges: new Set(),
    settle: null,
    settleToken: 0,
  };

  const cameraListeners = new Set();
  let cameraSnapshot = state.camera;

  let paintedZoom = '';
  let paintedTransform = '';
  let paintedGrid = '';
  let paintedReadout = '';
  let paintedZoomedOut = null;
  let cameraNodes = null;

  function paintCamera() {
    cameraSnapshot = state.camera;
    const camera = state.camera;
    if (!cameraNodes || !cameraNodes.canvas?.isConnected) {
      cameraNodes = {
        canvas: document.getElementById('board-canvas'),
        viewport: document.getElementById('board-viewport'),
        grid: document.getElementById('board-grid'),
        readout: document.getElementById('zoom-level'),
      };
    }
    const { canvas, viewport, grid, readout } = cameraNodes;
    const zoom = String(camera.zoom);
    if (canvas) {
      if (paintedZoom !== zoom) {
        canvas.style.zoom = zoom;
        canvas.style.setProperty('--board-zoom', zoom);
        paintedZoom = zoom;
      }
      const transform = 'translate3d(' + (Math.round(camera.x) / camera.zoom) + 'px,' + (Math.round(camera.y) / camera.zoom) + 'px,0)';
      if (paintedTransform !== transform) {
        canvas.style.transform = transform;
        paintedTransform = transform;
      }
    }
    if (viewport) {
      const period = GRID * camera.zoom;
      const wrap = (value) => ((value % period) + period) % period;
      const gridShift = wrap(Math.round(camera.x)) + '|' + wrap(Math.round(camera.y)) + '|' + period;
      if (paintedGrid !== gridShift) {
        viewport.style.setProperty('--grid-screen', period + 'px');
        if (grid) grid.style.transform = 'translate3d(' + wrap(Math.round(camera.x)) + 'px,' + wrap(Math.round(camera.y)) + 'px,0)';
        paintedGrid = gridShift;
      }
      const zoomedOut = camera.zoom < 0.5;
      if (paintedZoomedOut !== zoomedOut) {
        viewport.classList.toggle('is-zoomed-out', zoomedOut);
        paintedZoomedOut = zoomedOut;
      }
    }
    if (readout) {
      const label = Math.round(camera.zoom * 100) + '%';
      if (paintedReadout !== label) {
        readout.textContent = label;
        paintedReadout = label;
      }
    }
  }

  function publishCamera() {
    paintCamera();
    for (const listener of cameraListeners) listener();
  }

  function publish() {
    snapshot = {
      ...state,
      board: session.board,
      readOnly: session.readOnly,
      canUndo: history.length > 0 && !session.scenarioChanging,
      canRedo: future.length > 0 && !session.scenarioChanging,
      selection: session.selected,
      reference: state.ready ? session.reference : null,
      activeId: state.scenarios.activeId,
      motion,
      percent,
      enterNodes: state.enterNodes,
      enterEdges: state.enterEdges,
    };
    for (const listener of listeners) listener();
    publishCamera();
  }

  session.subscribe(() => {
    state.privacy = session.getPrivacy();
    state.saveStatus = session.getSaveStatus();
    state.scenarios = session.getScenarios();
    publish();
  });

  function markEntering(marked) {
    motion.mark(marked);
    state.enterNodes = new Set([...state.enterNodes, ...(marked.nodes ?? [])]);
    state.enterEdges = new Set([...state.enterEdges, ...(marked.transfers ?? [])]);
  }

  function clearEntering(marked) {
    motion.clear(marked);
    const nodes = new Set(state.enterNodes);
    const edges = new Set(state.enterEdges);
    for (const id of marked.nodes ?? []) nodes.delete(id);
    for (const id of marked.transfers ?? []) edges.delete(id);
    state.enterNodes = nodes;
    state.enterEdges = edges;
  }

  function money(cents) {
    return (state.currencyCode === 'EUR' ? '' : '≈ ') + state.formatter.format(cents * state.currencyRate / 100);
  }

  function setStatus(message) {
    state.status = message;
    publish();
  }

  function requestFocus(id, select = false) {
    state.focus = { token: (state.focus?.token ?? 0) + 1, id, select };
  }

  function validate(value) {
    simulateBoard(value, state.horizon);
    for (const node of value.nodes) {
      if (typeof node.name !== 'string' || !Object.hasOwn(NODE_TYPES, node.type) || !Number.isFinite(node.x) || !Number.isFinite(node.y)) {
        throw new Error('Board non valida');
      }
    }
    return { ...value, nodes: value.nodes.map((node) => ({ ...node, ...boundPosition(node.type, node.x, node.y) })) };
  }

  function commit(next, nextSelection, message, record = true) {
    if (session.readOnly) {
      setStatus('Archivio in sola lettura. Puoi esportare gli scenari leggibili dal menu Backup.');
      return false;
    }
    if (session.scenarioChanging) return false;
    try {
      simulateBoard(next, state.horizon, state.projectionStart);
      const datedFlows = next.nodes.filter((node) => node.schedule && ['source', 'expense'].includes(node.type));
      for (const node of datedFlows) {
        const links = next.transfers.filter(({ from, to }) => from === node.id || to === node.id);
        if (links.length > 1) throw new RangeError('Un flusso datato può avere un solo collegamento diretto.');
        const link = links[0];
        if (link && (!link.schedule || JSON.stringify(link.schedule) !== JSON.stringify(node.schedule))) {
          throw new RangeError('Allinea la data del collegamento alla cadenza del nodo.');
        }
      }
    } catch (error) {
      state.status = error.message;
      publish();
      return false;
    }
    if (record) {
      history.push(structuredClone(session.board));
      if (history.length > 60) history.shift();
      future = [];
    }
    // Covers both pointer drops and endpoint edits made with the keyboard.
    if (nextSelection?.kind === 'transfer') {
      const before = session.board.transfers.find(({ id }) => id === nextSelection.id);
      const after = next.transfers.find(({ id }) => id === nextSelection.id);
      if (before && after && (before.from !== after.from || before.to !== after.to)) {
        markEntering({ transfers: [after.id] });
      }
    }
    state.status = message;
    state.previewNodes = null;
    session.board = { ...next, nodes: next.nodes.map((node) => ({ ...node, ...boundPosition(node.type, node.x, node.y) })) };
    session.selected = nextSelection;
    void session.save(session.board);
    return true;
  }

  function undo() {
    if (session.scenarioChanging || !history.length) return;
    if (history.at(-1).deletedScenario) return replayScenario(history, future, true);
    future.push(structuredClone(session.board));
    state.status = 'Modifica annullata.';
    session.board = history.pop();
    session.selected = null;
    void session.save(session.board);
  }

  function redo() {
    if (session.scenarioChanging || !future.length) return;
    if (future.at(-1).deletedScenario) return replayScenario(future, history, false);
    history.push(structuredClone(session.board));
    state.status = 'Modifica ripristinata.';
    session.board = future.pop();
    session.selected = null;
    void session.save(session.board);
  }

  function saveCamera() {
    try {
      localStorage.setItem(CAMERA_KEY, JSON.stringify(state.camera));
    } catch {
      // L’inquadratura non impedisce il salvataggio della board.
    }
  }

  function loadCamera() {
    try {
      const saved = JSON.parse(localStorage.getItem(CAMERA_KEY) ?? 'null');
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && Number.isFinite(saved.zoom) && saved.zoom >= MIN_ZOOM && saved.zoom <= MAX_ZOOM) {
        state.camera = saved;
        cameraRestored = true;
      }
    } catch {
      // Un’inquadratura illeggibile può essere sostituita senza perdere la board.
    }
  }

  function setCamera(next, persist = true) {
    state.camera = next;
    if (persist) saveCamera();
    // Paint the camera without notifying React. A per-frame subscription re-renders the board.
    paintCamera();
  }

  function visibleAreas(frame, overlays) {
    let areas = [{ left: 0, top: 0, right: frame.width, bottom: frame.height }];
    for (const rect of overlays) {
      const blocked = {
        left: rect.left - frame.left - 8, right: rect.right - frame.left + 8,
        top: rect.top - frame.top - 8, bottom: rect.bottom - frame.top + 8,
      };
      if (!rect.width || !rect.height) continue;
      areas = areas.flatMap((area) => {
        if (blocked.right <= area.left || blocked.left >= area.right || blocked.bottom <= area.top || blocked.top >= area.bottom) return [area];
        return [
          { ...area, right: blocked.left }, { ...area, left: blocked.right },
          { ...area, bottom: blocked.top }, { ...area, top: blocked.bottom },
        ].filter((part) => part.left < part.right && part.top < part.bottom);
      });
    }
    return areas;
  }

  function fitNodes(nodes, measure) {
    const frame = measure.frame;
    measure.scrollTo?.(0, 0);
    const bounds = nodes.reduce((area, node) => {
      const size = node.style ? { width: 320, height: 84 } : nodeSize(node);
      return {
        left: Math.min(area.left, node.x), top: Math.min(area.top, node.y),
        right: Math.max(area.right, node.x + size.width), bottom: Math.max(area.bottom, node.y + size.height),
      };
    }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    const width = nodes.length ? bounds.right - bounds.left : WORLD.width;
    const height = nodes.length ? bounds.bottom - bounds.top : WORLD.height;
    const fallback = { left: 0, top: 0, right: frame.width, bottom: frame.height };
    function scale(area) {
      const availableWidth = area.right - area.left;
      const availableHeight = area.bottom - area.top;
      const padding = Math.min(90, availableWidth / 8, availableHeight / 8);
      return Math.min((availableWidth - padding * 2) / width, (availableHeight - padding * 2) / height);
    }
    const areas = visibleAreas(frame, measure.overlays);
    const area = areas.reduce((best, current) => scale(current) > scale(best) ? current : best, areas[0] ?? fallback);
    const centerX = (area.left + area.right) / 2;
    const centerY = (area.top + area.bottom) / 2;
    if (!nodes.length) {
      state.camera = { x: centerX - WORLD.width / 2, y: centerY - WORLD.height / 2, zoom: 1 };
    } else {
      const zoom = Math.max(MIN_ZOOM, Math.min(1.2, scale(area)));
      state.camera = {
        zoom,
        x: centerX - (bounds.left + width / 2) * zoom,
        y: centerY - (bounds.top + height / 2) * zoom,
      };
    }
    saveCamera();
    publishCamera();
  }

  function fitSelection() {
    if (!viewportApi) return;
    const board = session.board;
    const transfer = session.selected?.kind === 'transfer' && board.transfers.find(({ id }) => id === session.selected.id);
    const selected = new Set(session.selected?.kind === 'node' ? (session.selected.ids ?? [session.selected.id]) : []);
    const nodes = board.nodes.filter(({ id }) => transfer ? id === transfer.from || id === transfer.to : selected.has(id));
    fitNodes(nodes.length ? nodes : [...board.nodes, ...(board.boardTexts ?? [])], viewportApi.measure());
  }

  function setZoom(nextZoom, clientX, clientY) {
    const frame = viewportApi?.measure().frame ?? { left: 0, top: 0, width: 1, height: 1 };
    let x = clientX;
    let y = clientY;
    if (x === undefined) {
      const areas = visibleAreas(frame, viewportApi?.measure().overlays ?? []);
      const fitScale = (area) => Math.min(area.right - area.left, area.bottom - area.top);
      const area = areas.reduce((best, current) => fitScale(current) > fitScale(best) ? current : best, areas[0] ?? { left: 0, top: 0, right: frame.width, bottom: frame.height });
      x = frame.left + (area.left + area.right) / 2;
      y = frame.top + (area.top + area.bottom) / 2;
    }
    const oldZoom = state.camera.zoom;
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    const worldX = (x - frame.left - state.camera.x) / oldZoom;
    const worldY = (y - frame.top - state.camera.y) / oldZoom;
    state.camera = { zoom, x: x - frame.left - worldX * zoom, y: y - frame.top - worldY * zoom };
    saveCamera();
    paintCamera();
  }

  function reveal(rect) {
    if (!viewportApi) return;
    const frame = viewportApi.measure().frame;
    const areas = visibleAreas(frame, viewportApi.measure().overlays);
    const fitScale = (area) => Math.min((area.right - area.left) / Math.max(1, rect.width), (area.bottom - area.top) / Math.max(1, rect.height));
    const fallback = { left: 0, top: 0, right: frame.width, bottom: frame.height };
    const local = areas.reduce((best, current) => fitScale(current) > fitScale(best) ? current : best, areas[0] ?? fallback);
    const visible = { left: frame.left + local.left, top: frame.top + local.top, right: frame.left + local.right, bottom: frame.top + local.bottom };
    const offset = (start, end, minimum, maximum) => {
      if (end - start > maximum - minimum) return (minimum + maximum - start - end) / 2;
      if (start < minimum) return minimum - start;
      if (end > maximum) return maximum - end;
      return 0;
    };
    const dx = offset(rect.left, rect.right, visible.left, visible.right);
    const dy = offset(rect.top, rect.bottom, visible.top, visible.bottom);
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    state.camera = { ...state.camera, x: state.camera.x + dx, y: state.camera.y + dy };
    saveCamera();
    publishCamera();
  }

  function worldFrom(clientX, clientY) {
    const frame = viewportApi.measure().frame;
    return screenToWorld(clientX, clientY, frame, state.camera);
  }

  function setConnectMode(active) {
    state.textMode = false;
    state.connectMode = active;
    state.connectFrom = null;
    publish();
  }

  function toggleConnect() {
    const active = !state.connectMode;
    setConnectMode(active);
    setStatus(active ? 'Trascina un nodo sulla destinazione oppure seleziona i due nodi in sequenza.' : 'Modalità collegamento chiusa.');
  }

  function openTransferDraft(transfer, point = null, pendingNode = null) {
    if (session.readOnly || session.scenarioChanging) return;
    if (state.editor && !applyEditor(false)) return;
    const board = {
      ...session.board, nodes: pendingNode ? [...session.board.nodes, pendingNode] : session.board.nodes,
      transfers: [...session.board.transfers, transfer],
    };
    const draft = editorDraft(board, { kind: 'transfer', id: transfer.id });
    state.editor = {
      ...draft, title: 'Nuovo collegamento', pendingTransfer: transfer, pendingNode,
      id: transfer.id, point, nonce: ++editorNonce, error: '', invalidField: null, section: null,
      fields: { ...draft.fields, 'quick-transfer-value': '' },
    };
    publish();
  }

  function chooseConnectionNode(node) {
    if (!state.connectFrom) {
      state.connectFrom = node;
      setStatus('Seleziona il nodo di destinazione oppure usa Aggiungi.');
      publish();
      return;
    }
    if (!canConnect(session.board, state.connectFrom.id, node.id)) {
      setStatus('Scegli un altro nodo. Più movimenti tra gli stessi nodi sono disponibili per i conti.');
      return;
    }
    const origin = state.connectFrom;
    const transfer = makeTransfer(origin, node);
    setConnectMode(false);
    if (nodeIsAccount(origin) && nodeIsAccount(node)) return openTransferDraft(transfer);
    const marked = { transfers: [transfer.id] };
    markEntering(marked);
    if (commit({ ...session.board, transfers: [...session.board.transfers, transfer] }, { kind: 'transfer', id: transfer.id }, 'Collegamento creato.')) {
      requestFocus('edge-' + transfer.id);
      publish();
    } else clearEntering(marked);
  }

  function openEditor(kind, id, point = null, options = false) {
    if (state.editor && !applyEditor(false)) return false;
    const draft = editorDraft(session.board, { kind, id });
    if (!draft) return false;
    state.newNode = null;
    state.editor = { ...draft, id, point, options, nonce: ++editorNonce, error: '', invalidField: null, section: null };
    session.selected = kind === 'node' ? { kind: 'node', id } : { kind: 'transfer', id };
    publish();
    return true;
  }

  function duplicateFlow() {
    const sourceEditor = state.editor;
    if (sourceEditor?.kind !== 'node' || sourceEditor.copy || session.readOnly || session.scenarioChanging) return;
    const source = session.board.nodes.find(({ id }) => id === sourceEditor.id);
    const copy = makeFlowCopy(source);
    if (!copy) return;
    const draft = editorDraft({ ...session.board, nodes: [copy] }, { kind: 'node', id: copy.id });
    state.editor = { ...draft, title: copy.type === 'source' ? 'Duplica entrata' : 'Duplica spesa',
      id: copy.id, point: sourceEditor.point, nonce: ++editorNonce, copy, sourceEditor,
      fields: { ...sourceEditor.fields, 'quick-name': (sourceEditor.fields['quick-name'].trim() || source.name).slice(0, 52) + ' (copia)', 'quick-type': sourceEditor.fields['quick-type'],
        'quick-position-x': draft.fields['quick-position-x'], 'quick-position-y': draft.fields['quick-position-y'] },
      error: '', invalidField: null, section: null };
    publish();
  }

  function cancelFlowCopy(restoreEditor = true) {
    const editor = state.editor;
    if (!editor?.copy) return;
    if (restoreEditor && session.board.nodes.some(({ id }) => id === editor.sourceEditor.id)) {
      state.editor = { ...editor.sourceEditor, nonce: ++editorNonce };
      publish();
      return;
    }
    state.editor = null;
    publish();
  }

  function closeEditor(restoreFocus = true) {
    if (!state.editor) return;
    if (state.editor.copy) return cancelFlowCopy(restoreFocus);
    const { kind, id, pendingTransfer } = state.editor;
    state.editor = null;
    if (restoreFocus && pendingTransfer) requestFocus('node-' + pendingTransfer.from);
    else if (restoreFocus) requestFocus(kind === 'node' ? 'node-' + id : 'edge-' + id);
    publish();
  }

  function patchEditor(fields) {
    if (!state.editor) return;
    state.editor = { ...state.editor, fields: { ...state.editor.fields, ...fields }, error: '', invalidField: null };
    publish();
  }

  function applyEditor(restoreFocus = true) {
    if (!state.editor) return true;
    const { kind, id, fields, copy, pendingTransfer, pendingNode } = state.editor;
    if (pendingTransfer && !restoreFocus) { closeEditor(false); return true; }
    if (copy && !restoreFocus) {
      cancelFlowCopy(false);
      return true;
    }
    try {
      const node = copy ?? pendingNode;
      const board = {
        ...session.board, nodes: node ? [...session.board.nodes, node] : session.board.nodes,
        transfers: pendingTransfer ? [...session.board.transfers, pendingTransfer] : session.board.transfers,
      };
      if (pendingTransfer && !String(fields['quick-transfer-value'] ?? '').trim()) {
        throw new EditError('Inserisci un importo. Puoi usare 0 per salvare il collegamento senza spostare denaro.', 'quick-transfer-value');
      }
      const result = applyQuickEdit(board, { kind, id }, fields);
      if (pendingTransfer) {
        const saved = (result.board ?? board).transfers.find(item => item.id === id);
        if (saved.mode === 'percent' && !(saved.percent > 0)) {
          throw new EditError('Inserisci un valore maggiore di zero.', 'quick-transfer-value');
        }
      }
      if (result.unchanged && !copy && !pendingTransfer) {
        closeEditor(restoreFocus);
        return true;
      }
      const marked = pendingTransfer ? { nodes: pendingNode ? [pendingNode.id] : [], transfers: [id] } : null;
      if (marked) markEntering(marked);
      if (!commit(result.board ?? board, { kind, id },
        pendingTransfer ? 'Collegamento creato.' : copy ? 'Copia aggiunta senza collegamenti.' : kind === 'node' ? 'Elemento aggiornato.' : 'Collegamento aggiornato.')) {
        if (marked) clearEntering(marked);
        state.editor = { ...state.editor, error: state.status, invalidField: null };
        publish();
        return false;
      }
      if (copy) {
        state.editor = null;
        requestFocus('node-' + id);
        publish();
      } else if (pendingTransfer) {
        closeEditor(false);
        requestFocus('edge-' + id);
        publish();
      } else closeEditor(restoreFocus);
      return true;
    } catch (error) {
      if (!(error instanceof EditError)) throw error;
      state.editor = { ...state.editor, error: error.message, invalidField: error.field, section: error.section };
      publish();
      return false;
    }
  }

  function openNewNode({ position, originId = null, anchor, focusId }) {
    state.editor = state.editor && !applyEditor(false) ? state.editor : null;
    if (state.editor) return;
    state.textMode = false;
    state.newNode = { position, originId, anchor, focusId, nonce: ++nodeNonce };
    publish();
  }

  function closeNewNode(restoreFocus = true) {
    if (!state.newNode) return;
    const { focusId } = state.newNode;
    state.newNode = null;
    if (restoreFocus) requestFocus(focusId ?? 'board-viewport');
    publish();
  }

  function createNode(type) {
    const draft = state.newNode;
    if (!draft || !Object.hasOwn(NODE_TYPES, type)) return;
    const node = makeNode(type, draft.position.x, draft.position.y);
    const origin = session.board.nodes.find(({ id }) => id === draft.originId);
    const transfer = origin ? makeTransfer(origin, node) : null;
    if (transfer && nodeIsAccount(origin) && nodeIsAccount(node)) {
      state.newNode = null;
      state.connectMode = false;
      state.connectFrom = null;
      return openTransferDraft(transfer, draft.anchor, node);
    }
    const transfers = transfer ? [...session.board.transfers, transfer] : session.board.transfers;
    const marked = { nodes: [node.id], transfers: transfer ? [transfer.id] : [] };
    markEntering(marked);
    if (commit({ ...session.board, nodes: [...session.board.nodes, node], transfers }, { kind: 'node', id: node.id }, origin ? 'Elemento aggiunto e collegato.' : 'Elemento aggiunto.')) {
      state.newNode = null;
      state.connectMode = false;
      state.connectFrom = null;
      const draftEditor = editorDraft(session.board, { kind: 'node', id: node.id });
      state.editor = { ...draftEditor, id: node.id, point: null, nonce: Date.now(), error: '', invalidField: null, section: null };
      publish();
    } else clearEntering(marked);
  }

  function deleteSelection(target = session.selected) {
    if (!target) return false;
    if (target.kind === 'node') {
      const node = session.board.nodes.find(({ id }) => id === target.id);
      if (!node) return false;
      return commit({
        ...session.board,
        nodes: session.board.nodes.filter(({ id }) => id !== node.id),
        transfers: session.board.transfers.filter(({ from, to }) => from !== node.id && to !== node.id),
      }, null, 'Elemento eliminato.');
    }
    if (!session.board.transfers.some(({ id }) => id === target.id)) return false;
    return commit({ ...session.board, transfers: session.board.transfers.filter(({ id }) => id !== target.id) }, null, 'Collegamento eliminato.');
  }

  function beginNodeDrag(node, event) {
    if (drag || state.connection || event.button !== 0) return;
    drag = {
      kind: 'node', id: node.id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      selection: selectionForMove(session.selected, node),
      toggle: event.shiftKey && !state.connectMode,
      linking: state.connectMode,
      nodes: session.board.nodes,
    };
  }

  function updateNodeDrag(node, event) {
    if (drag?.kind !== 'node' || drag.id !== node.id || drag.pointerId !== event.pointerId || drag.toggle) return;
    const dx = (event.clientX - drag.startX) / state.camera.zoom;
    const dy = (event.clientY - drag.startY) / state.camera.zoom;
    if (drag.linking) {
      if (Math.hypot(dx, dy) * state.camera.zoom < 6) return;
      const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
      drag = null;
      state.previewNodes = null;
      beginConnection(node, side, event);
      previewConnection(event.clientX, event.clientY, null);
      return 'connect';
    }
    if (!drag.firstMonth && Math.hypot(dx, dy) < 3) return;
    drag.firstMonth ??= simulateBoard(session.board, 1, state.projectionStart)[0];
    drag.dx = dx;
    drag.dy = dy;
    drag.nodes = moveNodes(session.board.nodes, drag.selection, dx, dy, false);
    state.previewNodes = drag.nodes;
    publish();
  }

  function endNodeDrag(node, event) {
    if (drag?.kind !== 'node' || drag.id !== node.id || drag.pointerId !== event.pointerId) return;
    const { nodes, selection, toggle, firstMonth, dx = 0, dy = 0 } = drag;
    drag = null;
    state.previewNodes = null;
    if (toggle) {
      const ids = session.selected?.kind === 'node' ? new Set(session.selected.ids ?? [session.selected.id]) : new Set();
      if (ids.has(node.id)) ids.delete(node.id);
      else ids.add(node.id);
      session.selected = nodeSelection([...ids], node.id);
      setStatus(ids.size ? 'Nodi selezionati: ' + ids.size + '.' : 'Selezione rimossa.');
    } else if (nodes !== session.board.nodes) {
      const snapped = moveNodes(session.board.nodes, selection, dx, dy, true);
      const live = new Map(nodes.map((item) => [item.id, item]));
      const placed = snapped === session.board.nodes ? session.board.nodes : snapped;
      const settle = {};
      for (const item of placed) {
        const shown = live.get(item.id);
        if (!shown) continue;
        const ox = shown.x - item.x;
        const oy = shown.y - item.y;
        if (Math.abs(ox) >= 0.5 || Math.abs(oy) >= 0.5) settle[item.id] = { x: ox, y: oy };
      }
      state.settle = Object.keys(settle).length ? settle : null;
      state.settleToken += 1;
      if (snapped !== session.board.nodes) commit({ ...session.board, nodes: snapped }, selection, 'Posizione aggiornata.');
      else publish();
    } else {
      session.selected = firstMonth ? selection : nodeSelection([node.id]);
      publish();
      if (!firstMonth && event.pointerType === 'touch' && !state.connectMode) openEditor('node', node.id);
    }
  }

  function cancelGesture() {
    drag = null;
    state.connection = null;
    state.previewNodes = null;
    state.marquee = null;
    state.panning = false;
    publish();
  }

  function beginConnection(node, side, event) {
    event.preventDefault();
    event.stopPropagation();
    state.connection = { from: node.id, side, pointerId: event.pointerId, point: null, targetId: null };
    session.selected = { kind: 'node', id: node.id };
    state.status = 'Trascina fino a un altro elemento.';
    publish();
  }

  function previewConnection(clientX, clientY, targetId) {
    if (!state.connection) return;
    const point = worldFrom(clientX, clientY);
    const valid = state.connection.targets?.has(targetId) ?? canConnect(session.board, state.connection.from, targetId);
    const accepted = valid ? targetId : null;
    state.connection = { ...state.connection, point, targetId: accepted };
    publish();
  }

  function finishConnection(clientX, clientY, targetId, onBoard) {
    if (!state.connection) return;
    const { transferId, endpoint, targets } = state.connection;
    if (transferId) {
      state.connection = null;
      const transfer = session.board.transfers.find(({ id }) => id === transferId);
      if (!transfer || !targets.has(targetId)) return publish();
      const next = { ...transfer, [endpoint]: targetId };
      if (!canReconnect(session.board, transfer, next.from, next.to)) return publish();
      const transfers = session.board.transfers.map((item) => item === transfer ? next : item);
      commit({ ...session.board, transfers }, { kind: 'transfer', id: transferId }, 'Collegamento aggiornato.');
      return;
    }
    const origin = session.board.nodes.find(({ id }) => id === state.connection.from);
    state.connection = null;
    setConnectMode(false);
    if (!targetId || !canConnect(session.board, origin.id, targetId)) {
      publish();
      if (!targetId && onBoard) {
        requestFocus('node-' + origin.id);
        openNewNode({ position: worldFrom(clientX, clientY), originId: origin.id, anchor: { x: clientX, y: clientY } });
        return;
      }
      setStatus('Collegamento annullato.');
      return;
    }
    const target = session.board.nodes.find(({ id }) => id === targetId);
    const transfer = makeTransfer(origin, target);
    if (nodeIsAccount(origin) && nodeIsAccount(target)) return openTransferDraft(transfer, { x: clientX, y: clientY });
    const marked = { transfers: [transfer.id] };
    markEntering(marked);
    if (commit({ ...session.board, transfers: [...session.board.transfers, transfer] }, { kind: 'transfer', id: transfer.id }, 'Collegamento creato.')) {
      requestFocus('edge-' + transfer.id);
      publish();
    } else clearEntering(marked);
  }

  function beginPan(event) {
    drag = { kind: 'canvas', startX: event.clientX, startY: event.clientY, x: state.camera.x, y: state.camera.y, pointerId: event.pointerId };
    state.panning = true;
    session.selected = null;
    publish();
  }

  function updatePan(event) {
    if (drag?.kind !== 'canvas') return;
    state.camera = { ...state.camera, x: drag.x + event.clientX - drag.startX, y: drag.y + event.clientY - drag.startY };
    paintCamera();
  }

  function endPan() {
    if (drag?.kind !== 'canvas') return;
    drag = null;
    state.panning = false;
    saveCamera();
    publish();
  }

  function beginMarquee(event) {
    drag = { kind: 'selection', startX: event.clientX, startY: event.clientY, pointerId: event.pointerId };
  }

  function updateMarquee(bounds, frame) {
    if (drag?.kind !== 'selection') return;
    state.marquee = {
      left: bounds.left - frame.left, top: bounds.top - frame.top,
      width: bounds.right - bounds.left, height: bounds.bottom - bounds.top,
    };
    publish();
  }

  function endMarquee(ids) {
    drag = null;
    state.marquee = null;
    session.selected = nodeSelection(ids);
    setStatus(ids.length ? 'Nodi selezionati: ' + ids.length + '.' : 'Selezione rimossa.');
  }

  function moveSelection(node, dx, dy) {
    const selection = selectionForMove(session.selected, node);
    const nodes = moveNodes(session.board.nodes, selection, dx, dy);
    if (nodes === session.board.nodes) return false;
    if (!commit({ ...session.board, nodes }, selection, 'Posizione aggiornata.')) return false;
    requestFocus('node-' + node.id);
    publish();
    return true;
  }

  function selectOnly(node) {
    session.selected = { kind: 'node', id: node.id };
    publish();
  }

  function centerOn(node) {
    if (!viewportApi) return;
    const measure = viewportApi.measure();
    const areas = visibleAreas(measure.frame, measure.overlays);
    const area = areas[0] ?? { left: 0, top: 0, right: measure.frame.width, bottom: measure.frame.height };
    const centerX = measure.frame.left + (area.left + area.right) / 2;
    const centerY = measure.frame.top + (area.top + area.bottom) / 2;
    const size = node.style ? { width: 320, height: 84 } : nodeSize(node);
    state.camera = {
      ...state.camera,
      x: centerX - measure.frame.left - (node.x + size.width / 2) * state.camera.zoom,
      y: centerY - measure.frame.top - (node.y + size.height / 2) * state.camera.zoom,
    };
    saveCamera();
    publishCamera();
  }

  function displayCurrencyKey() {
    return 'cashflow-studio.display-currency.' + session.archive.activeId;
  }

  function loadDisplayCurrency() {
    try {
      const saved = JSON.parse(localStorage.getItem(displayCurrencyKey()) ?? 'null');
      if (saved && CURRENCY_CODES.has(saved.code) && Number.isFinite(saved.rate) && saved.rate > 0 && saved.rate <= 100000) {
        state.currencyCode = saved.code;
        state.currencyRate = saved.code === 'EUR' ? 1 : saved.rate;
        state.formatter = new Intl.NumberFormat('it-IT', { style: 'currency', currency: saved.code });
        return;
      }
    } catch {
      // Una preferenza non disponibile non cambia l’unità contabile.
    }
    state.currencyCode = 'EUR';
    state.currencyRate = 1;
    state.formatter = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
  }

  function applyCurrency(code, rateRaw) {
    if (!CURRENCY_CODES.has(code)) throw new RangeError('Scegli una valuta supportata.');
    if (session.getPrivacy() && code !== 'EUR') throw new Error('Mostra gli importi per inserire e verificare il tasso.');
    const rate = code === 'EUR' ? 1 : parseDecimal(rateRaw, 'Tasso', .000001, 100000, 6);
    try {
      localStorage.setItem(displayCurrencyKey(), JSON.stringify({ code, rate }));
    } catch {
      // La scelta vale per la sessione corrente.
    }
    state.currencyCode = code;
    state.currencyRate = rate;
    state.formatter = new Intl.NumberFormat('it-IT', { style: 'currency', currency: code });
    state.currencyOpen = false;
    publish();
  }

  async function replayScenario(source, destination, restore) {
    const action = source.at(-1);
    const ok = await changeScenario((storage) => restore
      ? storage.restoreScenario(action.deletedScenario, action.index)
      : storage.deleteScenario(action.deletedScenario.id), true, true);
    if (ok) {
      destination.push(source.pop());
      publish();
    }
  }

  async function changeScenario(operation, replaceBoard = true, keepHistory = false) {
    if (session.scenarioChanging) return false;
    session.scenarioChanging = true;
    state.scenarioBusy = true;
    publish();
    try {
      await session.runScenario(operation, replaceBoard);
      state.renaming = null;
      if (replaceBoard) {
        state.canvas = { ...state.canvas, open: false };
        loadDisplayCurrency();
        if (!keepHistory) {
          history = [];
          future = [];
        }
        drag = null;
        state.previewNodes = null;
        state.connection = null;
        state.connectMode = false;
        state.connectFrom = null;
        state.panning = false;
        state.marquee = null;
        state.editor = null;
        state.newNode = null;
        session.selected = null;
        state.needsFit += 1;
      }
      state.scenarioEditor = null;
      const active = session.getScenarios().activeId;
      requestFocus('scenario-tab-' + active);
      return true;
    } catch (error) {
      if (state.scenarioEditor) state.scenarioEditor = { ...state.scenarioEditor, error: error.message };
      else state.status = error.message;
      return false;
    } finally {
      session.scenarioChanging = false;
      state.scenarioBusy = false;
      publish();
    }
  }

  async function activateScenario(id) {
    if (!state.ready) await readyPromise;
    if (id === session.archive.activeId) return true;
    state.renaming = null;
    return changeScenario((storage) => storage.activateScenario(id));
  }

  function downloadBackup() {
    const json = JSON.stringify(session.createBackup(), null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cashflow-studio-backup.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function confirmRestore() {
    if (!state.backupPending || state.backupRestoring) return;
    state.backupRestoring = true;
    state.backupStatus = 'Ripristino…';
    publish();
    const previous = structuredClone(session.board);
    const saved = await session.restoreBackup(state.backupPending);
    state.backupRestoring = false;
    if (!saved) {
      state.backupStatus = 'Ripristino non riuscito. La board corrente è ancora disponibile.';
      requestFocus('restore-backup');
      publish();
      return;
    }
    history.push(previous);
    if (history.length > 60) history.shift();
    future = [];
    session.selected = null;
    state.connectMode = false;
    state.connectFrom = null;
    state.editor = null;
    state.newNode = null;
    state.backupPending = null;
    state.backupOpen = false;
    state.needsFit += 1;
    state.status = 'Board ripristinata.';
    publish();
  }

  function currencyDirty(current) {
    return isCurrencyDirty(
      { code: state.currencyCode, rate: state.currencyCode === 'EUR' ? '' : String(state.currencyRate).replace('.', ',') },
      current,
    );
  }

  const api = {
    motion,
    money,
    acknowledgeEnter() {
      if (!state.enterNodes.size && !state.enterEdges.size) return;
      for (const id of state.enterNodes) motion.consumeNode(id);
      for (const id of state.enterEdges) motion.consumeTransfer(id);
      state.enterNodes = new Set();
      state.enterEdges = new Set();
      publish();
    },
    validateScenarioName,
    isCurrencyDirty,
    currencyDirty,
    get dragging() { return drag; },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      if (!snapshot) publish();
      return snapshot;
    },
    subscribeCamera(listener) {
      cameraListeners.add(listener);
      return () => cameraListeners.delete(listener);
    },
    getCamera() {
      return cameraSnapshot;
    },
    seedPerformanceBoard(count) {
      const nodes = [];
      for (let index = 0; index < count; index += 1) {
        const node = makeNode(index % 5 === 0 ? 'source' : 'bank', 80 + (index % 10) * 180, 80 + Math.floor(index / 10) * 120);
        node.name = 'Nodo ' + (index + 1);
        if (node.type === 'bank') node.openingCents = 100000 + index * 1000;
        nodes.push(node);
      }
      state.settle = null;
      state.enterNodes = new Set();
      state.enterEdges = new Set();
      return commit({ nodes, transfers: [] }, null, 'Misura', false);
    },
    introduceMeasuredNode() {
      const node = makeNode('expense', 220, 220);
      node.name = 'Misura';
      const marked = { nodes: [node.id] };
      markEntering(marked);
      const ok = commit({ ...session.board, nodes: [...session.board.nodes, node], transfers: session.board.transfers }, { kind: 'node', id: node.id }, 'Misura');
      if (!ok) clearEntering(marked);
      return ok;
    },
    nudgeMeasuredBalance() {
      let nudged = false;
      const nodes = session.board.nodes.map((node) => {
        if (nudged || node.type !== 'bank') return node;
        nudged = true;
        return { ...node, openingCents: node.openingCents + 250000 };
      });
      return commit({ ...session.board, nodes }, session.selected, 'Misura');
    },
    registerViewport(next) {
      viewportApi = next;
      if (!cameraRestored && next) {
        const frame = next.measure().frame;
        state.camera = { x: frame.width / 2 - WORLD.width / 2, y: frame.height / 2 - WORLD.height / 2, zoom: 1 };
        saveCamera();
        cameraRestored = true;
        publishCamera();
      }
      return () => { if (viewportApi === next) viewportApi = null; };
    },
    loadCamera,
    setCamera,
    selectTransfer(id) {
      session.selected = { kind: 'transfer', id };
      publish();
    },
    toggleNode(node) {
      const ids = session.selected?.kind === 'node' ? new Set(session.selected.ids ?? [session.selected.id]) : new Set();
      if (ids.has(node.id)) ids.delete(node.id);
      else ids.add(node.id);
      session.selected = nodeSelection([...ids], node.id);
      setStatus(ids.size ? 'Nodi selezionati: ' + ids.size + '.' : 'Selezione rimossa.');
    },
    async initialize() {
      const desktop = matchMedia('(min-width: 1024px)');
      if (!desktop.matches) {
        await new Promise((resolve) => {
          const onChange = () => {
            if (!desktop.matches) return;
            desktop.removeEventListener('change', onChange);
            resolve();
          };
          desktop.addEventListener('change', onChange);
        });
      }
      try {
        const healthy = await session.initialize({
          validate,
          createDemo: makeDemoBoard,
          onError: () => setStatus('Le modifiche non sono state salvate. Scarica un backup per conservarle.'),
        });
        state.ready = true;
        loadDisplayCurrency();
        if (session.readOnly) state.status = 'Archivio in sola lettura. Puoi esportare gli scenari leggibili dal menu Backup.';
        else if (!healthy) state.status = 'Non tutti i dati locali sono stati letti. Puoi ripristinare da un file di backup.';
      } finally {
        state.ready = true;
        resolveReady();
        publish();
      }
    },
    setStatus,
    commit,
    undo,
    redo,
    setZoom,
    fitSelection,
    reveal,
    worldFrom,
    toggleConnect,
    chooseConnectionNode,
    openEditor,
    closeEditor,
    patchEditor,
    applyEditor,
    duplicateFlow,
    cancelFlowCopy,
    openNewNode,
    closeNewNode,
    createNode,
    toggleText(keyboard) {
      if (state.editor && !applyEditor(false)) return;
      state.textMode = !state.textMode;
      state.connectMode = false;
      state.connectFrom = null;
      session.selected = null;
      if (keyboard && state.textMode) {
        const { frame } = viewportApi.measure();
        const { x, y } = worldFrom(frame.left + frame.width / 2, frame.top + frame.height / 2);
        state.textDraft = { ...textPosition(x, y), style: 'body', text: '' };
        state.textMode = false;
      }
      publish();
    },
    editText(note) {
      state.textMode = false;
      state.connectMode = false;
      state.connectFrom = null;
      session.selected = null;
      state.newNode = null;
      state.textDraft = note;
      publish();
    },
    saveText(note, remove = false) {
      const notes = session.board.boardTexts ?? [];
      const next = remove ? notes.filter(item => item.id !== note.id)
        : notes.some(item => item.id === note.id)
          ? notes.map(item => item.id === note.id ? note : item)
          : [...notes, note];
      if (commit({ ...session.board, boardTexts: next }, null, remove ? 'Testo eliminato.' : 'Testo salvato.')) {
        state.textDraft = null;
        publish();
      }
    },
    deleteSelection,
    beginNodeDrag,
    updateNodeDrag,
    endNodeDrag,
    cancelGesture,
    beginReconnect(transferId, endpoint, event) {
      const transfer = session.board.transfers.find(({ id }) => id === transferId);
      if (!transfer || drag || state.connection || session.readOnly) return;
      const fixed = endpoint === 'from' ? transfer.to : transfer.from;
      const targets = new Set(session.board.nodes.filter(({ id }) => id !== transfer[endpoint]
        && canReconnect(session.board, transfer, endpoint === 'from' ? id : fixed, endpoint === 'to' ? id : fixed))
        .map(({ id }) => id));
      session.selected = { kind: 'transfer', id: transferId };
      state.connection = { transferId, endpoint, targets, pointerId: event.pointerId };
      previewConnection(event.clientX, event.clientY, null);
    },
    beginConnection,
    previewConnection,
    finishConnection,
    beginPan,
    updatePan,
    endPan,
    beginMarquee,
    updateMarquee,
    endMarquee,
    moveSelection,
    selectOnly(node) {
      selectOnly(node);
    },
    centerOn,
    toggleNodes(open) {
      state.nodesOpen = open;
      publish();
    },
    togglePrivacy() {
      session.togglePrivacy();
    },
    openBackup() {
      backupRead += 1;
      state.backupPending = null;
      state.backupStatus = '';
      state.backupOpen = true;
      state.currencyOpen = false;
      state.scenarioEditor = null;
      publish();
    },
    closeBackup() {
      backupRead += 1;
      state.backupOpen = false;
      state.backupPending = null;
      publish();
    },
    downloadBackup,
    async readBackupFile(file) {
      const read = ++backupRead;
      state.backupPending = null;
      state.backupStatus = file ? 'Verifica del file…' : '';
      publish();
      if (!file) return;
      try {
        const restored = session.readBackup(JSON.parse(await file.text()));
        if (read !== backupRead) return;
        state.backupPending = restored;
        state.backupStatus = 'Backup valido.';
      } catch {
        if (read !== backupRead) return;
        state.backupStatus = 'File non valido o versione non supportata.';
      }
      publish();
    },
    confirmRestore,
    toggleCurrency() {
      state.currencyOpen = !state.currencyOpen;
      if (state.currencyOpen) {
        state.backupOpen = false;
        state.scenarioEditor = null;
      }
      publish();
    },
    closeCurrency() {
      state.currencyOpen = false;
      publish();
    },
    applyCurrency,
    openScenarioEditor(action) {
      const { activeId, scenarios } = session.archive;
      const active = scenarios.find(({ id }) => id === activeId);
      state.renaming = null;
      state.scenarioEditor = {
        action,
        name: action === 'copy' ? (active.name + ' (copia)').slice(0, 60) : '',
        initialName: action === 'copy' ? (active.name + ' (copia)').slice(0, 60) : '',
        keepLinks: true,
        error: '',
        busy: false,
      };
      state.backupOpen = false;
      state.currencyOpen = false;
      publish();
    },
    closeScenarioEditor() {
      if (session.scenarioChanging) return;
      state.scenarioEditor = null;
      publish();
    },
    patchScenarioEditor(patch) {
      if (!state.scenarioEditor) return;
      state.scenarioEditor = { ...state.scenarioEditor, ...patch, error: patch.error ?? '' };
      publish();
    },
    async submitScenarioEditor() {
      const editor = state.scenarioEditor;
      if (!editor) return;
      const name = editor.name.trim();
      const nameError = validateScenarioName(name);
      if (nameError) {
        state.scenarioEditor = { ...editor, error: nameError };
        publish();
        return;
      }
      state.scenarioEditor = { ...editor, busy: true };
      publish();
      if (editor.action === 'copy') {
        const { activeId, scenarios } = session.archive;
        const source = scenarios.find(({ id }) => id === activeId);
        const copy = duplicateBoard(session.board);
        const initial = editor.keepLinks ? copy : { ...copy, transfers: [] };
        await changeScenario((storage) => storage.createScenario(name, initial, { name: source.name, board: copy }));
      } else {
        await changeScenario((storage) => storage.createScenario(name));
      }
    },
    createDemoScenario() {
      return changeScenario((storage) => storage.createScenario('Demo', makeDemoBoard()));
    },
    async deleteScenario() {
      const { activeId, scenarios } = session.archive;
      if (scenarios.length <= 1) return;
      const index = scenarios.findIndex(({ id }) => id === activeId);
      const deletedScenario = { ...scenarios[index], board: structuredClone(session.board) };
      if (await changeScenario((storage) => storage.deleteScenario(activeId), true, true)) {
        history.push({ deletedScenario, index });
        if (history.length > 60) history.shift();
        future = [];
        publish();
      }
    },
    activateScenario,
    startRename() {
      const { activeId, scenarios } = session.archive;
      const active = scenarios.find(({ id }) => id === activeId);
      state.renaming = { id: activeId, name: active.name };
      publish();
    },
    cancelRename() {
      state.renaming = null;
      publish();
    },
    patchRename(name) {
      if (!state.renaming) return;
      state.renaming = { ...state.renaming, name };
      publish();
    },
    submitRename() {
      if (!state.renaming?.name.trim()) return false;
      const { id, name } = state.renaming;
      return changeScenario((storage) => storage.renameScenario(id, name.trim()), false);
    },
    openCanvas() {
      if (state.canvas.open) {
        state.canvas = { ...state.canvas, open: false };
        publish();
        return;
      }
      state.canvas = { open: true, start: state.projectionStart, targets: [''], index: 0 };
      requestFocus('canvas-target-0-picker');
      publish();
    },
    closeCanvas() {
      state.canvas = { ...state.canvas, open: false };
      publish();
    },
    setCanvasStart(start) {
      const first = monthIndex(start);
      const targets = state.canvas.targets.map((target) => {
        if (!target) return '';
        const offset = monthIndex(target) - first;
        return offset < 0 || offset >= 120 ? '' : target;
      });
      state.canvas = { ...state.canvas, start, targets };
      state.projectionStart = start;
      const target = targets[state.canvas.index];
      if (target) {
        state.horizon = monthIndex(target) - first + 1;
        state.periodChoice = String(state.horizon);
      }
      publish();
    },
    setCanvasTarget(index, value) {
      const targets = state.canvas.targets.slice();
      targets[index] = value;
      state.canvas = { ...state.canvas, targets, index };
      publish();
    },
    addCanvasTarget() {
      state.canvas = { ...state.canvas, targets: [...state.canvas.targets, ''], index: state.canvas.targets.length };
      publish();
    },
    removeCanvasTarget(index) {
      const targets = state.canvas.targets.filter((_, item) => item !== index);
      let next = state.canvas.index;
      if (index < next) next -= 1;
      else if (next >= targets.length) next = targets.length - 1;
      state.canvas = { ...state.canvas, targets, index: next };
      publish();
    },
    showCanvasTarget(index) {
      state.canvas = { ...state.canvas, index };
      publish();
    },
    setHorizon(start, months) {
      simulateBoard(session.board, months, start);
      state.projectionStart = start;
      state.horizon = months;
      state.simulationStatus = '';
      publish();
    },
    setSimulationStatus(message) {
      state.simulationStatus = message;
      publish();
    },
    setPeriod(choice) {
      state.periodChoice = choice;
      publish();
    },
    openPanel(month) {
      if (month !== undefined) state.periodChoice = String(month);
      state.panel = panelReducer(state.panel, 'open');
      requestFocus('projection-length');
      publish();
    },
    openDetails() {
      publish();
      return state.canvas;
    },
    openTable() {
      state.movementsOpen = true;
      this.openSimulationDetails(true);
    },
    openSimulationDetails(fromTable = false) {
      const canvas = state.canvas;
      const target = canvas.targets[canvas.index];
      if (canvas.open && target && canvas.start) {
        try {
          const months = monthIndex(target) - monthIndex(canvas.start) + 1;
          if (months >= 1 && months <= 120) {
            state.horizon = months;
            state.projectionStart = canvas.start;
            state.periodChoice = String(months);
          }
        } catch {
          // Un orizzonte non valido lascia il pannello sui valori già scelti.
        }
      } else if (fromTable && !state.periodChoice) state.periodChoice = '1';
      state.panel = panelReducer(state.panel, 'open');
      requestFocus('projection-length');
      publish();
    },
    adoptCanvasHorizon(months, start) {
      state.horizon = Math.max(state.horizon, months);
      state.projectionStart = start;
      state.periodChoice = String(months);
      state.panel = panelReducer(state.panel, 'open');
      requestFocus('projection-length');
      publish();
    },
    closePanel() {
      state.panel = panelReducer(state.panel, 'close');
      publish();
    },
    togglePanel() {
      state.panel = panelReducer(state.panel, 'toggle');
      publish();
    },
    collapsePanel() {
      state.panel = panelReducer(state.panel, 'escape');
      publish();
    },
    resizePanel(key) {
      const height = resizeByKey(key, state.panel.height, globalThis.innerHeight || 900);
      if (height === null) return false;
      state.panel = { ...state.panel, height };
      publish();
      return true;
    },
    setPanelHeight(height) {
      state.panel = { ...state.panel, height: clampPanelHeight(height, globalThis.innerHeight || 900) };
      publish();
    },
    clampPanel() {
      state.panel = { ...state.panel, height: clampPanelHeight(state.panel.height, globalThis.innerHeight || 900) };
      publish();
    },
    note(message) {
      state.status = message;
      publish();
    },
    clearSelection() {
      if (session.selected) {
        session.selected = null;
        publish();
      }
    },
    escapeBoard() {
      setConnectMode(false);
      if (state.connection) {
        state.connection = null;
        publish();
      }
      if (drag?.kind === 'node') {
        const id = drag.id;
        drag = null;
        state.previewNodes = null;
        requestFocus('node-' + id);
        publish();
      } else if (drag?.kind === 'selection') {
        drag = null;
        state.marquee = null;
        publish();
      }
      if (session.selected) session.selected = null;
      state.nodesOpen = true;
      publish();
    },
    snap,
    GRID,
  };
  loadCamera();
  publish();
  return api;
}

export { makeDemoBoard };
