import { animate } from 'motion/mini';
import { createElement as h, useId } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

function mountView(container, View) {
  const root = createRoot(container);
  return (props) => flushSync(() => root.render(h(View, props)));
}

function NodeListItem({ item, onSelect, writeAmount }) {
  return h('button', {
    type: 'button',
    className: 'node-list-item',
    'data-id': item.node.id,
    'data-type': item.node.type,
    'aria-pressed': item.selected,
    onClick: () => onSelect(item.node),
  },
  h('span', { className: 'list-name' }, item.label),
  item.label !== item.node.name && h('span', { className: 'visually-hidden' }, item.node.name),
  h('span', { className: item.amountClass, ref: (element) => { if (element) writeAmount(element, item.amount); } }));
}

function NodeList({ groups, onSelect, writeAmount }) {
  return groups.map(({ key, title, items, open }) => h('details', {
    key, 'data-group': key, className: 'node-list-group', open,
  },
  h('summary', null, title),
  h('div', { className: 'node-list-group-items' }, items.map((item) =>
    h(NodeListItem, { key: item.node.id, item, onSelect, writeAmount })))));
}

function TableRows({ rows, writeAmount }) {
  return rows.map(({ key, cells }) => h('tr', { key }, cells.map((cell, index) => {
    if (cell.header) return h('th', { key: index, scope: 'row' }, cell.text);
    if (!cell.amount) return h('td', { key: index }, cell.text);
    return h('td', { key: index, className: cell.className,
      ref: (element) => { if (element) writeAmount(element, cell.text); } });
  })));
}

export function mountBoardViews({ list, balances, movements }) {
  return {
    renderList: mountView(list, NodeList),
    renderBalances: mountView(balances, TableRows),
    renderMovements: mountView(movements, TableRows),
  };
}

function motionAllowed() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function enterCard(element) {
  animate(element, {
    opacity: [0, 1],
    transform: ['translateY(6px) scale(.96)', 'none'],
  }, { duration: .18, ease: [.2, .75, .3, 1] });
}

function enterEdge(element) {
  element.style.strokeDasharray = '1';
  const animation = animate(element, { strokeDashoffset: [1, 0] }, { duration: .22, ease: 'easeOut' });
  animation.then(() => {
    element.style.strokeDasharray = '';
    element.style.strokeDashoffset = '';
  });
}

function BoardCards({ cards, connect, bindCard, writeAmount }) {
  return cards.map((card) => h('article', {
    key: card.id,
    className: 'board-node ' + (card.account ? 'account-node' : 'compact-node'),
    'data-type': card.type,
    'data-id': card.id,
    'data-projected': card.projected ? '' : undefined,
    tabIndex: 0,
    'data-selected': card.selected,
    'aria-label': card.name + (card.selected ? ', selezionato' : ', non selezionato'),
    ref: (element) => {
      if (!element) return;
      // Drag previews temporarily write coordinates outside the React render.
      element.style.left = card.x + 'px';
      element.style.top = card.y + 'px';
      if (card.entering && motionAllowed()) enterCard(element);
      return bindCard(element, card.id);
    },
  },
  h('span', { className: 'node-type', title: card.provider || undefined }, card.metadata),
  h('span', { className: 'node-title' }, card.name),
  h('span', { className: card.balanceClass, ref: (element) => { if (element) writeAmount(element, card.balance); } }),
  h('span', { className: 'node-caption' }, card.caption),
  card.rate && h('span', { className: 'node-rate', ref: (element) => { if (element) writeAmount(element, card.rate); } }),
  ['top', 'right', 'bottom', 'left'].map((side) => h('span', {
    key: side,
    className: 'node-port port-' + side,
    'data-side': side,
    'aria-hidden': true,
    ref: (element) => {
      if (!element) return;
      const start = (event) => connect(event, card.id, side);
      element.addEventListener('pointerdown', start);
      return () => element.removeEventListener('pointerdown', start);
    },
  }))));
}

export function mountBoardCards(container) {
  return mountView(container, BoardCards);
}

function BoardEdges({ edges, previewPath, bindEdge, writeAmount }) {
  const labelId = useId();
  return [
    ...edges.map((edge, index) => h('g', {
      key: edge.id,
      className: 'edge-group' + (edge.selected ? ' is-selected' : ''),
      'data-id': edge.id,
      tabIndex: 0,
      role: 'button',
      'aria-labelledby': labelId + '-edge-' + index + (edge.label ? ' ' + labelId + '-amount-' + index : ''),
      ref: (element) => { if (element) return bindEdge(element, edge.id); },
    },
    h('title', { id: labelId + '-edge-' + index }, edge.name),
    h('path', { className: 'edge-hit', d: edge.hitPath }),
    h('path', {
      className: 'board-edge',
      d: edge.strokePath,
      pathLength: 1,
      ref: (element) => { if (element && edge.entering && motionAllowed()) enterEdge(element); },
    }),
    h('polygon', { className: 'edge-arrow', points: edge.arrowPoints }),
    edge.label && h('text', {
      id: labelId + '-amount-' + index, className: 'edge-label', x: edge.label.x, y: edge.label.y, textAnchor: 'middle',
      ref: (element) => { if (element) writeAmount(element, edge.label.amount); },
    }))),
    previewPath && h('path', { key: 'preview', className: 'board-edge is-drawing', d: previewPath }),
  ];
}

export function mountBoardEdges(container) {
  return mountView(container, BoardEdges);
}
