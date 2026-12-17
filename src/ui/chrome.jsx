import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { createElement as h, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FeedbackLink } from './feedback.jsx';
import { ScenarioTabs } from '../scenario-tabs.js';
import { TapButton } from './press.jsx';
import { RollingNumber } from './rolling-number.jsx';

function Icon({ name }) {
  return h('span', { className: 'cf-icon cf-icon-' + name, 'aria-hidden': true });
}

export function BoardHeader({ store, snap, session }) {
  const stripRef = useRef(null);
  const tabsRef = useRef(null);
  const optionsRef = useRef(null);
  const renameRef = useRef(null);
  const actionsRef = useRef(null);
  const pillRef = useRef(null);
  useLayoutEffect(() => {
    const menu = actionsRef.current;
    const trigger = optionsRef.current;
    let cleanup;
    function toggle() {
      cleanup?.();
      if (!menu.matches(':popover-open')) return;
      cleanup = autoUpdate(trigger, menu, async () => {
        const { x, y } = await computePosition(trigger, menu, {
          strategy: 'fixed', placement: 'bottom-start',
          middleware: [offset(8), flip(), shift({ padding: 12 })],
        });
        Object.assign(menu.style, { left: x + 'px', top: y + 'px' });
      });
    }
    menu.addEventListener('toggle', toggle);
    return () => {
      cleanup?.();
      menu.removeEventListener('toggle', toggle);
    };
  }, []);

  useLayoutEffect(() => {
    const header = document.getElementById('board-header');
    if (!header) return undefined;
    const sync = () => document.body.style.setProperty('--header-bottom', header.getBoundingClientRect().bottom + 'px');
    const observer = new ResizeObserver(sync);
    observer.observe(header);
    window.addEventListener('resize', sync);
    sync();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, []);

  useLayoutEffect(() => {
    const tabs = tabsRef.current;
    const options = optionsRef.current;
    const rename = renameRef.current;
    const strip = stripRef.current;
    const actions = actionsRef.current;
    if (!tabs || !options || !strip) return;
    const tab = tabs.querySelector('[aria-selected="true"]');
    if (!tab) return;
    const parent = options.offsetParent ?? options.parentElement;
    const tabBox = tab.getBoundingClientRect();
    const parentBox = parent.getBoundingClientRect();
    options.style.left = Math.floor(tabBox.right - parentBox.left - options.offsetWidth - 4) + 'px';
    options.style.top = Math.round(tabBox.top - parentBox.top + (tabBox.height - options.offsetHeight) / 2) + 'px';
    if (rename) {
      rename.style.left = (tabBox.left - parentBox.left) + 'px';
      rename.style.width = tabBox.width + 'px';
    }
    const maxScroll = strip.scrollWidth - strip.clientWidth;
    strip.classList.toggle('is-overflow-start', strip.scrollLeft > 1);
    strip.classList.toggle('is-overflow-end', maxScroll - strip.scrollLeft > 1);
    if (actions?.matches(':popover-open')) {
      const anchor = options.getBoundingClientRect();
      const stripBox = strip.getBoundingClientRect();
      if (anchor.right <= stripBox.left || anchor.left >= stripBox.right) actions.hidePopover();
    }
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [snap.scenarios, snap.renaming, snap.activeId]);

  useLayoutEffect(() => {
    const tabs = tabsRef.current;
    const pill = pillRef.current;
    const tab = tabs?.querySelector('[aria-selected="true"]');
    if (!tab || !pill) return undefined;
    const sync = () => {
      pill.style.width = tab.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
      pill.dataset.seated = 'true';
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(tab);
    observer.observe(tabs);
    return () => observer.disconnect();
  }, [snap.activeId, snap.scenarios, snap.renaming]);

  const active = snap.scenarios.scenarios.find((item) => item.id === snap.scenarios.activeId);
  const optionsLabel = 'Azioni per ' + (active?.name ?? 'scenario');
  return h('header', { id: 'board-header', className: 'site-header' },
    h('div', { className: 'brand-links' }, h('a', { className: 'brand', href: '#board-viewport', 'aria-label': 'Cashflow Studio' },
      h('span', { className: 'brand-mark', 'aria-hidden': true }, h('i'), h('i'), h('i')),
      h('span', null, 'Cashflow ', h('span', null, 'Studio'))), h(FeedbackLink)),
    h('span', {
      id: 'storage-state', className: 'save-mark', role: 'status',
      'data-save': snap.saveStatus === 'Salvato nel browser' ? 'ok' : snap.saveStatus === 'Salvataggio…' || !snap.ready ? 'pending' : 'attention',
    }, h('i', { 'aria-hidden': true }), h('span', null, snap.saveStatus)),
    h('div', { className: 'scenario-bar', 'aria-label': 'Gestione scenari' },
      h('div', {
        className: 'scenario-strip', ref: stripRef, onScroll: () => {
          const strip = stripRef.current;
          if (!strip) return;
          const maxScroll = strip.scrollWidth - strip.clientWidth;
          strip.classList.toggle('is-overflow-start', strip.scrollLeft > 1);
          strip.classList.toggle('is-overflow-end', maxScroll - strip.scrollLeft > 1);
        },
      },
      h('div', {
        id: 'scenario-tabs', ref: tabsRef, role: 'tablist', 'aria-label': 'Scenari', 'aria-busy': snap.scenarioBusy || undefined,
        onClick: (event) => {
          const tab = event.target.closest('[data-scenario-id]');
          if (tab) void store.activateScenario(tab.dataset.scenarioId);
        },
        onDoubleClick: async (event) => {
          const tab = event.target.closest('[data-scenario-id]');
          if (tab && await store.activateScenario(tab.dataset.scenarioId)) store.startRename();
        },
        onKeyDown: (event) => {
          const tab = event.target.closest('[data-scenario-id]');
          const tabs = [...tabsRef.current.querySelectorAll('[role=tab]')];
          if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const index = tabs.indexOf(tab);
          const targetIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
            : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
          void store.activateScenario(tabs[targetIndex].dataset.scenarioId);
        },
      }, h('span', { ref: pillRef, className: 'scenario-pill', 'aria-hidden': true }), h(ScenarioTabs, { session })),
      h(TapButton, {
        id: 'scenario-options', ref: optionsRef, className: 'icon-button', type: 'button', popoverTarget: 'scenario-actions',
        'aria-label': optionsLabel, title: optionsLabel, hidden: !active || Boolean(snap.renaming),
        onClick: (event) => {
          event.preventDefault();
          const actions = actionsRef.current;
          if (actions.matches(':popover-open')) actions.hidePopover();
          else actions.showPopover({ source: optionsRef.current });
        },
      }, h(Icon, { name: 'ellipsis' })),
      h('form', {
        id: 'scenario-inline-form', ref: renameRef, hidden: !snap.renaming,
        onSubmit: (event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem('name');
          if (!snap.renaming?.name.trim()) {
            input.setCustomValidity('Inserisci il nome dello scenario.');
            input.reportValidity();
            return;
          }
          input.setCustomValidity('');
          void store.submitRename();
        },
        onKeyDown: (event) => {
          if (event.key !== 'Escape' || snap.scenarioBusy) return;
          event.preventDefault();
          event.stopPropagation();
          store.cancelRename();
        },
      },
      h('input', {
        id: 'scenario-inline-name', name: 'name', 'aria-label': 'Nome dello scenario', maxLength: 60, required: true,
        value: snap.renaming?.name ?? '',
        onChange: (event) => {
          event.target.setCustomValidity('');
          store.patchRename(event.target.value);
        },
      }),
      h(TapButton, { className: 'icon-button', type: 'submit', 'aria-label': 'Salva nome' }, h(Icon, { name: 'check' })),
      h(TapButton, { id: 'scenario-inline-cancel', className: 'icon-button', type: 'button', 'aria-label': 'Annulla rinomina', onClick: () => store.cancelRename() }, h(Icon, { name: 'xmark' })))),
      h(TapButton, {
        id: 'scenario-create', className: 'icon-button', type: 'button', 'aria-label': 'Nuovo scenario', title: 'Nuovo scenario',
        'aria-haspopup': 'dialog', 'aria-controls': 'scenario-editor', 'aria-expanded': Boolean(snap.scenarioEditor?.action === 'create'),
        onClick: (event) => {
          if (snap.scenarioEditor) store.closeScenarioEditor();
          else store.openScenarioEditor('create', event.currentTarget);
        },
      }, h(Icon, { name: 'plus' }))),
    h('div', {
      id: 'scenario-actions', ref: actionsRef, popover: 'auto', role: 'group', 'aria-label': 'Azioni per lo scenario',
    },
    h(TapButton, {
      id: 'scenario-delete', className: 'danger-button menu-entry', type: 'button', disabled: snap.scenarios.scenarios.length <= 1,
      onClick: () => {
        actionsRef.current.hidePopover();
        optionsRef.current.focus({ preventScroll: true });
        void store.deleteScenario();
      },
    }, 'Elimina'),
    h(TapButton, {
      id: 'scenario-copy', className: 'menu-entry', type: 'button', 'aria-haspopup': 'dialog', 'aria-controls': 'scenario-editor', 'aria-expanded': snap.scenarioEditor?.action === 'copy',
      onClick: () => {
        actionsRef.current.hidePopover();
        store.openScenarioEditor('copy');
      },
    }, 'Duplica'),
    h(TapButton, { id: 'scenario-rename', className: 'menu-entry', type: 'button', onClick: () => { actionsRef.current.hidePopover(); store.startRename(); } }, 'Rinomina')));
}

export function BoardToolbar({ store, snap }) {
  const flow = snap.selection?.kind === 'node' && snap.board.nodes.find((node) =>
    node.id === snap.selection.id && ['source', 'expense'].includes(node.type));
  const symbols = { EUR: '€', USD: '$', GBP: '£' };
  return h('div', { id: 'board-toolbar', className: 'board-tools', role: 'group', 'aria-label': 'Strumenti della board' },
    h(TapButton, {
      id: 'toggle-nodes', className: 'icon-button', type: 'button', 'aria-label': 'Apri pannello Elementi',
      'aria-controls': 'nodes-panel', 'aria-expanded': snap.nodesOpen,
      onClick: () => {
        store.toggleNodes(true);
        document.getElementById('close-nodes')?.focus();
      },
    }, h(Icon, { name: 'angle-right' })),
    h(TapButton, {
      id: 'close-nodes', className: 'icon-button', type: 'button', 'aria-label': 'Chiudi pannello Elementi', hidden: !snap.nodesOpen,
      onClick: () => {
        const panel = document.getElementById('nodes-panel');
        const restore = !snap.nodesOpen ? false : panel?.contains(document.activeElement) || document.activeElement?.id === 'close-nodes';
        store.toggleNodes(false);
        if (restore) document.getElementById('toggle-nodes')?.focus();
      },
    }, h(Icon, { name: 'angle-left' })),
    h('div', { className: 'board-action-pair' },
      h(TapButton, {
        id: 'add-node', className: 'primary-button icon-button flow-specular', type: 'button', 'aria-label': 'Aggiungi',
        'aria-haspopup': 'dialog', 'aria-controls': 'new-node-dialog', 'aria-expanded': Boolean(snap.newNode),
        onClick: (event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          store.openNewNode({
            position: store.worldFrom(rect.right + 24, rect.top),
            focusId: 'add-node',
            originId: store.getSnapshot().connectFrom?.id ?? null,
            anchor: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
          });
        },
      }, h(Icon, { name: 'plus' })),
      h(TapButton, {
        id: 'add-transfer', className: 'icon-button', type: 'button', 'aria-label': 'Collega', 'aria-pressed': snap.connectMode,
        onClick: () => store.toggleConnect(),
      }, h(Icon, { name: 'diagram-project' })),
      h(TapButton, {
        id: 'add-text', className: 'icon-button', type: 'button', 'aria-label': 'Testo',
        title: 'Testo · scegli un punto sulla board', 'aria-pressed': !!snap.textMode,
        onClick: (event) => store.toggleText(event.detail === 0),
      }, h(Icon, { name: 'text' }))),
    flow && h(TapButton, {
      id: 'flow-options', className: 'icon-button', type: 'button', 'aria-label': 'Opzioni del flusso',
      title: 'Opzioni del flusso · Alt + Invio', 'aria-keyshortcuts': 'Alt+Enter',
      onClick: () => store.openEditor('node', flow.id, null, true),
    }, h(Icon, { name: 'ellipsis' })),
    h('div', { className: 'board-action-pair' },
      h(TapButton, { id: 'board-undo', className: 'icon-button', type: 'button', 'aria-label': 'Annulla modifica', title: 'Annulla modifica', disabled: !snap.canUndo, onClick: store.undo }, h(Icon, { name: 'undo-2' })),
      h(TapButton, { id: 'board-redo', className: 'icon-button', type: 'button', 'aria-label': 'Ripeti modifica', title: 'Ripeti modifica', disabled: !snap.canRedo, onClick: store.redo }, h(Icon, { name: 'redo-2' }))),
    h('div', { className: 'board-action-pair' },
      h(TapButton, {
        id: 'open-currency', className: 'icon-button', type: 'button',
        'aria-label': 'Valuta di visualizzazione: ' + snap.currencyCode, 'aria-haspopup': 'dialog', 'aria-controls': 'currency-view',
        'aria-expanded': snap.currencyOpen, onClick: () => store.toggleCurrency(),
      }, h('span', { 'data-currency-code': '', 'aria-hidden': true }, symbols[snap.currencyCode] ?? snap.currencyCode)),
      h(TapButton, {
        id: 'toggle-privacy', className: 'icon-button', type: 'button', 'aria-label': 'Nascondi importi',
        'aria-pressed': snap.privacy, onClick: () => store.togglePrivacy(),
      }, h(Icon, { name: snap.privacy ? 'eye-slash' : 'eye' }))),
    h('div', { className: 'board-action-pair' },
      h(TapButton, {
        id: 'open-table', className: 'icon-button', type: 'button', 'aria-label': 'Vista tabella', 'aria-controls': 'simulation',
        'aria-expanded': snap.panel.open, onClick: () => store.openTable(),
      }, h(Icon, { name: 'table-cells' })),
      h(TapButton, {
        id: 'open-backup', className: 'icon-button', type: 'button', 'aria-label': 'Download e ripristino backup',
        'aria-haspopup': 'dialog', 'aria-controls': 'backup', 'aria-expanded': snap.backupOpen,
        onClick: () => { if (snap.backupOpen) store.closeBackup(); else store.openBackup(); },
      }, h(Icon, { name: 'download' }))));
}

export function MapControls({ store, snap }) {
  const ref = useRef(null);
  const camera = useSyncExternalStore(store.subscribeCamera, store.getCamera, store.getCamera);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === document.documentElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new ResizeObserver(() => {
      const focused = document.activeElement;
      if (node.contains(focused)) focused.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const fitLabel = snap.selection ? 'Centra la selezione' : 'Adatta la vista a tutti i nodi';
  const enabled = document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function';
  return h('div', { id: 'board-map-controls', ref, className: 'zoom-controls', role: 'group', 'aria-label': 'Navigazione della board' },
    h('div', { className: 'zoom-pair' },
      h(TapButton, { id: 'zoom-in', className: 'icon-button', type: 'button', 'aria-label': 'Aumenta zoom', onClick: () => store.setZoom(store.getCamera().zoom + .15) }, h(Icon, { name: 'plus' })),
      h(TapButton, { id: 'zoom-out', className: 'icon-button', type: 'button', 'aria-label': 'Riduci zoom', onClick: () => store.setZoom(store.getCamera().zoom - .15) }, h(Icon, { name: 'minus' }))),
    h(TapButton, { id: 'fit-view', className: 'icon-button', type: 'button', 'aria-label': fitLabel, onClick: () => store.fitSelection() }, h(Icon, { name: 'crosshairs' })),
    h(TapButton, {
      id: 'toggle-fullscreen', className: 'icon-button', type: 'button', 'aria-label': 'Schermo intero',
      'aria-pressed': fullscreen, 'aria-disabled': String(!enabled),
      title: !enabled ? 'Schermo intero non disponibile' : fullscreen ? 'Esci dallo schermo intero' : 'Attiva schermo intero',
      onClick: async () => {
        if (!enabled) {
          store.note('Schermo intero non disponibile in questo browser o contesto.');
          return;
        }
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen();
        } catch {
          store.note('Impossibile cambiare modalità schermo intero.');
        }
      },
    }, h('span', { className: 'cf-icon cf-icon-expand fullscreen-enter', 'aria-hidden': true }), h('span', { className: 'cf-icon cf-icon-compress fullscreen-exit', 'aria-hidden': true })),
    h('output', { id: 'zoom-level', 'aria-label': 'Livello di zoom' }, Math.round(camera.zoom * 100) + '%'));
}

export function NodePanel({ store, snap, groups, money }) {
  const [open, setOpen] = useState({});
  return h('aside', { id: 'nodes-panel', className: 'nodes-panel', 'aria-labelledby': 'nodes-heading', hidden: !snap.nodesOpen },
    h('h2', { id: 'nodes-heading', className: 'visually-hidden' }, 'Elementi'),
    h('p', { id: 'node-list-empty', className: 'empty-copy', hidden: snap.board.nodes.length > 0 }, 'Aggiungi conti, entrate e spese. Compariranno qui.'),
    h('button', { type: 'button', className: 'side-table', onClick: () => store.openTable(), 'aria-controls': 'simulation', 'aria-expanded': snap.panel.open }, 'Vista tabella'),
    h('div', { id: 'node-list', className: 'node-list' }, groups.map((group) => h('details', {
      key: group.key, 'data-group': group.key, className: 'node-list-group',
      open: open[group.key] ?? group.defaultOpen,
      onToggle: (event) => {
        const open = event.currentTarget?.open;
        if (typeof open !== 'boolean') return;
        setOpen((current) => ({ ...current, [group.key]: open }));
      },
    },
    h('summary', null, group.title),
    h('div', { className: 'node-list-group-items' }, group.items.map((item) => {
      const amount = item.signed === null ? money(item.cents) : (item.signed < 0 ? '− ' : '+ ') + money(item.cents);
      return h('button', {
        key: item.id + item.label, type: 'button', className: 'node-list-item', 'data-id': item.id, 'data-type': item.type,
        'aria-pressed': item.selected,
        onClick: () => {
          const node = snap.board.nodes.find((entry) => entry.id === item.id);
          store.selectOnly(node);
          store.centerOn(node);
          document.getElementById('node-' + item.id)?.focus({ preventScroll: true });
        },
      },
      h('span', { className: 'list-name' }, item.label),
      item.label !== item.name && h('span', { className: 'visually-hidden' }, item.name),
      h('span', { className: item.amountClass, 'data-private-amount': '' }, h(RollingNumber, { value: snap.privacy ? '••••' : amount, resetKey: snap.activeId + (snap.privacy ? ':private' : '') })));
    }))))));
}
