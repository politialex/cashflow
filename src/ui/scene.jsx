import { createElement as h, useId, useRef } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motion } from 'motion/react';
import { duration, easeOut, enterOffset, prefersReducedMotion, transition } from '../motion-tokens.js';

function Amount({ className, value, privacy, amountRef }) {
  return h('span', {
    className,
    'data-private-amount': '',
    ref: amountRef ? (element) => { if (element) amountRef(element, value); } : undefined,
  }, privacy ? '••••' : value);
}

const nodeEnter = { opacity: 0, y: enterOffset, scale: 0.96 };
const nodeRest = { opacity: 1, y: 0, scale: 1 };

export function BoardNode({ card, privacy = false, connectTarget = false, amountRef, bindCard, onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick, onPort }) {
  const enter = useRef(Boolean(card.entering)).current;
  const reduced = prefersReducedMotion();
  const props = {
    id: 'node-' + card.id,
    className: 'board-node ' + (card.account ? 'account-node' : 'compact-node') + (connectTarget ? ' is-connect-target' : ''),
    'data-type': card.type,
    'data-id': card.id,
    'data-projected': card.projected ? '' : undefined,
    'data-selected': card.selected ? 'true' : 'false',
    tabIndex: 0,
    'aria-label': (card.name ?? '') + (card.selected ? ', selezionato' : ', non selezionato'),
    // left/top are applied directly so a drag never tweens the node toward the pointer.
    style: { left: card.x + 'px', top: card.y + 'px' },
    onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick,
    ref: (element) => { if (element && bindCard) return bindCard(element, card.id); },
  };
  const body = [
    h('span', { key: 'type', className: 'node-type', title: card.provider || undefined }, card.metadata),
    h('span', { key: 'title', className: 'node-title' }, card.name),
    card.balance != null && h(Amount, { key: 'balance', className: card.balanceClass, value: card.balance, privacy, amountRef }),
    h('span', { key: 'caption', className: 'node-caption' }, card.caption),
    card.rate && h(Amount, { key: 'rate', className: 'node-rate', value: card.rate, privacy, amountRef }),
    ...['top', 'right', 'bottom', 'left'].map((side) => h('span', {
      key: side,
      className: 'node-port port-' + side,
      'data-side': side,
      'aria-hidden': true,
      onPointerDown: (event) => onPort?.(event, card.id, side),
    })),
  ];
  if (reduced) return h('article', props, body);
  return h(motion.article, {
    ...props,
    initial: enter ? nodeEnter : false,
    animate: nodeRest,
    exit: { opacity: 0, scale: 0.96 },
    transition: transition.base,
  }, body);
}

function EdgeShape({ edge, privacy, amountRef, bindEdge, titleId, amountId, onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown }) {
  const enter = useRef(Boolean(edge.entering)).current;
  const reduced = prefersReducedMotion();
  const groupProps = {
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
  };
  const stroke = reduced ? {
    className: 'board-edge', d: edge.strokePath, pathLength: 1,
  } : {
    className: 'board-edge',
    d: edge.strokePath,
    initial: enter ? { pathLength: 0, opacity: 0 } : false,
    animate: { pathLength: 1, opacity: 1 },
    // `d` stays on the attribute so a drag updates the curve on the same frame.
    transition: enter
      ? { pathLength: transition.slow, opacity: transition.base, d: { duration: 0 }, default: { duration: 0 } }
      : { duration: 0 },
  };
  const body = [
    h('title', { key: 'title', id: titleId }, edge.name),
    h('path', { key: 'hit', className: 'edge-hit', d: edge.hitPath }),
    h(reduced ? 'path' : motion.path, { key: 'stroke', ...stroke }),
    h('polygon', { key: 'arrow', className: 'edge-arrow', points: edge.arrowPoints }),
    edge.label && h('text', {
      key: 'label',
      id: amountId, className: 'edge-label', x: edge.label.x, y: edge.label.y, textAnchor: 'middle',
      'data-private-amount': '',
      ref: amountRef ? (element) => { if (element) amountRef(element, edge.label.amount); } : undefined,
    }, privacy ? '••••' : edge.label.amount),
  ];
  if (reduced) return h('g', groupProps, body);
  return h(motion.g, {
    ...groupProps,
    initial: enter ? { opacity: 0 } : false,
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: duration.base, ease: easeOut },
  }, body);
}

export function BoardEdges({ edges, previewPath, privacy = false, amountRef, bindEdge, onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown }) {
  const labelId = useId();
  return h('svg', { id: 'board-edges', 'aria-label': 'Collegamenti', xmlns: 'http://www.w3.org/2000/svg' },
    h(AnimatePresence, null, edges.map((edge, index) => h(EdgeShape, {
      key: edge.id, edge, privacy, amountRef, bindEdge,
      titleId: labelId + '-edge-' + index,
      amountId: labelId + '-amount-' + index,
      onEdgeKeyDown, onEdgeClick, onEdgeDoubleClick, onEdgePointerDown,
    }))),
    previewPath && h('path', { className: 'board-edge is-drawing', d: previewPath }));
}

export function BoardNodes({ cards, privacy, connectTargetId, amountRef, bindCard, onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onDoubleClick, onKeyDown, onClick, onPort }) {
  return h(AnimatePresence, null, cards.map((card) => h(BoardNode, {
    key: card.id,
    card,
    privacy,
    connectTarget: connectTargetId === card.id,
    amountRef,
    bindCard,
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
