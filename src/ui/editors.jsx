import { autoUpdate } from '@floating-ui/dom';
import { Fragment, createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { duration, prefersReducedMotion, transition } from '../motion-tokens.js';
import { forecastBalanceOnDate, sharedExpenseShareCents } from '../../public/board-model.js';
import { placePopover } from '../../public/anchored-popover.js';
import { accountTypes, canReconnect, parseObservedMovements, placeContextPopover, toCents } from '../board-geometry.js';

function Icon({ name }) {
  return h('span', { className: 'cf-icon cf-icon-' + name, 'aria-hidden': true });
}

function PrivateField({ id, privacy, children }) {
  return h('div', null,
    privacy ? h('span', { className: 'private-amount-placeholder', hidden: false }, 'Valore nascosto') : null,
    h('div', { hidden: privacy }, children));
}

function setMotionOrigin(popover, anchor) {
  if (!anchor) return;
  const box = popover.getBoundingClientRect();
  const ax = ((anchor.left + anchor.right) / 2) - box.left;
  const ay = ((anchor.top + anchor.bottom) / 2) - box.top;
  popover.style.setProperty('--cf-motion-origin', ax + 'px ' + ay + 'px');
}

const surfaceStyle = { transformOrigin: 'var(--cf-motion-origin, left top)' };

function popoverFrame(open) {
  const reduced = prefersReducedMotion();
  const leaving = open === false;
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: leaving ? { opacity: 0 } : { opacity: 1 },
      exit: { opacity: 0, transition: transition.exit },
      transition: leaving ? transition.exit : transition.enter,
      style: surfaceStyle,
    };
  }
  return {
    initial: { opacity: 0, scale: 0.98 },
    animate: leaving ? { opacity: 0, scale: 0.98 } : { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.98, transition: transition.exit },
    transition: leaving ? transition.exit : transition.enter,
    style: surfaceStyle,
  };
}

export function presenceMotion() {
  return popoverFrame(true);
}

export function anchoredMotion(open) {
  return { ...popoverFrame(open), initial: false };
}

function useClosedHider(open, ref) {
  const openRef = useRef(open);
  openRef.current = open;
  return (definition) => {
    if (definition?.opacity === 0 && !openRef.current && ref.current?.matches?.(':popover-open')) ref.current.hidePopover();
  };
}

function describedBy(id, help, invalid) {
  if (!invalid) return help || undefined;
  return help ? help + ' quick-error' : 'quick-error';
}

export function QuickEditor({ store, snap }) {
  const liveEditor = snap.editor;
  const retainedEditor = useRef(null);
  if (liveEditor) retainedEditor.current = liveEditor;
  const editor = liveEditor ?? retainedEditor.current;
  const open = Boolean(liveEditor);
  const ref = useRef(null);
  const hideWhenClosed = useClosedHider(open, ref);
  useEffect(() => {
    if (open || !ref.current) return undefined;
    const pop = ref.current;
    const timer = setTimeout(() => {
      if (pop.matches(':popover-open')) pop.hidePopover();
    }, prefersReducedMotion() ? 0 : duration.fast * 1000);
    return () => clearTimeout(timer);
  }, [open]);
  const [positionOpen, setPositionOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const transferOptions = useRef(null);
  const fields = editor?.fields ?? {};
  const invalid = editor?.invalidField;
  useLayoutEffect(() => {
    const pop = ref.current;
    if (!pop || !editor || !open) return undefined;
    if (!pop.matches(':popover-open')) pop.showPopover();
    const rect = editor.point
      ? { left: editor.point.x, right: editor.point.x, top: editor.point.y, bottom: editor.point.y }
      : editor.pendingTransfer
        ? document.getElementById('node-' + editor.pendingTransfer.to)?.getBoundingClientRect()
        : document.getElementById((editor.kind === 'node' ? 'node-' : 'edge-') + (editor.sourceEditor?.id ?? editor.id))?.getBoundingClientRect();
    if (rect) {
      placeContextPopover(pop, rect);
      setMotionOrigin(pop, rect);
    }
    const input = document.getElementById(editor.options ? 'quick-provider' : editor.kind === 'node' ? 'quick-name' : 'quick-transfer-value');
    const focusTarget = !input || input.hidden || input.disabled ? document.getElementById('close-quick-editor') : input;
    focusTarget?.focus({ preventScroll: true });
    if (focusTarget === input) input.select();
    if (rect) return watchContext(pop, rect);
  }, [open, editor?.nonce, positionOpen, snapshotOpen]);
  useEffect(() => {
    if (editor?.section === 'position') setPositionOpen(true);
    if (editor?.section === 'snapshot') setSnapshotOpen(true);
    if (editor?.section === 'transfer' && transferOptions.current) transferOptions.current.open = true;
    if (editor?.invalidField) document.getElementById(editor.invalidField)?.focus();
  }, [editor?.section, editor?.invalidField, editor?.error]);
  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event) => {
      if (ref.current?.contains(event.target)) return;
      const saved = store.applyEditor(false);
      if (saved && event.target.isConnected) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('pointerdown', dismiss, true);
    if (!editor?.pendingTransfer) document.addEventListener('click', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('click', dismiss, true);
    };
  }, [store, open, editor?.nonce]);
  if (!editor) return null;
  const node = editor.kind === 'node';
  const type = fields['quick-type'];
  const account = accountTypes.has(type);
  const expense = type === 'expense';
  const share = expense && fields['quick-share-enabled'];
  const mode = fields['quick-schedule'];
  const compact = node && editor.canDuplicate && !editor.options;
  const special = { once: 'Una tantum', interval: 'Ogni ' + fields['quick-schedule-interval'] + ' mesi', installments: 'Annuale in 12 quote' }[mode];
  const transferMode = fields['quick-transfer-mode'];
  const setField = (id, value) => {
    const patch = { [id]: value };
    if (compact && id === 'quick-type') {
      const amount = fields['quick-flow'].replace(/^[+-]/, '');
      patch['quick-flow'] = (value === 'expense' ? '-' : '+') + amount;
    }
    if (id === 'quick-schedule') {
      const previous = fields['quick-schedule-start'] ?? '';
      if (previous) patch['quick-schedule-start'] = value === 'once' ? previous.slice(0, 7) : previous.length === 7 ? previous + '-01' : previous;
    }
    store.patchEditor(patch);
  };
  let quote = '—';
  if (share) {
    try {
      quote = store.money(sharedExpenseShareCents(toCents(fields['quick-share-total'], 'Totale della spesa'), Number(fields['quick-share-people'])));
    } catch {
      quote = '—';
    }
  }
  let movementCount = '';
  if (node && account) {
    try {
      const { length } = parseObservedMovements(fields['quick-observed-movements'] ?? '');
      movementCount = length === 1 ? '1 movimento pronto.' : length + ' movimenti pronti.';
    } catch (error) {
      movementCount = error.message;
    }
  }
  let reconciliation = null;
  if (node && account && fields['quick-observed-date'] && String(fields['quick-observed-balance'] ?? '').trim()) {
    try {
      const amount = toCents(fields['quick-observed-balance'], 'Saldo rilevato', true);
      const forecast = forecastBalanceOnDate(snap.board, editor.id, fields['quick-observed-date'], snap.projectionStart, snap.horizon);
      reconciliation = forecast === null ? { outside: true } : { forecast: store.money(forecast), difference: store.money(amount - forecast) };
    } catch {
      reconciliation = null;
    }
  }
  const privacy = snap.privacy;
  const hideTransferValue = privacy && !editor.pendingTransfer;
  const field = (id, label, props, help) => h('div', { className: 'field' },
    h('label', { htmlFor: id }, label),
    h('input', {
      id, name: props.name, value: fields[id] ?? '', hidden: privacy && props.priv,
      'aria-invalid': invalid === id || undefined,
      'aria-describedby': describedBy(id, help, invalid === id),
      readOnly: props.readOnly, inputMode: props.inputMode, type: props.type, min: props.min, step: props.step, maxLength: props.maxLength,
      onChange: (event) => setField(id, event.target.value),
    }),
    privacy && props.priv && h('span', { className: 'private-amount-placeholder' }, 'Valore nascosto'),
    help && h('p', { id: help, className: 'field-help' }, props.help));
  return h(motion.div, {
    ...anchoredMotion(open),
    onAnimationComplete: hideWhenClosed,
    id: 'quick-editor', ref, className: 'context-popover', popover: 'manual', role: 'dialog', 'aria-labelledby': 'quick-title',
    onKeyDown: (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      store.closeEditor();
    },
  },
  h('form', {
    id: 'quick-form',
    onSubmit: (event) => { event.preventDefault(); store.applyEditor(); },
    onKeyDown: (event) => {
      if (event.key !== 'Enter' || !event.target.matches('input') || event.nativeEvent.isComposing) return;
      event.preventDefault();
      store.applyEditor();
    },
  },
  h('div', { className: 'quick-heading' },
    h('h2', { id: 'quick-title' }, editor.options ? 'Opzioni del flusso' : editor.title),
    h('button', { id: 'close-quick-editor', 'data-popover-close': '', className: 'icon-button', type: 'button', 'aria-label': 'Chiudi editor', onClick: () => editor.copy ? store.cancelFlowCopy() : editor.pendingTransfer ? store.closeEditor() : store.applyEditor() }, h(Icon, { name: 'xmark' }))),
  h('div', { id: 'quick-node-fields', hidden: !node },
    editor.copy && h('p', { className: 'field-help' }, 'I collegamenti non vengono copiati. L’originale non cambia.'),
    !editor.options && field('quick-name', 'Nome', { name: 'name', maxLength: 60 }),
    compact && h(Fragment, null,
      h('div', { className: 'field' }, h('label', { htmlFor: 'quick-type' }, 'Tipo'),
        h('select', { id: 'quick-type', value: type, disabled: Boolean(editor.copy || editor.typeLocked),
          onChange: (event) => setField('quick-type', event.target.value) },
        h('option', { value: 'source' }, 'Entrata'), h('option', { value: 'expense' }, 'Spesa'))),
      field('quick-flow', 'Importo (€)', { inputMode: 'decimal', priv: true, readOnly: share }),
      h('div', { className: 'field' }, h('label', { htmlFor: 'quick-schedule' }, 'Cadenza'),
        special ? h('input', { id: 'quick-schedule', value: special, readOnly: true })
          : h('select', { id: 'quick-schedule', value: mode || 'monthly',
            onChange: (event) => setField('quick-schedule', event.target.value === 'monthly' && !fields['quick-schedule-start'] ? '' : event.target.value) },
          h('option', { value: 'monthly' }, 'Mensile'), h('option', { value: 'annual' }, 'Annuale')))),
    !compact && h(Fragment, null,
    field('quick-provider', 'Fornitore', { name: 'provider', maxLength: 60 }),
    !editor.options && h('div', { className: 'field' }, h('label', { htmlFor: 'quick-type' }, 'Tipo'),
      h('select', { id: 'quick-type', name: 'type', disabled: Boolean(editor.copy), value: type ?? 'bank', onChange: (event) => setField('quick-type', event.target.value) },
        Object.entries({ bank: 'Conto bancario', deposit: 'Conto deposito', investment: 'Investimento', savings: 'Risparmio', cash: 'Liquidità', source: 'Entrata', expense: 'Spesa', other: 'Altro' }).map(([value, label]) => h('option', { key: value, value }, label)))),
    h('div', { className: 'quick-account-field field', hidden: !account }, field('quick-opening', 'Saldo iniziale (€)', { name: 'opening', inputMode: 'decimal', priv: true })),
    h('details', { id: 'quick-balance-snapshot', className: 'quick-account-field summary', hidden: !account, open: snapshotOpen, onToggle: (event) => { if (typeof event.currentTarget?.open === 'boolean') setSnapshotOpen(event.currentTarget.open); } },
      h('summary', null, 'Saldo rilevato'),
      field('quick-observed-date', 'Data del saldo rilevato', { name: 'observedDate', type: 'date' }),
      field('quick-observed-balance', 'Saldo rilevato (€)', { name: 'observedBalance', inputMode: 'decimal', priv: true }),
      h('div', { className: 'form-summary', id: 'quick-reconciliation', 'aria-live': 'polite', hidden: !reconciliation },
        h('p', { id: 'quick-reconciliation-status', className: 'field-help' }, reconciliation?.outside ? 'La data è fuori dal periodo della simulazione.' : ''),
        h('dl', { id: 'quick-reconciliation-values', hidden: !reconciliation || reconciliation.outside },
          h('dt', null, 'Previsione alla stessa data'), h('dd', { id: 'quick-reconciliation-forecast', 'data-private-amount': '' }, snap.privacy ? '••••' : reconciliation?.forecast),
          h('dt', null, 'Differenza rispetto alla previsione'), h('dd', { id: 'quick-reconciliation-difference', 'data-private-amount': '' }, snap.privacy ? '••••' : reconciliation?.difference))),
      h('div', { className: 'field' },
        h('label', { htmlFor: 'quick-observed-movements' }, 'Movimenti verificati (€)'),
        h('textarea', {
          id: 'quick-observed-movements', name: 'observedMovements', rows: 3, 'data-private-input': '', value: fields['quick-observed-movements'] ?? '',
          hidden: privacy, 'aria-invalid': invalid === 'quick-observed-movements' || undefined,
          'aria-describedby': describedBy('quick-observed-movements', 'quick-observed-movements-help', invalid === 'quick-observed-movements'),
          onChange: (event) => setField('quick-observed-movements', event.target.value),
        }),
        privacy && h('span', { className: 'private-amount-placeholder' }, 'Valore nascosto'),
        h('p', { id: 'quick-observed-movements-help', className: 'field-help' }, 'Una riga per movimento: AAAA-MM-GG; importo con segno; descrizione facoltativa. Il salvataggio sostituisce l’elenco di questo conto. I dati restano nel browser e non modificano la previsione.'),
        h('output', { id: 'quick-observed-movements-count', className: 'field-help', htmlFor: 'quick-observed-movements' }, movementCount)),
      h('button', { type: 'submit' }, 'Salva saldo e movimenti')),
    h('div', { id: 'quick-flow-field', className: 'field', hidden: share || editor.options },
      field('quick-flow', 'Importo del flusso (€)', { name: 'flow', inputMode: 'decimal', priv: true, help: '+ entrata, − uscita' }, 'quick-flow-help')),
    h('label', { id: 'quick-share-toggle-field', htmlFor: 'quick-share-enabled', hidden: !expense },
      h('input', { id: 'quick-share-enabled', type: 'checkbox', checked: Boolean(fields['quick-share-enabled']), onChange: (event) => setField('quick-share-enabled', event.target.checked) }),
      ' Spesa condivisa'),
    h('div', { id: 'quick-share-fields', className: 'field', hidden: !share },
      field('quick-share-total', 'Spesa totale (€)', { inputMode: 'decimal', priv: true }),
      h('div', { className: 'field' }, h('label', { htmlFor: 'quick-share-people' }, 'Partecipanti (te incluso)'),
        h('input', { id: 'quick-share-people', type: 'number', min: 1, step: 1, value: fields['quick-share-people'] ?? '', onChange: (event) => setField('quick-share-people', event.target.value) })),
      h('p', { className: 'field-help' }, 'La tua quota ', h('output', { id: 'quick-share-amount', htmlFor: 'quick-share-total quick-share-people', 'data-private-amount': '' }, snap.privacy ? '••••' : quote))),
    h('div', { className: 'field' }, h('label', { htmlFor: 'quick-schedule' }, 'Cadenza del flusso'),
      h('select', { id: 'quick-schedule', name: 'schedule', value: mode ?? '', onChange: (event) => setField('quick-schedule', event.target.value) },
        h('option', { value: '' }, 'Mensile, dal mese iniziale'),
        (!editor.options || mode === 'monthly') && h('option', { value: 'monthly' }, 'Mensile con data'),
        h('option', { value: 'annual' }, 'Annuale, importo intero'),
        h('option', { value: 'installments' }, 'Annuale, in 12 quote'),
        h('option', { value: 'once' }, 'Una tantum'),
        h('option', { value: 'interval' }, 'Ogni N mesi'))),
    h('div', { id: 'quick-schedule-fields', className: 'field', hidden: !mode || (editor.options && mode === 'annual' && !fields['quick-schedule-start']) },
      h('label', { htmlFor: 'quick-schedule-start' }, mode === 'once' ? 'Mese della spesa o entrata' : 'Data di partenza'),
      h('input', { id: 'quick-schedule-start', name: 'scheduleStart', type: mode === 'once' ? 'month' : 'date', value: fields['quick-schedule-start'] ?? '', onChange: (event) => setField('quick-schedule-start', event.target.value) }),
      h('div', { id: 'quick-schedule-interval-field', className: 'field', hidden: mode !== 'interval' },
        h('label', { htmlFor: 'quick-schedule-interval' }, 'Ogni quanti mesi'),
        h('input', { id: 'quick-schedule-interval', name: 'scheduleInterval', type: 'number', min: 1, step: 1, value: fields['quick-schedule-interval'] ?? '', onChange: (event) => setField('quick-schedule-interval', event.target.value) }))),
    h('div', { className: 'quick-account-field field', hidden: !account }, field('quick-rate', 'Rendimento annuo (%)', { name: 'annualRate', inputMode: 'decimal', priv: true })),
    h('details', { id: 'quick-position', className: 'summary', open: positionOpen, onToggle: (event) => { if (typeof event.currentTarget?.open === 'boolean') setPositionOpen(event.currentTarget.open); } },
      h('summary', null, 'Posizione sulla board'),
      field('quick-position-x', 'Posizione orizzontale (px)', { name: 'positionX', type: 'number', min: 0, step: 1 }),
      field('quick-position-y', 'Posizione verticale (px)', { name: 'positionY', type: 'number', min: 0, step: 1 }),
      !editor.copy && h('button', { type: 'submit', formNoValidate: true }, 'Salva modifiche')),
    !editor.options && h('details', { className: 'summary' }, h('summary', null, 'Riepilogo del mese 1'), h('div', { id: 'quick-node-summary', className: 'form-summary' })))),
  h('div', { id: 'quick-transfer-fields', hidden: node },
    h('p', { id: 'quick-transfer-route', className: 'connection-summary' }, editor.route),
    h('p', { id: 'quick-linked-flow', className: 'field-help', hidden: !editor.linked }, 'L’importo si imposta nel nodo, non sulla freccia.'),
    editor.editableDates && h('div', { className: 'field' }, h('label', { htmlFor: 'quick-transfer-value' }, transferMode === 'percent' ? 'Percentuale delle entrate (%)' : 'Importo (€)'),
      h('input', {
        id: 'quick-transfer-value', name: 'value', inputMode: 'decimal', value: fields['quick-transfer-value'] ?? '',
        disabled: editor.linked, hidden: hideTransferValue, required: Boolean(editor.pendingTransfer),
        type: privacy && editor.pendingTransfer ? 'password' : 'text', autoComplete: 'off',
        'data-private-input': '', 'aria-invalid': invalid === 'quick-transfer-value' || undefined,
        'aria-describedby': describedBy('quick-transfer-value', editor.pendingTransfer ? 'quick-new-transfer-help' : null, invalid === 'quick-transfer-value'),
        onChange: (event) => setField('quick-transfer-value', event.target.value),
      }),
      hideTransferValue && h('span', { className: 'private-amount-placeholder' }, 'Valore nascosto'),
      editor.pendingTransfer && h('p', { className: 'field-help', id: 'quick-new-transfer-help' },
        transferMode === 'fixed' && 'Inserisci 0 per creare il collegamento senza spostare denaro. ',
        privacy && 'Le cifre e gli importi salvati restano nascosti.')),
    !node && field('quick-transfer-label', 'Nome (facoltativo)', { name: 'transferLabel', maxLength: 60 }),
    editor.canHaveFee && field('quick-transfer-fee', 'Commissione (facoltativa)', {
      name: 'transferFee', inputMode: 'decimal', priv: true, help: 'Costo fisso in € a carico del conto di partenza, per ogni trasferimento eseguito.',
    }, 'quick-transfer-fee-help'),
    !node && h('details', { key: editor.nonce, id: 'quick-transfer-options', ref: transferOptions, className: 'summary' },
      h('summary', null, 'Opzioni del collegamento'),
    !node && !editor.pendingTransfer && h('fieldset', { id: 'quick-transfer-endpoints' },
      h('legend', null, 'Estremi del collegamento'),
      ['from', 'to'].map((end) => {
        const id = 'quick-transfer-' + end;
        const transfer = snap.board.transfers.find((item) => item.id === editor.id);
        const choices = snap.board.nodes.filter((item) => transfer && canReconnect(snap.board, transfer,
          end === 'from' ? item.id : fields['quick-transfer-from'],
          end === 'to' ? item.id : fields['quick-transfer-to']));
        return h('div', { key: end, className: 'field' },
          h('label', { htmlFor: id }, end === 'from' ? 'Cambia partenza' : 'Cambia arrivo'),
          h('select', {
            id, name: end === 'from' ? 'transferFrom' : 'transferTo', value: fields[id],
            disabled: choices.length < 2, 'aria-invalid': invalid === id || undefined,
            'aria-describedby': invalid === id ? 'quick-error' : undefined,
            onChange: (event) => setField(id, event.target.value),
          }, choices.map((item) => h('option', { key: item.id, value: item.id }, item.name))));
      })),
    editor.editableDates && h('div', { className: 'field' }, h('label', { htmlFor: 'quick-transfer-mode' }, 'Movimento'),
      h('select', { id: 'quick-transfer-mode', name: 'mode', value: transferMode ?? 'fixed', disabled: editor.linked, onChange: (event) => setField('quick-transfer-mode', event.target.value) },
        h('option', { value: 'fixed' }, 'Importo fisso'), h('option', { value: 'percent' }, 'Percentuale delle entrate'))),
    editor.editableDates && h('div', { className: 'field' }, h('label', { htmlFor: 'quick-transfer-frequency' }, 'Frequenza'),
      h('select', { id: 'quick-transfer-frequency', name: 'frequency', value: fields['quick-transfer-frequency'] ?? 'monthly', disabled: editor.linked, onChange: (event) => setField('quick-transfer-frequency', event.target.value) },
        h('option', { value: 'monthly' }, 'Ogni mese'), h('option', { value: 'annual' }, 'Ogni anno'), h('option', { value: 'once' }, 'Una volta'))),
    h('div', { id: 'quick-transfer-dates', hidden: !editor.editableDates },
      field('quick-transfer-start', 'Data di inizio', { name: 'transferStart', type: 'date' }),
      h('div', { className: 'field' }, h('label', { htmlFor: 'quick-transfer-end' }, 'Data di fine (facoltativa)'),
        h('input', {
          id: 'quick-transfer-end', name: 'transferEnd', type: 'date', value: fields['quick-transfer-end'] ?? '',
          'aria-invalid': invalid === 'quick-transfer-end' || undefined,
          'aria-describedby': invalid === 'quick-transfer-end' ? 'quick-error' : undefined,
          onChange: (event) => setField('quick-transfer-end', event.target.value),
        })),
      h('div', { className: 'field' }, h('label', { htmlFor: 'quick-transfer-exclusions' }, 'Date da saltare'),
        h('input', {
          id: 'quick-transfer-exclusions', name: 'transferExclusions', value: fields['quick-transfer-exclusions'] ?? '',
          'aria-invalid': invalid === 'quick-transfer-exclusions' || undefined,
          'aria-describedby': describedBy('quick-transfer-exclusions', 'quick-transfer-exclusions-help', invalid === 'quick-transfer-exclusions'),
          onChange: (event) => setField('quick-transfer-exclusions', event.target.value),
        }),
        h('p', { id: 'quick-transfer-exclusions-help', className: 'field-help' }, 'Usa il formato AAAA-MM-GG. Separa più date con una virgola.')),
      h('div', { className: 'field' }, h('label', { htmlFor: 'quick-transfer-overrides' }, 'Importi per singola data (€)'),
        h('textarea', {
          id: 'quick-transfer-overrides', name: 'transferOverrides', rows: 2, value: fields['quick-transfer-overrides'] ?? '', hidden: privacy,
          'data-private-input': '', 'aria-invalid': invalid === 'quick-transfer-overrides' || undefined,
          'aria-describedby': describedBy('quick-transfer-overrides', 'quick-transfer-overrides-help', invalid === 'quick-transfer-overrides'),
          onChange: (event) => setField('quick-transfer-overrides', event.target.value),
        }),
        privacy && h('span', { className: 'private-amount-placeholder' }, 'Valore nascosto'),
        h('p', { id: 'quick-transfer-overrides-help', className: 'field-help' }, 'Una riga per occorrenza, ad esempio 2026-07-15 = 150,00.'))))),
  h('p', { id: 'quick-error', role: 'alert' }, editor.error)),
  h('div', { className: 'quick-actions' },
    editor.copy ? h(Fragment, null,
      h('button', { type: 'submit', form: 'quick-form', className: 'primary-button', formNoValidate: true }, 'Aggiungi copia'),
      h('button', { type: 'button', onClick: () => store.cancelFlowCopy() }, 'Annulla'))
      : !editor.options && editor.canDuplicate && ['source', 'expense'].includes(type) && !snap.readOnly
        && h('button', { id: 'quick-duplicate', type: 'button', onClick: () => store.duplicateFlow() }, 'Duplica'),
    editor.pendingTransfer && h(Fragment, null,
      h('button', { type: 'submit', form: 'quick-form', className: 'primary-button' }, 'Crea collegamento'),
      h('button', { type: 'button', onClick: () => store.closeEditor() }, 'Annulla')),
    !editor.options && !editor.copy && !editor.pendingTransfer && h('button', {
    id: 'quick-delete', className: 'danger-button flow-hold-cue', type: 'button',
    onClick: () => { if (store.deleteSelection({ kind: editor.kind, id: editor.id })) store.closeEditor(); },
    }, 'Elimina')));
}

export function NewNodeDialog({ store, snap }) {
  const ref = useRef(null);
  const liveDraft = snap.newNode;
  const retainedDraft = useRef(null);
  if (liveDraft) retainedDraft.current = liveDraft;
  const draft = liveDraft ?? retainedDraft.current;
  const open = Boolean(liveDraft);
  const hideWhenClosed = useClosedHider(open, ref);
  useEffect(() => {
    if (open || !ref.current) return undefined;
    const pop = ref.current;
    const timer = setTimeout(() => {
      if (pop.matches(':popover-open')) pop.hidePopover();
    }, prefersReducedMotion() ? 0 : duration.fast * 1000);
    return () => clearTimeout(timer);
  }, [open]);
  useLayoutEffect(() => {
    const pop = ref.current;
    if (!pop || !draft || !open) return;
    if (!pop.matches(':popover-open')) pop.showPopover();
    const anchor = draft.anchor?.left != null ? draft.anchor : draft.anchor?.x != null
      ? { left: draft.anchor.x, right: draft.anchor.x, top: draft.anchor.y, bottom: draft.anchor.y }
      : null;
    if (anchor) {
      placeContextPopover(pop, anchor);
      setMotionOrigin(pop, anchor);
    }
    pop.querySelector('button[name="type"]')?.focus({ preventScroll: true });
    if (anchor) return watchContext(pop, anchor);
  }, [open, draft?.nonce]);
  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event) => {
      if (ref.current?.contains(event.target)) return;
      store.closeNewNode(false);
    };
    document.addEventListener('pointerdown', dismiss, true);
    return () => document.removeEventListener('pointerdown', dismiss, true);
  }, [store, open, draft?.nonce]);
  if (!draft) return null;
  const types = [
    ['source', '+', 'Entrata', 'Stipendio o altra fonte'],
    ['expense', '−', 'Spesa', 'Uscita ricorrente'],
    ['bank', '▤', 'Conto', 'Saldo e movimenti'],
    ['deposit', '▣', 'Deposito', 'Saldo e rendimento'],
    ['investment', '↗', 'Investimento', 'Capitale e rendimento'],
    ['savings', '◇', 'Risparmio', 'Disponibilità accantonata'],
  ];
  return h(motion.div, {
    ...anchoredMotion(open),
    onAnimationComplete: hideWhenClosed,
    id: 'new-node-dialog', ref, className: 'context-popover', popover: 'manual', role: 'dialog', 'aria-labelledby': 'new-node-title',
    onKeyDown: (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      store.closeNewNode();
    },
  },
  h('form', {
    id: 'new-node-form',
    onSubmit: (event) => {
      event.preventDefault();
      store.createNode(event.nativeEvent.submitter?.value);
    },
  },
  h('h2', { id: 'new-node-title', className: 'visually-hidden' }, 'Cosa vuoi aggiungere?'),
  h('button', { id: 'close-new-node', 'data-popover-close': '', className: 'icon-button visually-hidden', type: 'button', 'aria-label': 'Chiudi selettore', onClick: () => store.closeNewNode() }, h(Icon, { name: 'xmark' })),
  h('div', { className: 'node-chooser-content' },
    h('div', { className: 'node-type-grid' }, types.map(([value, icon, title, detail]) => h('button', { key: value, type: 'submit', name: 'type', value },
      h('span', { className: 'type-icon', 'aria-hidden': true }, icon),
      h('span', null, h('strong', null, title), h('small', null, detail)))),
      !draft.originId && h('button', { type: 'button', onClick: () => { store.closeNewNode(false); if (!store.getSnapshot().connectMode) store.toggleConnect(); document.getElementById('board-viewport')?.focus(); } },
        h('span', { className: 'type-icon', 'aria-hidden': true }, '↔'),
        h('span', null, h('strong', null, 'Trasferimento'), h('small', null, 'Collega due nodi')))))));
}

function watchContext(pop, rect) {
  const update = () => placeContextPopover(pop, rect);
  const observer = new ResizeObserver(update);
  observer.observe(pop);
  window.addEventListener('resize', update);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', update);
  };
}

function useAnchoredPopover(open, anchorId, placement, focusId) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const pop = ref.current;
    const anchor = document.getElementById(anchorId);
    if (!pop) return;
    if (!open) {
      anchor?.setAttribute('aria-expanded', 'false');
      if (prefersReducedMotion() && pop.matches(':popover-open')) pop.hidePopover();
      return;
    }
    anchor?.setAttribute('aria-expanded', 'true');
    if (!pop.matches(':popover-open')) pop.showPopover();
    if (!anchor) return;
    document.getElementById(focusId)?.focus({ preventScroll: true });
    return autoUpdate(anchor, pop, () => {
      const rect = anchor.getBoundingClientRect();
      const place = placePopover(rect, { width: pop.offsetWidth, height: pop.offsetHeight },
        { width: innerWidth, height: innerHeight }, placement);
      pop.classList.toggle('is-docked', Boolean(place.docked));
      pop.style.left = place.docked ? '' : place.left + 'px';
      pop.style.top = place.docked ? '' : place.top + 'px';
      setMotionOrigin(pop, rect);
    });
  }, [open, anchorId, placement, focusId]);
  return ref;
}

export function BackupPopover({ store, snap }) {
  const ref = useAnchoredPopover(snap.backupOpen, 'open-backup', 'right-start', 'export-backup');
  const hideWhenClosed = useClosedHider(snap.backupOpen, ref);
  const fileRef = useRef(null);
  useEffect(() => {
    if (snap.backupOpen && fileRef.current) fileRef.current.value = '';
  }, [snap.backupOpen]);
  useEffect(() => {
    if (!snap.backupOpen) return undefined;
    const onPointer = (event) => {
      if (ref.current?.contains(event.target) || event.target.id === 'open-backup') return;
      if (snap.backupPending || snap.backupRestoring) return;
      store.closeBackup();
    };
    const onKey = (event) => {
      if (event.key !== 'Escape' || !snap.backupOpen) return;
      const elsewhere = document.activeElement?.closest?.('dialog[open], [popover]:popover-open');
      if (elsewhere && elsewhere !== ref.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (!snap.backupRestoring) store.closeBackup();
      document.getElementById('open-backup')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [store, snap.backupOpen, snap.backupPending, snap.backupRestoring]);
  const disabled = snap.backupRestoring;
  return h(motion.div, { ...anchoredMotion(snap.backupOpen), onAnimationComplete: hideWhenClosed, id: 'backup', ref, className: 'anchored-popover', popover: 'manual', role: 'dialog', 'aria-labelledby': 'backup-heading' },
    h('div', { className: 'dialog-heading' },
      h('h2', { id: 'backup-heading' }, 'Backup della board'),
      h('button', { id: 'close-backup', className: 'icon-button', type: 'button', 'aria-label': 'Chiudi backup', disabled, onClick: () => store.closeBackup() }, h(Icon, { name: 'xmark' }))),
    h('div', { className: 'editor' },
      h('p', { id: 'backup-privacy-warning', className: 'field-help', hidden: !snap.privacy }, 'La privacy è attiva. Il backup JSON contiene comunque gli importi in chiaro.'),
      h('div', { className: 'editor-actions' },
        h('button', {
          id: 'export-backup', type: 'button', disabled, 'aria-describedby': snap.privacy ? 'backup-privacy-warning' : undefined,
          onClick: () => store.downloadBackup(),
        }, 'Scarica backup JSON')),
      h('div', { className: 'field' },
        h('label', { htmlFor: 'backup-file' }, 'Ripristina da un file di backup JSON'),
        h('input', { id: 'backup-file', ref: fileRef, type: 'file', accept: '.json,application/json', 'aria-describedby': 'backup-help', disabled, onChange: (event) => store.readBackupFile(event.target.files?.[0]) }),
        h('p', { id: 'backup-help', className: 'field-help' }, 'Il ripristino sostituisce la board corrente.')),
      h('div', { className: 'editor-actions' },
        h('button', { id: 'restore-backup', type: 'button', disabled: disabled || !snap.backupPending, onClick: () => store.confirmRestore() }, 'Ripristina board')),
      h('p', { id: 'backup-status', className: 'field-help', role: 'status' }, snap.backupStatus)));
}

export function CurrencyPopover({ store, snap }) {
  const ref = useAnchoredPopover(snap.currencyOpen, 'open-currency', 'right-start', 'display-currency');
  const hideWhenClosed = useClosedHider(snap.currencyOpen, ref);
  const [code, setCode] = useState(snap.currencyCode);
  const [rate, setRate] = useState('');
  const [error, setError] = useState('');
  const initial = useRef({ code: snap.currencyCode, rate: '' });
  useEffect(() => {
    if (!snap.currencyOpen) return;
    const nextRate = snap.currencyCode === 'EUR' ? '' : String(snap.currencyRate).replace('.', ',');
    setCode(snap.currencyCode);
    setRate(nextRate);
    setError('');
    initial.current = { code: snap.currencyCode, rate: nextRate };
  }, [snap.currencyOpen, snap.currencyCode, snap.currencyRate]);
  useEffect(() => {
    if (!snap.currencyOpen) return undefined;
    const onPointer = (event) => {
      if (ref.current?.contains(event.target) || event.target.id === 'open-currency') return;
      if (store.isCurrencyDirty(initial.current, { code, rate })) return;
      store.closeCurrency();
    };
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      store.closeCurrency();
      document.getElementById('open-currency')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [store, snap.currencyOpen, code, rate]);
  return h(motion.div, { ...anchoredMotion(snap.currencyOpen), onAnimationComplete: hideWhenClosed, id: 'currency-view', ref, className: 'anchored-popover', popover: 'manual', role: 'dialog', 'aria-labelledby': 'currency-heading' },
    h('form', {
      id: 'currency-form', className: 'editor',
      onSubmit: (event) => {
        event.preventDefault();
        try {
          store.applyCurrency(code, rate);
        } catch (failure) {
          setError(failure.message);
        }
      },
    },
    h('div', { className: 'dialog-heading' },
      h('h2', { id: 'currency-heading' }, 'Valuta di visualizzazione'),
      h('button', { id: 'close-currency', className: 'icon-button', type: 'button', 'aria-label': 'Chiudi', onClick: () => store.closeCurrency() }, h(Icon, { name: 'xmark' }))),
    h('p', { className: 'field-help' }, 'La conversione è indicativa. Dati, calcoli, campi di modifica e backup restano in EUR.'),
    h('div', { className: 'field' }, h('label', { htmlFor: 'display-currency' }, 'Valuta'),
      h('select', {
        id: 'display-currency', value: code, onChange: (event) => {
          const next = event.target.value;
          setCode(next);
          setRate(next === snap.currencyCode && next !== 'EUR' ? String(snap.currencyRate).replace('.', ',') : '');
          setError('');
        },
      },
      h('option', { value: 'EUR' }, 'EUR · Euro'), h('option', { value: 'USD' }, 'USD · Dollaro USA'), h('option', { value: 'GBP' }, 'GBP · Sterlina'))),
    h('div', { id: 'currency-rate-field', className: 'field', hidden: code === 'EUR' },
      h('label', { id: 'currency-rate-label', htmlFor: 'currency-rate' }, '1 EUR = … ' + code),
      h('input', { id: 'currency-rate', 'data-private-input': '', inputMode: 'decimal', value: rate, hidden: snap.privacy, onChange: (event) => setRate(event.target.value) }),
      snap.privacy && h('span', { className: 'private-amount-placeholder' }, 'Valore nascosto')),
    h('p', { id: 'currency-error', className: 'field-error', role: 'alert' }, error),
    h('div', { className: 'editor-actions' }, h('button', { className: 'primary-button', type: 'submit' }, 'Applica'))));
}

export function ScenarioEditor({ store, snap }) {
  const editor = snap.scenarioEditor;
  const ref = useAnchoredPopover(Boolean(editor), editor?.action === 'copy' ? 'scenario-options' : 'scenario-create', 'bottom-start', 'scenario-name');
  useEffect(() => {
    if (!editor) return undefined;
    const onPointer = (event) => {
      if (ref.current?.contains(event.target)) return;
      if (editor.name !== editor.initialName || snap.scenarioBusy) return;
      store.closeScenarioEditor();
    };
    const onKey = (event) => {
      if (event.key !== 'Escape' || snap.scenarioBusy) return;
      event.preventDefault();
      event.stopPropagation();
      store.closeScenarioEditor();
      document.getElementById(editor.action === 'copy' ? 'scenario-options' : 'scenario-create')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [store, editor, snap.scenarioBusy]);
  const hideWhenClosed = useClosedHider(Boolean(editor), ref);
  useEffect(() => {
    if (editor || !ref.current) return undefined;
    const pop = ref.current;
    const timer = setTimeout(() => {
      if (pop.isConnected && pop.matches(':popover-open')) pop.hidePopover();
    }, prefersReducedMotion() ? 0 : duration.fast * 1000);
    return () => clearTimeout(timer);
  }, [editor]);
  return h(AnimatePresence, null, editor && h(motion.div, {
    key: 'scenario-editor',
    ...presenceMotion(),
    onAnimationComplete: hideWhenClosed,
    id: 'scenario-editor', ref, className: 'anchored-popover', popover: 'manual', role: 'dialog', 'aria-labelledby': 'scenario-editor-title',
  },
    h('form', {
      id: 'scenario-form', className: 'editor',
      onSubmit: (event) => { event.preventDefault(); void store.submitScenarioEditor(); },
    },
    h('div', { className: 'dialog-heading' },
      h('h2', { id: 'scenario-editor-title' }, editor.action === 'copy' ? 'Duplica scenario' : 'Nuovo scenario'),
      h('button', { id: 'scenario-cancel', className: 'icon-button', type: 'button', 'aria-label': 'Chiudi', onClick: () => store.closeScenarioEditor() }, h(Icon, { name: 'xmark' }))),
    h('div', { className: 'field' },
      h('label', { htmlFor: 'scenario-name' }, 'Nome'),
      h('input', { id: 'scenario-name', name: 'name', maxLength: 60, 'aria-describedby': 'scenario-error', enterKeyHint: 'done', value: editor.name, onChange: (event) => store.patchScenarioEditor({ name: event.target.value, error: '' }) }),
      h('p', { id: 'scenario-error', className: 'field-error', role: 'alert' }, editor.error)),
    h('div', { id: 'scenario-links-field', hidden: editor.action !== 'copy' },
      h('label', null, h('input', { id: 'scenario-keep-links', type: 'checkbox', checked: editor.keepLinks, onChange: (event) => store.patchScenarioEditor({ keepLinks: event.target.checked, error: editor.error }) }), ' Mantieni i collegamenti')),
    h('div', { className: 'editor-actions' },
      h('button', { className: 'primary-button', type: 'submit', id: 'scenario-save', disabled: editor.busy }, 'Crea'),
      h('button', { id: 'scenario-demo-create', type: 'button', hidden: editor.action !== 'create', onClick: () => store.createDemoScenario() }, 'Crea demo')))));
}
