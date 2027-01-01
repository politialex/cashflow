import { createElement as h, useId, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, animate, motion, useMotionValue } from 'motion/react';
import { duration, dropSpring, finePointer, prefersReducedMotion, transition } from '../motion-tokens.js';
import { RollingNumber } from './rolling-number.jsx';

function introDelay(rank, size) {
  return rank === undefined ? undefined : Math.round(rank * Math.min(34, 380 / Math.max(1, size - 1))) + 'ms';
}

export function BoardNode({ card, intro, privacy = false, connectTarget = false, amountRef, bindCard, gesturing = false, resetKey, onHover, onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick, onPort }) {
  const enter = useRef(Boolean(card.entering)).current;
  const entryDelay = useRef(intro).current;
  const reduced = prefersReducedMotion();
  const fine = finePointer();
  const shiftX = useMotionValue(0);
  const shiftY = useMotionValue(0);
  const settleToken = card.settleToken;
  const settle = card.settle;
  const [settling, setSettling] = useState(false);
  useLayoutEffect(() => {
    if (!settle || reduced) {
      shiftX.set(0);
      shiftY.set(0);
      return undefined;
    }
    setSettling(true);
    shiftX.set(settle.x);
    shiftY.set(settle.y);
    const ax = animate(shiftX, 0, dropSpring);
    const ay = animate(shiftY, 0, dropSpring);
    let cancel = false;
    Promise.all([ax.finished, ay.finished]).then(() => { if (!cancel) setSettling(false); }).catch(() => {});
    return () => {
      cancel = true;
      ax.stop();
      ay.stop();
    };
  }, [settleToken, reduced, shiftX, shiftY]);
  const props = {
    id: 'node-' + card.id,
    className: 'board-node ' + (card.account ? 'account-node' : 'compact-node') + (connectTarget ? ' is-connect-target' : ''),
    'data-compatible': card.compatible || undefined,
    'data-type': card.type,
    'data-flow-intro': entryDelay === undefined ? undefined : '',
    'data-id': card.id,
    'data-projected': card.projected ? '' : undefined,
    'data-show-period': card.showPeriod && !privacy ? '' : undefined,
    'aria-description': privacy ? 'Importo nascosto' : card.amountDescription,
    'data-selected': card.selected ? 'true' : 'false',
    tabIndex: 0,
    'aria-label': (card.name ?? '') + (card.selected ? ', selezionato' : ', non selezionato'),
    // left/top are applied directly so a drag never tweens the node toward the pointer.
    style: { '--flow-delay': entryDelay, left: card.x + 'px', top: card.y + 'px', ...(settling ? { x: shiftX, y: shiftY } : {}) },
    onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick,
    onPointerEnter: () => { if (!gesturing) onHover?.(card.id); },
    onPointerLeave: () => onHover?.(null),
    ref: (element) => { if (element && bindCard) return bindCard(element, card.id); },
  };
  const body = [
    card.arrival && h(motion.span, {
      key: 'arrival-' + card.arrival.key, className: 'flow-arrival', 'aria-hidden': true,
      initial: card.arrival.reduced ? false : { opacity: 0, scale: 0.98 },
      animate: card.arrival.reduced ? { opacity: 1 } : { opacity: [0, 1, 0], scale: [0.98, 1, 1.12] },
      transition: { ...transition.roll, delay: duration.fast + duration.slow },
    }),
    h('span', { key: 'type', className: 'node-type', title: card.provider || undefined }, card.metadata),
    h('span', { key: 'title', className: 'node-title', title: card.name }, card.name),
    card.balance != null && h('span', {
      key: 'balance', className: card.balanceClass, 'data-private-amount': '',
      style: { '--balance-size': Math.min(card.account ? 18 : 14, Math.floor(128 / (String(privacy ? '••••' : card.balance).length * 0.62))) + 'px' },
      ref: amountRef ? (element) => { if (element) amountRef(element, card.balance); } : undefined,
    }, h(RollingNumber, { accent: true, value: privacy ? '••••' : card.balance, resetKey,
      receipt: card.receipt, previousAmount: card.receipt?.changed.get(card.id) })),
    h('span', { key: 'caption', className: 'node-caption' }, privacy ? '' : card.caption),
    card.rate && h('span', {
      key: 'rate', className: 'node-rate', 'data-private-amount': '',
      ref: amountRef ? (element) => { if (element) amountRef(element, card.rate); } : undefined,
    }, privacy ? '••••' : card.rate),
    ...['top', 'right', 'bottom', 'left'].map((side) => h('span', {
      key: side,
      className: 'node-port port-' + side,
      'data-side': side,
      'aria-hidden': true,
      onPointerDown: (event) => onPort?.(event, card.id, side),
    })),
  ];
  const hover = !gesturing && !settling && fine && !reduced ? { scale: 1.01, transition: transition.press } : undefined;
  return h(motion.article, {
    ...props,
    initial: enter ? (reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }) : false,
    animate: reduced ? { opacity: 1 } : { opacity: 1, scale: 1 },
    exit: reduced
      ? { opacity: 0, transition: transition.exit }
      : { opacity: 0, scale: 0.96, transition: transition.exit },
    whileHover: hover,
    transition: enter ? transition.enter : transition.exit,
  }, body);
}

// All layers follow the original SVG curve. A gap longer than the whole
// normalized path keeps a single bright head and prevents a second pulse.
function FlowPulse({ path }) {
  return h('g', { className: 'flow-pulse', 'aria-hidden': true, pointerEvents: 'none', fill: 'none', strokeLinecap: 'round' },
    [[0.32, 8, 0.28], [0.20, 5, 0.65], [0.08, 4, 1], [0.004, 9, 1]].map(([length, width, opacity], index) =>
      h(motion.path, {
        key: index, d: path, strokeWidth: width, stroke: index < 2 ? 'var(--accent)' : 'var(--text)',
        initial: { pathLength: length, pathSpacing: 2, pathOffset: -length, opacity: 0 },
        animate: { pathOffset: 1 - length, opacity: [0, opacity, opacity, 0] },
        transition: { ...transition.edge, delay: duration.fast, times: [0, .12, .88, 1] },
      })));
}

function EdgeShape({ edge, intro, privacy, amountRef, bindEdge, onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown }) {
  const labelId = useId();
  const titleId = labelId + '-title';
  const amountId = labelId + '-amount';
  const enter = useRef(Boolean(edge.entering)).current;
  const feedback = edge.feedback;
  const entryDelay = useRef(intro).current;
  const reduced = feedback?.reduced || prefersReducedMotion();
  const groupProps = {
    id: 'edge-' + edge.id,
    className: 'edge-group' + (edge.moving ? ' is-moving' : '') + (edge.selected ? ' is-selected' : '') + (edge.linked ? ' is-linked' : ''),
    'data-id': edge.id,
    'data-flow-type': edge.flowType,
    'data-flow-intro': enter || entryDelay === undefined ? undefined : '',
    'data-flow-confirmed': feedback?.reduced ? '' : undefined,
    style: { '--flow-delay': entryDelay },
    tabIndex: 0,
    role: 'button',
    'aria-labelledby': titleId + (edge.label ? ' ' + amountId : ''),
    ref: (element) => { if (element && bindEdge) return bindEdge(element, edge.id); },
    onKeyDown: (event) => onEdgeKeyDown?.(event, edge),
    onClick: (event) => onEdgeClick?.(event, edge),
    onDoubleClick: (event) => onEdgeDoubleClick?.(event, edge),
    onPointerDown: (event) => onEdgePointerDown?.(event, edge),
  };
  const draw = (feedback === undefined ? enter : Boolean(feedback)) && !reduced;
  const stroke = draw ? {
    className: 'board-edge',
    d: edge.strokePath,
    initial: { pathLength: 0 },
    animate: { pathLength: 1 },
    transition: {
      pathLength: transition.edge,
      strokeDashoffset: transition.edge,
      strokeDasharray: transition.edge,
      d: { duration: 0 },
    },
  } : {
    className: 'board-edge', d: edge.strokePath, pathLength: 1,
  };
  const body = [
    h('title', { key: 'title', id: titleId }, edge.name),
    h('path', { key: 'hit', className: 'edge-hit', d: edge.hitPath }),
    h(draw ? motion.path : 'path', { key: feedback?.key ?? 'stroke', ...stroke }),
    feedback && !reduced && h(FlowPulse, { key: 'pulse-' + feedback.key, path: edge.hitPath }),
    h('polygon', { key: 'arrow', className: 'edge-arrow', points: edge.arrowPoints }),
    edge.label && edge.caption && h('text', {
      key: 'caption', className: 'edge-label', x: edge.label.x, y: edge.label.y - 16, textAnchor: 'middle',
      'aria-hidden': true,
    }, edge.caption),
    edge.label && h('text', {
      key: 'label',
      id: amountId, className: 'edge-label', x: edge.label.x, y: edge.label.y, textAnchor: 'middle',
      'data-private-amount': '',
      ref: amountRef ? (element) => { if (element) amountRef(element, edge.label.amount); } : undefined,
    }, privacy ? '••••' : edge.label.amount),
  ];
  return h(motion.g, {
    ...groupProps,
    initial: enter && !reduced ? { opacity: 0 } : false,
    animate: { opacity: 1 },
    exit: { opacity: 0, transition: transition.exit },
    transition: enter ? transition.enter : { duration: 0 },
  }, body);
}

export function BoardEdges({ edges, feedback, intro, previewPath, previewArrow, movingId, hoveredId, privacy = false, amountRef, bindEdge, onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown }) {
  return h('svg', { id: 'board-edges', 'aria-label': 'Collegamenti', xmlns: 'http://www.w3.org/2000/svg' },
    h(AnimatePresence, null, edges.map((edge) => h(EdgeShape, {
      key: edge.id,
      edge: { ...edge, feedback: feedback && feedback.link.id !== edge.id ? null : feedback, moving: edge.id === movingId, linked: Boolean(hoveredId && (edge.from === hoveredId || edge.to === hoveredId)) },
      intro: introDelay(intro?.get(edge.from), intro?.size),
      privacy, amountRef, bindEdge,
      onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown,
    }))),
    previewArrow && h('polygon', { points: previewArrow, fill: 'var(--accent)', pointerEvents: 'none' }),
    previewPath && h('path', { className: 'board-edge is-drawing', d: previewPath }));
}

export function BoardNodes({ cards, intro, privacy, connectTargetId, amountRef, bindCard, gesturing, resetKey, onHover, onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick, onPort }) {
  return h(AnimatePresence, null, cards.map((card) => h(BoardNode, {
    key: card.id,
    card,
    intro: introDelay(intro?.get(card.id), intro?.size),
    privacy,
    connectTarget: connectTargetId === card.id,
    amountRef,
    bindCard,
    gesturing,
    resetKey,
    onHover,
    onPointerDown: (event) => onPointerDown?.(event, card),
    onPointerMove: (event) => onPointerMove?.(event, card),
    onPointerUp: (event) => onPointerUp?.(event, card),
    onLostPointerCapture: (event) => onLostPointerCapture?.(event, card),
    onDoubleClick: (event) => onDoubleClick?.(event, card),
    onKeyDown: (event) => onKeyDown?.(event, card),
    onClick: (event) => onClick?.(event, card),
    onPort,
  })));
}

function mountView(container, View) {
  const root = createRoot(container);
  return (props) => flushSync(() => root.render(h(View, props)));
}

export function mountBoardCards(container) {
  return mountView(container, function CardMount({ cards, connect, bindCard, writeAmount }) {
    return h(BoardNodes, {
      cards: cards.map((card) => ({ account: false, selected: false, ...card })),
      amountRef: writeAmount,
      bindCard,
      onPort: (event, id, side) => connect?.(event, id, side),
    });
  });
}

export function mountBoardEdges(container) {
  return mountView(container, function EdgeMount(props) {
    return h(BoardEdges, props);
  });
}
