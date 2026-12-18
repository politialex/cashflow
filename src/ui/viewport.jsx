import { createPortal } from 'react-dom';
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { createElement as h, memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { baseBoardMonth, canvasProjectionState, describeCards, describeEdges } from '../board-view.js';
import { GRID, textPosition } from '../board-geometry.js';
import { accountTypes, flowOrder, isZeroFixedTransfer } from '../../public/board-model.js';
import { duration, prefersReducedMotion } from '../motion-tokens.js';
import { BoardEdges, BoardNodes } from './scene.jsx';
import { EmptyState } from '../ui-lab-primitives.js';

function useDocumentTheme() {
  return useSyncExternalStore(
    (notify) => {
      const observer = new MutationObserver(notify);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      return () => observer.disconnect();
    },
    () => document.documentElement.getAttribute('data-theme') || 'dark',
    () => 'dark',
  );
}

// Measure only at press time. Wide hit strokes can overlap on parallel lanes.
// Sample by SVG arc length, then refine the closest interval in screen space.
function edgeAtPointer({ clientX, clientY }) {
  let best = null;
  for (const path of document.elementsFromPoint(clientX, clientY)) {
    if (!path.matches('.edge-hit')) continue;
    const matrix = path.getScreenCTM();
    const length = path.getTotalLength();
    if (!matrix || !length) continue;
    const steps = Math.min(96, Math.max(12, Math.ceil(length * matrix.a / 8)));
    let distance = Infinity;
    let fraction = 0;
    function sample(t) {
      const point = path.getPointAtLength(t * length).matrixTransform(matrix);
      const d = Math.hypot(point.x - clientX, point.y - clientY);
      if (d < distance) {
        distance = d;
        fraction = t;
      }
    }
    for (let i = 0; i <= steps; i++) sample(i / steps);
    for (let step = 0.5 / steps; step > 0.0001; step /= 2) {
      const center = fraction;
      sample(Math.max(0, center - step));
      sample(Math.min(1, center + step));
    }
    if (!best || distance < best.distance) {
      const endpoint = fraction < 1 / 3 ? 'from' : fraction > 2 / 3 ? 'to' : null;
      best = { id: path.closest('.edge-group').dataset.id, endpoint, distance };
    }
  }
  return best;
}

// Consume the one-render connection marker once. Saving and focus changes can
// publish again while the same stroke is travelling.
function useConnectionFeedback(snap, month, cards, gesturing) {
  const context = [snap.activeId, snap.privacy, snap.currencyCode, snap.currencyRate,
    snap.canvas.open, snap.canvas.start, snap.canvas.index, snap.projectionStart].join('|');
  const previous = useRef(null);
  const sequence = useRef(0);
  const [feedback, setFeedback] = useState(null);
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = { board: snap.board, context, month, cards };
    if (!last || last.board === snap.board || !snap.enterEdges.size || last.context !== context || gesturing) return;
    const link = snap.board.transfers.find(({ id }) => snap.enterEdges.has(id));
    if (!link || (isZeroFixedTransfer(link) && [link.from, link.to].every((id) =>
      accountTypes.has(snap.board.nodes.find((node) => node.id === id)?.type)))) return;
    const changed = new Map();
    if (!snap.privacy) {
      const oldBalances = new Map(last.month.nodes.map((node) => [node.id, node.balance]));
      const oldLabels = new Map(last.cards.filter((card) => card.account).map((card) => [card.id, card.balance]));
      for (const node of month.nodes) {
        if (oldLabels.has(node.id) && oldBalances.get(node.id) !== node.balance) {
          changed.set(node.id, oldLabels.get(node.id));
        }
      }
    }
    setFeedback({ context, board: snap.board, link, changed, key: ++sequence.current, reduced: prefersReducedMotion() });
  });
  const active = feedback && feedback.context === context && feedback.board === snap.board && !gesturing;
  useLayoutEffect(() => {
    if (!feedback) return;
    const clear = () => setFeedback(null);
    if (!active) return clear();
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    preference.addEventListener('change', clear);
    const timeout = setTimeout(clear, (duration.fast + 2 * duration.slow + duration.base) * 1000);
    return () => {
      clearTimeout(timeout);
      preference.removeEventListener('change', clear);
    };
  }, [feedback, active]);
  return active ? feedback : null;
}

const BoardScene = memo(function BoardScene({ store, snap, viewportRef, edgePress, intro }) {
  const [hoveredId, setHoveredId] = useState(null);
  const board = snap.board;
  const gesturing = Boolean(snap.previewNodes || snap.panning || snap.connection);
  const projection = canvasProjectionState(board, snap.canvas);
  const month = projection.projection ?? baseBoardMonth(board, snap.projectionStart);
  const positions = snap.previewNodes ? new Map(snap.previewNodes.map((node) => [node.id, node])) : null;
  const previewNodes = snap.previewNodes ?? board.nodes;
  const money = (cents) => store.money(cents);
  const settle = snap.settle ? new Map(Object.entries(snap.settle)) : null;
  const cards = board.nodes.length ? describeCards({
    board: { ...board, nodes: previewNodes },
    month, selection: snap.selection, money, percent: snap.percent,
    projected: Boolean(projection.projection), positions, enteringNodes: snap.enterNodes,
    settle, settleToken: snap.settleToken,
  }) : [];
  const feedback = useConnectionFeedback(snap, month, cards, gesturing);
  if (feedback) {
    for (const card of cards) {
      if (card.id === feedback.link.to) card.arrival = feedback;
      if (!snap.privacy && feedback.changed.has(card.id)) card.receipt = feedback;
    }
  }
  const cardRanks = intro ? intro.ranks : null;
  const edgeModel = describeEdges({
    board, month, selection: snap.selection, money, positions,
    preview: snap.connection?.point ? snap.connection : null,
    enteringEdges: snap.enterEdges,
  });
  useEffect(() => { if (gesturing) setHoveredId(null); }, [gesturing]);
  const selected = edgeModel.edges.find((edge) => edge.selected);
  function onPort(event, id, side) {
    const node = board.nodes.find((item) => item.id === id);
    viewportRef.current.setPointerCapture(event.pointerId);
    store.beginConnection(node, side, event);
  }
  return h('div', { className: 'board-scene' },
    h(BoardEdges, {
      edges: edgeModel.edges,
      feedback,
      intro: cardRanks,
      previewPath: edgeModel.previewPath,
      previewArrow: edgeModel.previewArrow,
      movingId: snap.connection?.transferId,
      hoveredId: gesturing ? null : hoveredId,
      privacy: snap.privacy,
      onEdgePointerDown: (event) => {
        event.stopPropagation();
        if (!event.isPrimary || event.button !== 0 || store.dragging || snap.connection) return;
        const hit = edgeAtPointer(event);
        if (!hit) return;
        event.preventDefault();
        document.getElementById('edge-' + hit.id)?.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        edgePress.current = { ...hit, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      },
      onEdgeClick: (event, edge) => {
        event.stopPropagation();
        const id = edgeAtPointer(event)?.id ?? edge.id;
        if (event.pointerType === 'touch') store.openEditor('transfer', id, { x: event.clientX, y: event.clientY });
        else store.selectTransfer(id);
      },
      onEdgeKeyDown: (event, edge) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (!event.repeat) store.openEditor('transfer', edge.id);
      },
      onEdgeDoubleClick: (event, edge) => {
        event.stopPropagation();
        store.openEditor('transfer', edgeAtPointer(event)?.id ?? edge.id, { x: event.clientX, y: event.clientY });
      },
    }),
    selected && !snap.editor && ['from', 'to'].map((endpoint) => {
      const active = snap.connection?.endpoint === endpoint;
      const anchor = endpoint === 'from' ? selected.start : selected.end;
      const side = selected[endpoint + 'Side'];
      const point = active ? snap.connection.point : anchor;
      const short = Math.hypot(selected.end.x - selected.start.x, selected.end.y - selected.start.y) < 90;
      return h('span', {
        key: endpoint, 'aria-hidden': true, 'data-endpoint': endpoint,
        className: 'edge-grip ' + (active ? 'active' : short ? 'compact' : side),
        title: endpoint === 'from' ? 'Cambia partenza' : 'Cambia arrivo',
        style: { left: point.x, top: point.y },
        onPointerDown: (event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.stopPropagation();
          event.preventDefault();
          viewportRef.current.setPointerCapture(event.pointerId);
          store.beginReconnect(selected.id, endpoint, event);
        },
      });
    }),
    board.boardTexts?.map(note => note.id !== snap.textDraft?.id && <BoardText key={note.id} note={note} store={store} />),
    h('div', { id: 'board-nodes', role: 'group', 'aria-label': 'Nodi' },
      h(BoardNodes, {
        cards: snap.connection?.targets ? cards.map((card) => ({ ...card, compatible: snap.connection.targets.has(card.id) })) : cards,
        intro: cardRanks,
        privacy: snap.privacy,
        connectTargetId: snap.connection?.targetId,
        gesturing,
        resetKey: (snap.activeId || '') + (snap.privacy ? ':private' : ''),
        onHover: setHoveredId,
        onPort,
        onPointerDown: (event, card) => {
          const node = board.nodes.find((item) => item.id === card.id);
          if (!node || event.button !== 0 || event.target.closest('.node-port')) return;
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          store.beginNodeDrag(node, event);
        },
        onPointerMove: (event, card) => {
          const node = board.nodes.find((item) => item.id === card.id);
          if (!node) return;
          const switched = store.updateNodeDrag(node, event);
          if (switched === 'connect') {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
            viewportRef.current.setPointerCapture(event.pointerId);
          }
        },
        onPointerUp: (event, card) => {
          const node = board.nodes.find((item) => item.id === card.id);
          if (node) store.endNodeDrag(node, event);
        },
        onLostPointerCapture: (event) => {
          if (store.dragging?.kind === 'node' && store.dragging.pointerId === event.pointerId) store.cancelGesture();
        },
        onDoubleClick: (event, card) => {
          event.stopPropagation();
          store.openEditor('node', card.id, { x: event.clientX, y: event.clientY });
        },
        onClick: (event, card) => {
          if (store.getSnapshot().connectMode) {
            const node = board.nodes.find((item) => item.id === card.id);
            if (node) store.chooseConnectionNode(node);
            return;
          }
          const selection = store.getSnapshot().selection;
          if (event.shiftKey || selection?.kind !== 'node' || selection.id !== card.id) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const canvas = viewportRef.current.getBoundingClientRect();
          if (rect.left < canvas.left || rect.top < canvas.top || rect.right > canvas.right || rect.bottom > canvas.bottom) {
            store.reveal({ left: rect.left - 10, top: rect.top - 10, right: rect.right + 10, bottom: rect.bottom + 10,
              width: rect.width + 20, height: rect.height + 20 });
          }
        },
        onKeyDown: (event, card) => {
          if (event.target !== event.currentTarget) return;
          const node = board.nodes.find((item) => item.id === card.id);
          if (!node) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (event.repeat) return;
            if (store.getSnapshot().connectMode) store.chooseConnectionNode(node);
            else if (event.shiftKey) store.toggleNode(node);
            else store.openEditor('node', node.id, null, event.altKey && ['expense', 'source'].includes(node.type));
            return;
          }
          const direction = { ArrowLeft: [-GRID, 0], ArrowRight: [GRID, 0], ArrowUp: [0, -GRID], ArrowDown: [0, GRID] }[event.key];
          if (!direction) return;
          event.preventDefault();
          const scale = event.shiftKey ? 3 : 1;
          store.moveSelection(node, direction[0] * scale, direction[1] * scale);
        },
      })));
});

const OVERLAYS = ['nodes-panel', 'board-map-controls', 'board-toolbar', 'board-header', 'open-simulation', 'canvas-simulation', 'simulation'];

export function measureViewport(element) {
  const frame = element.getBoundingClientRect();
  return {
    frame,
    overlays: OVERLAYS.map((id) => document.getElementById(id)?.getBoundingClientRect()).filter((rect) => rect && rect.width && rect.height),
    scrollTo: (x, y) => element.scrollTo(x, y),
  };
}

export function BoardViewport({ store, snap }) {
  const ref = useRef(null);
  const edgePress = useRef(null);
  const camera = useSyncExternalStore(store.subscribeCamera, store.getCamera, store.getCamera);
  const themeName = useDocumentTheme();
  const planeKey = (snap.activeId || 'board') + '/' + themeName;
  const initialFlow = useRef(null);
  if (snap.ready && initialFlow.current === null) {
    initialFlow.current = snap.board.nodes.length
      ? { activeId: snap.activeId, ranks: flowOrder(snap.board) }
      : false;
  }
  useEffect(() => {
    if (initialFlow.current && initialFlow.current.activeId !== snap.activeId) initialFlow.current = false;
  }, [snap.activeId]);
  const intro = initialFlow.current?.activeId === snap.activeId ? initialFlow.current : null;
  const planeRef = useRef(null);
  const seenPlane = useRef(planeKey);
  const ghostRef = useRef(null);
  if (planeRef.current && seenPlane.current !== planeKey && !prefersReducedMotion()) {
    const ghost = planeRef.current.cloneNode(true);
    ghost.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    ghost.setAttribute('aria-hidden', 'true');
    ghost.classList.add('board-plane-ghost');
    ghost.style.pointerEvents = 'none';
    ghostRef.current = ghost;
  }
  if (seenPlane.current !== planeKey) seenPlane.current = planeKey;
  useLayoutEffect(() => {
    const ghost = ghostRef.current;
    const host = planeRef.current;
    if (!ghost || !host?.parentElement) return undefined;
    ghostRef.current = null;
    host.parentElement.appendChild(ghost);
    const fade = 'cubic-bezier(0.2, 0, 0, 1)';
    host.style.opacity = '0';
    const enter = host.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: fade, fill: 'both' });
    const exit = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: fade, fill: 'both' });
    const finish = () => {
      ghost.remove();
      host.style.opacity = '';
    };
    exit.onfinish = finish;
    return () => {
      ghost.remove();
      enter.cancel();
      exit.cancel();
      host.style.opacity = '';
    };
  }, [planeKey]);
  const gridFrame = useRef(0);
  const gridSample = useRef(null);
  const gridMedia = useRef(null);
  const gridMotion = useRef(null);

  useLayoutEffect(() => store.registerViewport({
    measure: () => measureViewport(ref.current),
    element: ref.current,
  }), [store]);

  useEffect(() => {
    if (!snap.needsFit) return;
    store.fitSelection();
  }, [store, snap.needsFit]);

  useEffect(() => {
    store.acknowledgeEnter();
  }, [store, snap.enterNodes, snap.enterEdges]);

  useEffect(() => {
    const viewport = ref.current;
    const media = matchMedia('(hover: hover) and (pointer: fine)');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    gridMedia.current = media;
    gridMotion.current = motion;
    let litNode = null;
    const paint = () => {
      gridFrame.current = 0;
      const sample = gridSample.current;
      if (!sample || !media.matches) {
        viewport.classList.remove('has-grid-pointer');
        return;
      }
      const rect = viewport.getBoundingClientRect();
      const x = sample.clientX - rect.left;
      const y = sample.clientY - rect.top;
      const inside = x >= 0 && y >= 0 && x < rect.width && y < rect.height;
      if (inside && !motion.matches) {
        viewport.style.setProperty('--mx', x + 'px');
        viewport.style.setProperty('--my', y + 'px');
        const gridBox = viewport.querySelector('#board-grid').getBoundingClientRect();
        viewport.style.setProperty('--grid-light-x', sample.clientX - gridBox.left + 'px');
        viewport.style.setProperty('--grid-light-y', sample.clientY - gridBox.top + 'px');
      }
      const paused = store.dragging || viewport.matches('.is-panning, .is-dragging, .connect-mode, .grid-zooming');
      const target = inside && !paused && !motion.matches
        ? sample.target?.closest('.board-node') : null;
      if (litNode && litNode !== target) litNode.classList.remove('has-node-light');
      if (target && viewport.contains(target)) {
        const nodeBox = target.getBoundingClientRect();
        target.style.setProperty('--node-x', 100 * (sample.clientX - nodeBox.left) / nodeBox.width + '%');
        target.style.setProperty('--node-y', 100 * (sample.clientY - nodeBox.top) / nodeBox.height + '%');
        target.classList.add('has-node-light');
      }
      litNode = target;
      viewport.classList.toggle('has-grid-pointer', inside);
    };
    const queue = (event) => {
      if (!media.matches || event.pointerType === 'touch') return;
      gridSample.current = { clientX: event.clientX, clientY: event.clientY, target: event.target };
      if (!gridFrame.current) gridFrame.current = requestAnimationFrame(paint);
    };
    const clear = () => {
      litNode?.classList.remove('has-node-light');
      litNode = null;
      gridSample.current = null;
      if (gridFrame.current) cancelAnimationFrame(gridFrame.current);
      gridFrame.current = 0;
      viewport.classList.remove('has-grid-pointer');
    };
    const onEnter = (event) => queue(event);
    const onLeave = (event) => {
      if (viewport.hasPointerCapture(event.pointerId)) return;
      clear();
    };
    const onLost = (event) => {
      if (!media.matches || event.pointerType === 'touch') {
        clear();
        return;
      }
      queue(event);
    };
    viewport.addEventListener('pointerenter', onEnter);
    viewport.addEventListener('pointerleave', onLeave);
    viewport.addEventListener('lostpointercapture', onLost);
    viewport.addEventListener('pointermove', queue);
    const onMediaChange = () => { if (!media.matches) clear(); };
    const onMotionChange = () => {
      if (!gridSample.current || !media.matches || gridFrame.current) return;
      gridFrame.current = requestAnimationFrame(paint);
    };
    media.addEventListener('change', onMediaChange);
    motion.addEventListener('change', onMotionChange);
    let zoomTimer;
    const onWheel = (event) => {
      event.preventDefault();
      if (!viewport.classList.contains('grid-zooming')) viewport.classList.add('grid-zooming');
      clearTimeout(zoomTimer);
      zoomTimer = setTimeout(() => {
        viewport.classList.remove('grid-zooming');
        if (gridSample.current && !gridFrame.current) gridFrame.current = requestAnimationFrame(paint);
      }, 120);
      store.setZoom(store.getCamera().zoom * Math.exp(-event.deltaY * .0012), event.clientX, event.clientY);
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      viewport.removeEventListener('pointerenter', onEnter);
      viewport.removeEventListener('pointerleave', onLeave);
      viewport.removeEventListener('lostpointercapture', onLost);
      viewport.removeEventListener('pointermove', queue);
      viewport.removeEventListener('wheel', onWheel);
      media.removeEventListener('change', onMediaChange);
      motion.removeEventListener('change', onMotionChange);
      clearTimeout(zoomTimer);
      clear();
    };
  }, [store]);

  const period = GRID * camera.zoom;
  const wrap = (value) => ((value % period) + period) % period;

  function onPointerDown(event) {
    if (store.dragging || snap.connection) return;
    if (event.target.closest('.board-node') || event.target.closest('.edge-group')) return;
    if (event.button !== 0 && event.button !== 1) return;
    if (snap.textMode && event.button === 0) {
      const { x, y } = store.worldFrom(event.clientX, event.clientY);
      store.editText({ ...textPosition(x, y), style: 'body', text: '' });
      return;
    }
    ref.current.setPointerCapture(event.pointerId);
    if (event.button === 0 && event.shiftKey && !snap.connectMode) {
      store.beginMarquee(event);
      return;
    }
    store.beginPan(event);
  }

  function onPointerMove(event) {
    const press = edgePress.current;
    if (press?.pointerId === event.pointerId) {
      if (!press.endpoint || Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5) return;
      edgePress.current = null;
      ref.current.setPointerCapture(event.pointerId);
      store.beginReconnect(press.id, press.endpoint, event);
      return;
    }
    if (store.dragging?.kind === 'selection' && store.dragging.pointerId === event.pointerId) {
      const rect = ref.current.getBoundingClientRect();
      const x = Math.min(rect.right, Math.max(rect.left, event.clientX));
      const y = Math.min(rect.bottom, Math.max(rect.top, event.clientY));
      const bounds = {
        left: Math.min(store.dragging.startX, x), right: Math.max(store.dragging.startX, x),
        top: Math.min(store.dragging.startY, y), bottom: Math.max(store.dragging.startY, y),
      };
      store.updateMarquee(bounds, rect);
      return;
    }
    if (snap.connection) {
      if (event.pointerId !== snap.connection.pointerId) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest('.board-node');
      const targetId = hit?.dataset.id;
      store.previewConnection(event.clientX, event.clientY, targetId && targetId !== snap.connection.from ? targetId : null);
      return;
    }
    store.updatePan(event);
  }

  function onPointerUp(event) {
    if (edgePress.current?.pointerId === event.pointerId) {
      edgePress.current = null;
      return;
    }
    if (store.dragging?.kind === 'selection' && store.dragging.pointerId === event.pointerId) {
      const rect = ref.current.getBoundingClientRect();
      const x = Math.min(rect.right, Math.max(rect.left, event.clientX));
      const y = Math.min(rect.bottom, Math.max(rect.top, event.clientY));
      const bounds = {
        left: Math.min(store.dragging.startX, x), right: Math.max(store.dragging.startX, x),
        top: Math.min(store.dragging.startY, y), bottom: Math.max(store.dragging.startY, y),
      };
      const ids = bounds.right - bounds.left >= 3 && bounds.bottom - bounds.top >= 3
        ? [...ref.current.querySelectorAll('.board-node')].filter((card) => {
          const box = card.getBoundingClientRect();
          return box.right > bounds.left && box.left < bounds.right && box.bottom > bounds.top && box.top < bounds.bottom;
        }).map((card) => card.dataset.id)
        : [];
      store.endMarquee(ids);
      return;
    }
    if (snap.connection) {
      if (event.pointerId !== snap.connection.pointerId) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const card = hit?.closest('.board-node');
      const onBoard = Boolean(hit?.closest('#board-viewport')) && !hit?.closest('.edge-group');
      store.finishConnection(event.clientX, event.clientY, card?.dataset.id ?? null, !card && onBoard);
      return;
    }
    store.endPan();
  }

  return h('div', {
    id: 'board-viewport',
    ref,
    className: 'board-viewport' + (snap.textMode ? ' text-mode' : '') + (camera.zoom < .5 ? ' is-zoomed-out' : '') + (snap.connectMode ? ' connect-mode' : '') + (snap.panning ? ' is-panning' : '') + (snap.previewNodes ? ' is-dragging' : ''),
    role: 'application',
    'aria-label': 'Canvas finanziario',
    'aria-describedby': 'canvas-keyboard-help',
    tabIndex: 0,
    style: { '--grid-screen': period + 'px', '--grid-x': wrap(Math.round(camera.x)) + 'px', '--grid-y': wrap(Math.round(camera.y)) + 'px' },
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onKeyDownCapture: (event) => {
      if (event.key === 'Escape') edgePress.current = null;
    },
    onLostPointerCapture: (event) => {
      if (edgePress.current?.pointerId === event.pointerId) edgePress.current = null;
    },
    onPointerCancel: () => {
      edgePress.current = null;
      store.cancelGesture();
    },
    onKeyDown: (event) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) store.openNewNode({ position: store.worldFrom(ref.current.getBoundingClientRect().left + ref.current.clientWidth / 2, ref.current.getBoundingClientRect().top + ref.current.clientHeight / 2), anchor: null });
        return;
      }
      const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!direction) return;
      event.preventDefault();
      const cameraNow = store.getCamera();
      store.setCamera({ ...cameraNow, x: cameraNow.x - direction[0] * 40, y: cameraNow.y - direction[1] * 40 });
    },
    onDoubleClick: (event) => {
      if (event.target.closest('.board-node') || event.target.closest('.edge-group')) return;
      store.openNewNode({ position: store.worldFrom(event.clientX, event.clientY), anchor: { x: event.clientX, y: event.clientY } });
    },
    onFocus: (event) => {
      if (!event.target.matches(':focus-visible')) return;
      const item = event.target.closest('.board-node, .edge-group');
      if (!item) return;
      store.reveal(item.getBoundingClientRect());
    },
  },
  h('div', { id: 'board-grid', 'aria-hidden': true }),
  h('p', { id: 'canvas-keyboard-help', className: 'visually-hidden' },
    'Usa le frecce per spostare la vista e Tab per raggiungere nodi e collegamenti. Su un nodo, usa le frecce per spostarlo e Invio per aprire i dettagli. Per collegare due nodi, attiva Collega e selezionali in sequenza.'),
  h('div', { className: 'board-plane', ref: planeRef },
  h('div', {
    id: 'board-canvas', className: 'board-canvas',
    style: { '--board-zoom': camera.zoom, zoom: String(camera.zoom), transform: 'translate3d(' + Math.round(camera.x) / camera.zoom + 'px,' + Math.round(camera.y) / camera.zoom + 'px,0)' },
  },
  snap.ready && h(BoardScene, { store, snap, viewportRef: ref, edgePress, intro }),
  snap.textDraft && <TextEditor key={snap.textDraft.id ?? 'new'} store={store} note={snap.textDraft} />)),
  h('div', {
    id: 'board-selection-box', className: 'selection-box', 'aria-hidden': true, hidden: !snap.marquee,
    style: snap.marquee ?? undefined,
  }),
  h('div', { id: 'board-empty', className: 'board-empty', hidden: !!snap.textDraft || snap.board.nodes.length > 0 || !!snap.board.boardTexts?.length },
    h(EmptyState, { title: 'Costruisci il tuo flusso', description: 'Doppio click qui oppure usa Aggiungi.' })));
}

function BoardText({ note, store }) {
  const drag = useRef(null);
  const moved = useRef(false);
  return <button type="button" className={'board-text text-' + note.style}
    style={noteStyle(note)}
    onKeyDown={event => event.stopPropagation()}
    onDoubleClick={event => event.stopPropagation()}
    onPointerDown={event => {
      event.stopPropagation();
      if (event.button !== 0) return;
      moved.current = false;
      drag.current = { x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      if (!drag.current) return;
      event.stopPropagation();
      const dx = event.clientX - drag.current.x;
      const dy = event.clientY - drag.current.y;
      if (!moved.current && Math.hypot(dx, dy) < 5) return;
      moved.current = true;
      const { zoom } = store.getCamera();
      const pos = textPosition(note.x + dx / zoom, note.y + dy / zoom);
      drag.current.pos = pos;
      event.currentTarget.style.transform = 'translate(' + (pos.x - note.x) + 'px,' + (pos.y - note.y) + 'px)';
    }}
    onLostPointerCapture={event => {
      event.currentTarget.style.transform = '';
      drag.current = null;
    }}
    onPointerUp={event => {
      event.stopPropagation();
      if (drag.current?.pos) store.saveText({ ...note, ...drag.current.pos });
    }}
    onClick={event => {
      event.stopPropagation();
      if (!moved.current || !event.detail) store.editText(note);
    }}>{note.text}</button>;
}

const textColors = {
  text: 'Primario', muted: 'Secondario', bank: 'Conto',
  'source-ink': 'Entrata', 'expense-ink': 'Uscita', investment: 'Investimento',
};
const textSizes = [12, 14, 16, 20, 24, 32, 40, 48, 64, 80];
const presets = { title: 24, subtitle: 16, body: 14 };

function noteStyle(note) {
  return {
    left: note.x, top: note.y,
    fontSize: textSizes.includes(note.size) ? note.size : undefined,
    color: Object.hasOwn(textColors, note.color) ? 'var(--' + note.color + ')' : undefined,
    fontWeight: note.bold == null ? undefined : note.bold ? 700 : 400,
    fontStyle: note.italic ? 'italic' : 'normal',
    textDecoration: note.underline ? 'underline' : 'none',
    textAlign: ['center', 'right'].includes(note.align) ? note.align : 'left',
  };
}

function TextEditor({ note, store }) {
  const input = useRef(null);
  const bar = useRef(null);
  const [draft, setDraft] = useState(note);
  const [palette, setPalette] = useState(false);
  const change = patch => setDraft(current => ({ ...current, ...patch }));
  const close = () => store.editText(null);
  function save() {
    if (!draft.text.trim() || draft === note) return close();
    store.saveText({ ...draft, id: draft.id ?? crypto.randomUUID() });
  }
  useLayoutEffect(() => {
    const field = input.current;
    const toolbar = bar.current;
    field.focus({ preventScroll: true });
    field.select();
    return autoUpdate(field, toolbar, async () => {
      const { x, y } = await computePosition(field, toolbar, {
        strategy: 'fixed', placement: 'top-start',
        middleware: [offset(10), flip(), shift({ padding: 8 })],
      });
      Object.assign(toolbar.style, { left: x + 'px', top: y + 'px' });
    }, { animationFrame: true });
  }, []);
  useEffect(() => {
    function outside(event) {
      if (!bar.current.contains(event.target) && event.target !== input.current) save();
    }
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  });
  const marks = [
    ['bold', 'Grassetto', 'B'], ['italic', 'Corsivo', 'I'], ['underline', 'Sottolineato', 'U'],
  ];
  const active = key => draft[key] ?? (key === 'bold' && draft.style !== 'body');
  function keys(event) {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') return palette ? setPalette(false) : close();
    if (event.ctrlKey || event.metaKey) {
      if (event.key === 'Enter' || event.key.toLowerCase() === 's') {
        event.preventDefault();
        return save();
      }
      const mark = marks.find(([, , letter]) => letter === event.key.toUpperCase());
      if (mark) {
        event.preventDefault();
        change({ [mark[0]]: !active(mark[0]) });
      }
    }
  }
  const stop = event => event.stopPropagation();
  return <>
    <textarea ref={input} className={'board-text text-' + draft.style} rows={1}
      style={noteStyle(draft)} aria-label="Testo" placeholder="Scrivi…" aria-keyshortcuts="Control+Enter Meta+Enter Control+S Meta+S" maxLength={1000}
      value={draft.text} onChange={event => change({ text: event.target.value })}
      onPointerDown={stop} onDoubleClick={stop} onKeyDown={keys} />
    {createPortal(<div ref={bar} className="text-tools" role="group" aria-label="Formato testo"
      onPointerDown={stop} onDoubleClick={stop} onKeyDown={keys}>
      <select aria-label="Stile" value={draft.style} onChange={event => change({
        style: event.target.value, size: undefined, bold: undefined,
      })}>
        <option value="title">Title</option><option value="subtitle">Subtitle</option><option value="body">Body</option>
      </select>
      <select aria-label="Dimensione" value={draft.size ?? presets[draft.style]}
        onChange={event => change({ size: Number(event.target.value) })}>
        {textSizes.map(size => <option key={size}>{size}</option>)}
      </select>
      {marks.map(([key, label, letter]) => <button key={key} className={key}
        title={label} aria-label={label} aria-pressed={active(key)}
        onClick={() => change({ [key]: !active(key) })}>{letter}</button>)}
      <button aria-label="Colore" title="Colore" aria-expanded={palette} onClick={() => setPalette(!palette)}>
        <span style={{ background: noteStyle(draft).color ?? (draft.style === 'body' ? 'var(--muted)' : 'var(--text)') }} />
      </button>
      <select aria-label="Allineamento" value={draft.align ?? 'left'} onChange={event => change({ align: event.target.value })}>
        <option value="left">Sinistra</option><option value="center">Centro</option><option value="right">Destra</option>
      </select>
      {note.id && <button aria-label="Elimina" title="Elimina" onClick={() => store.saveText(note, true)}>×</button>}
      <button aria-label="Salva" title="Salva (Ctrl/⌘ + Invio)" onClick={save}>✓</button>
      {palette && <div className="text-colors">
        {Object.entries(textColors).map(([color, label]) => <button key={color} title={label} aria-label={label}
          aria-pressed={color === (draft.color ?? (draft.style === 'body' ? 'muted' : 'text'))}
          onClick={() => { change({ color }); setPalette(false); }}>
          <span style={{ background: 'var(--' + color + ')' }} />
        </button>)}
      </div>}
    </div>, document.body)}
  </>;
}
