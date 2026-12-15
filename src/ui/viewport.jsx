import { createElement as h, memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { baseBoardMonth, canvasProjectionState, describeCards, describeEdges } from '../board-view.js';
import { GRID, WORLD } from '../board-geometry.js';
import { prefersReducedMotion } from '../motion-tokens.js';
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

const BoardScene = memo(function BoardScene({ store, snap, viewportRef }) {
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
  const edgeModel = describeEdges({
    board, month, selection: snap.selection, money, positions,
    preview: snap.connection?.point ? snap.connection : null,
    enteringEdges: snap.enterEdges,
  });
  useEffect(() => { if (gesturing) setHoveredId(null); }, [gesturing]);
  function onPort(event, id, side) {
    const node = board.nodes.find((item) => item.id === id);
    viewportRef.current.setPointerCapture(event.pointerId);
    store.beginConnection(node, side, event);
  }
  return h('div', { className: 'board-scene' },
    h(BoardEdges, {
      edges: edgeModel.edges,
      previewPath: edgeModel.previewPath,
      hoveredId: gesturing ? null : hoveredId,
      privacy: snap.privacy,
      onEdgePointerDown: (event) => event.stopPropagation(),
      onEdgeClick: (event, edge) => {
        event.stopPropagation();
        if (event.pointerType === 'touch') store.openEditor('transfer', edge.id, { x: event.clientX, y: event.clientY });
        else store.selectTransfer(edge.id);
      },
      onEdgeKeyDown: (event, edge) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (!event.repeat) store.openEditor('transfer', edge.id);
      },
      onEdgeDoubleClick: (event, edge) => {
        event.stopPropagation();
        store.openEditor('transfer', edge.id, { x: event.clientX, y: event.clientY });
      },
    }),
    board.boardTexts?.map(note => <BoardText key={note.id} note={note} store={store} />),
    h('div', { id: 'board-nodes', role: 'group', 'aria-label': 'Nodi' },
      h(BoardNodes, {
        cards,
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
          if (!store.getSnapshot().connectMode) return;
          const node = board.nodes.find((item) => item.id === card.id);
          if (node) store.chooseConnectionNode(node);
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
            else store.openEditor('node', node.id);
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
  const camera = useSyncExternalStore(store.subscribeCamera, store.getCamera, store.getCamera);
  const themeName = useDocumentTheme();
  const planeKey = (snap.activeId || 'board') + '/' + themeName;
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
      }
      viewport.classList.toggle('has-grid-pointer', inside);
    };
    const queue = (event) => {
      if (!media.matches || event.pointerType === 'touch') return;
      gridSample.current = { clientX: event.clientX, clientY: event.clientY };
      if (!gridFrame.current) gridFrame.current = requestAnimationFrame(paint);
    };
    const clear = () => {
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
    media.addEventListener('change', () => { if (!media.matches) clear(); });
    motion.addEventListener('change', () => {
      if (!gridSample.current || !media.matches || gridFrame.current) return;
      gridFrame.current = requestAnimationFrame(paint);
    });
    const onWheel = (event) => {
      event.preventDefault();
      store.setZoom(store.getCamera().zoom * Math.exp(-event.deltaY * .0012), event.clientX, event.clientY);
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      viewport.removeEventListener('pointerenter', onEnter);
      viewport.removeEventListener('pointerleave', onLeave);
      viewport.removeEventListener('lostpointercapture', onLost);
      viewport.removeEventListener('pointermove', queue);
      viewport.removeEventListener('wheel', onWheel);
      clear();
    };
  }, [store]);

  const period = GRID * camera.zoom;
  const wrap = (value) => ((value % period) + period) % period;

  function onPointerDown(event) {
    if (store.dragging || snap.connection) return;
    if (event.target.closest('.board-node') || event.target.closest('.edge-group')) return;
    if (event.button !== 0 && event.button !== 1) return;
    ref.current.setPointerCapture(event.pointerId);
    if (event.button === 0 && event.shiftKey && !snap.connectMode) {
      store.beginMarquee(event);
      return;
    }
    store.beginPan(event);
  }

  function onPointerMove(event) {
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
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest('.board-node');
      const targetId = hit?.dataset.id;
      store.previewConnection(event.clientX, event.clientY, targetId && targetId !== snap.connection.from ? targetId : null);
      return;
    }
    store.updatePan(event);
  }

  function onPointerUp(event) {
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
    className: 'board-viewport' + (camera.zoom < .5 ? ' is-zoomed-out' : '') + (snap.connectMode ? ' connect-mode' : '') + (snap.panning ? ' is-panning' : '') + (snap.previewNodes ? ' is-dragging' : ''),
    role: 'application',
    'aria-label': 'Canvas finanziario',
    'aria-describedby': 'canvas-keyboard-help',
    tabIndex: 0,
    style: { '--grid-screen': period + 'px', '--grid-x': wrap(Math.round(camera.x)) + 'px', '--grid-y': wrap(Math.round(camera.y)) + 'px' },
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: () => store.cancelGesture(),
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
  snap.textDraft && <TextEditor store={store} note={snap.textDraft} />,
  h('div', { id: 'board-grid', 'aria-hidden': true }),
  h('p', { id: 'canvas-keyboard-help', className: 'visually-hidden' },
    'Usa le frecce per spostare la vista e Tab per raggiungere nodi e collegamenti. Su un nodo, usa le frecce per spostarlo e Invio per aprire i dettagli. Per collegare due nodi, attiva Collega e selezionali in sequenza.'),
  h('div', { className: 'board-plane', ref: planeRef },
  h('div', {
    id: 'board-canvas', className: 'board-canvas',
    style: { zoom: String(camera.zoom), transform: 'translate3d(' + Math.round(camera.x) / camera.zoom + 'px,' + Math.round(camera.y) / camera.zoom + 'px,0)' },
  },
  h(BoardScene, { store, snap, viewportRef: ref }))),
  h('div', {
    id: 'board-selection-box', className: 'selection-box', 'aria-hidden': true, hidden: !snap.marquee,
    style: snap.marquee ?? undefined,
  }),
  h('div', { id: 'board-empty', className: 'board-empty', hidden: snap.board.nodes.length > 0 || !!snap.board.boardTexts?.length },
    h(EmptyState, { title: 'Costruisci il tuo flusso', description: 'Doppio click qui oppure usa Aggiungi.' })));
}

function textPosition(x, y) {
  return { x: Math.max(0, Math.min(x, WORLD.width - 320)), y: Math.max(0, Math.min(y, WORLD.height - 84)) };
}

function BoardText({ note, store }) {
  const drag = useRef(null);
  const moved = useRef(false);
  return <button type="button" className={'board-text text-' + note.style}
    style={{ left: note.x, top: note.y }}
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

function TextEditor({ note, store }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    ref.current.showModal();
    ref.current.querySelector('textarea').focus();
  }, []);
  const close = () => store.editText(null);
  return <dialog ref={ref} className="text-editor" aria-label="Testo" onCancel={close}
    onPointerDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}
    onDoubleClick={event => event.stopPropagation()}>
    <form onSubmit={event => {
      event.preventDefault();
      const { content, variant } = event.currentTarget.elements;
      if (!content.value.trim()) return;
      store.saveText({ ...textPosition(note.x, note.y), id: note.id ?? crypto.randomUUID(),
        text: content.value.trim(), style: variant.value });
    }}>
      <h2>Testo</h2>
      <select aria-label="Stile" name="variant" defaultValue={note.style}>
        <option value="title">Title</option><option value="subtitle">Subtitle</option><option value="body">Body</option>
      </select>
      <textarea name="content" aria-label="Testo" required maxLength={1000} rows={4} defaultValue={note.text} />
      <div>
        {note.id && <button type="button" onClick={() => store.saveText(note, true)}>Elimina</button>}
        <button type="button" onClick={close}>Annulla</button>
        <button className="primary-button">Salva</button>
      </div>
    </form>
  </dialog>;
}
