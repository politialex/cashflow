import { createElement as h, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

function ScenarioTabs({ session }) {
  const { scenarios, activeId } = useSyncExternalStore(session.subscribe, session.getScenarios);
  return scenarios.map(({ id, name }) => h('button', {
    key: id,
    id: 'scenario-tab-' + id,
    type: 'button',
    role: 'tab',
    'data-scenario-id': id,
    'aria-controls': 'scenario-panel',
    'aria-selected': id === activeId,
    tabIndex: id === activeId ? 0 : -1,
  }, name));
}

export function mountScenarioTabs(container, session) {
  const root = createRoot(container);
  return () => {
    // The existing controller measures and focuses the active tab immediately.
    flushSync(() => root.render(h(ScenarioTabs, { session })));
  };
}
