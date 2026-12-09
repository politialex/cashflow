import { createElement as h } from 'react';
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

export { mountBoardCards, mountBoardEdges } from './ui/scene.jsx';
