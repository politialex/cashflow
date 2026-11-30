export const MIN_RATIO = 0.25;
export const MAX_RATIO = 0.7;
export const DEFAULT_RATIO = 0.4;

export function clampPanelHeight(height, viewportHeight) {
  return Math.round(Math.min(viewportHeight * MAX_RATIO, Math.max(viewportHeight * MIN_RATIO, height)));
}

export function initialPanel(viewportHeight) {
  return { open: false, collapsed: false, height: clampPanelHeight(viewportHeight * DEFAULT_RATIO, viewportHeight) };
}

export function resizeByKey(key, height, viewportHeight) {
  const step = { ArrowUp: 0.05, ArrowDown: -0.05, PageUp: 0.1, PageDown: -0.1 }[key];
  if (step !== undefined) return clampPanelHeight(height + viewportHeight * step, viewportHeight);
  if (key === 'Home') return clampPanelHeight(0, viewportHeight);
  if (key === 'End') return clampPanelHeight(viewportHeight, viewportHeight);
  return null;
}

export function panelReducer(state, action) {
  switch (action) {
    case 'open': return { ...state, open: true, collapsed: false };
    case 'close': return { ...state, open: false, collapsed: false };
    case 'escape': return state.open ? { ...state, collapsed: true } : state;
    case 'toggle': return state.open ? { ...state, collapsed: !state.collapsed } : state;
    default: return state;
  }
}

export function panelSummary(periods, nodes, isAccount) {
  const last = periods.at(-1);
  if (!last) return { months: 0, finalBalance: 0 };
  const accounts = new Set(nodes.filter(isAccount).map(({ id }) => id));
  const finalBalance = last.nodes.reduce((sum, node) => sum + (accounts.has(node.id) ? node.balance : 0), 0);
  return { months: periods.length, finalBalance };
}
