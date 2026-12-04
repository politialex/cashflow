import { createElement as h, useSyncExternalStore } from 'react';

export function ScenarioTabs({ session }) {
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

