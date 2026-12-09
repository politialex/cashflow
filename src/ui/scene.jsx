import { createElement as h, useId, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { animate } from 'motion/mini';

// Motion plugs in here: BoardNode's article and BoardEdge's path already own their
// DOM and receive x/y/d as props. A later pass can wrap the article with motion
// and drive the edge pathLength with a motion value, without a legacy renderer.
export function motionAllowed() {
  return !globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function playCardEnter(element) {
  if (!element || !motionAllowed()) return;
  animate(element, {
    opacity: [0, 1],
    transform: ['translateY(6px) scale(.96)', 'none'],
  }, { duration: .18, ease: [.2, .75, .3, 1] });
}

export function playEdgeEnter(element) {
  if (!element || !motionAllowed()) return;
  element.style.strokeDasharray = '1';
  const animation = animate(element, { strokeDashoffset: [1, 0] }, { duration: .22, ease: 'easeOut' });
  animation.then(() => {
    element.style.strokeDasharray = '';
    element.style.strokeDashoffset = '';
  });
}

function Amount({ className, value, privacy, amountRef }) {
  return h('span', {
    className,
    'data-private-amount': '',
    ref: amountRef ? (element) => { if (element) amountRef(element, value); } : undefined,
  }, privacy ? '••••' : value);
}

export function BoardNode({ card, privacy = false, connectTarget = false, amountRef, bindCard, onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick, onPort }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (card.entering) playCardEnter(ref.current);
  }, [card.entering, card.id]);
  return h('article', {
    key: card.id,
    id: 'node-' + card.id,
    ref: (element) => {
      ref.current = element;
      if (element && bindCard) return bindCard(element, card.id);
    },
    className: 'board-node ' + (card.account ? 'account-node' : 'compact-node') + (connectTarget ? ' is-connect-target' : ''),
    'data-type': card.type,
    'data-id': card.id,
    'data-projected': card.projected ? '' : undefined,
    'data-selected': card.selected ? 'true' : 'false',
    tabIndex: 0,
    'aria-label': (card.name ?? '') + (card.selected ? ', selezionato' : ', non selezionato'),
    style: { left: card.x + 'px', top: card.y + 'px' },
    onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick,
  },
  h('span', { className: 'node-type', title: card.provider || undefined }, card.metadata),
  h('span', { className: 'node-title' }, card.name),
  card.balance != null && h(Amount, { className: card.balanceClass, value: card.balance, privacy, amountRef }),
  h('span', { className: 'node-caption' }, card.caption),
  card.rate && h(Amount, { className: 'node-rate', value: card.rate, privacy, amountRef }),
  ['top', 'right', 'bottom', 'left'].map((side) => h('span', {
    key: side,
    className: 'node-port port-' + side,
    'data-side': side,
    'aria-hidden': true,
    onPointerDown: (event) => onPort?.(event, card.id, side),
  })));
}

export function BoardEdges({ edges, previewPath, privacy = false, amountRef, bindEdge, onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown }) {
  const labelId = useId();
  return h('svg', { id: 'board-edges', 'aria-label': 'Collegamenti', xmlns: 'http://www.w3.org/2000/svg' },
    edges.map((edge, index) => h(EdgeGroup, {
      key: edge.id, edge, index, labelId, privacy, amountRef, bindEdge,
      onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown,
    })),
    previewPath && h('path', { className: 'board-edge is-drawing', d: previewPath }));
}

function EdgeGroup({ edge, index, labelId, privacy, amountRef, bindEdge, onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown }) {
  const titleId = labelId + '-edge-' + index;
  const amountId = labelId + '-amount-' + index;
  const pathRef = useRef(null);
  useLayoutEffect(() => {
    if (edge.entering) playEdgeEnter(pathRef.current);
  }, [edge.entering, edge.id]);
  return h('g', {
    id: 'edge-' + edge.id,
    className: 'edge-group' + (edge.selected ? ' is-selected' : ''),
    'data-id': edge.id,
    tabIndex: 0,
    role: 'button',
    'aria-labelledby': titleId + (edge.label ? ' ' + amountId : ''),
    ref: (element) => { if (element && bindEdge) return bindEdge(element, edge.id); },
    onKeyDown: (event) => onEdgeKeyDown?.(event, edge),
    onClick: (event) => onEdgeClick?.(event, edge),
    onDoubleClick: (event) => onEdgeDoubleClick?.(event, edge),
    onPointerDown: (event) => onEdgePointerDown?.(event, edge),
  },
  h('title', { id: titleId }, edge.name),
  h('path', { className: 'edge-hit', d: edge.hitPath }),
  h('path', { className: 'board-edge', d: edge.strokePath, pathLength: 1, ref: pathRef }),
  h('polygon', { className: 'edge-arrow', points: edge.arrowPoints }),
  edge.label && h('text', {
    id: amountId, className: 'edge-label', x: edge.label.x, y: edge.label.y, textAnchor: 'middle',
    'data-private-amount': '',
    ref: amountRef ? (element) => { if (element) amountRef(element, edge.label.amount); } : undefined,
  }, privacy ? '••••' : edge.label.amount));
}

function mountView(container, View) {
  const root = createRoot(container);
  return (props) => flushSync(() => root.render(h(View, props)));
}

export function mountBoardCards(container) {
  return mountView(container, function CardMount({ cards, connect, bindCard, writeAmount }) {
    return cards.map((card) => h(BoardNode, {
      key: card.id,
      card: { account: false, selected: false, ...card },
      amountRef: writeAmount,
      bindCard,
      onPort: (event, id, side) => connect?.(event, id, side),
    }));
  });
}

export function mountBoardEdges(container) {
  return mountView(container, function EdgeMount(props) {
    return h(BoardEdges, props);
  });
}
