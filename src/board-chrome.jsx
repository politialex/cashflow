import React, { memo, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ScenarioTabs } from './scenario-tabs.js';

const BoardHeader = memo(function BoardHeader({ session }) {
  const saveStatus = useSyncExternalStore(session.subscribe, session.getSaveStatus);
  return <>
    <a className="brand" href="#board-viewport" aria-label="Cashflow Studio">
      <span className="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
      <span>Cashflow <span>Studio</span></span>
    </a>
    <span id="storage-state" className="visually-hidden" role="status">{saveStatus}</span>
    <div className="scenario-bar" aria-label="Gestione scenari">
      <div className="scenario-strip">
        <div id="scenario-tabs" role="tablist" aria-label="Scenari"><ScenarioTabs session={session} /></div>
        <button id="scenario-options" className="icon-button" type="button" popoverTarget="scenario-actions" aria-label="Azioni scenario" hidden>
          <span className="fa-icon fa-ellipsis" aria-hidden="true" />
        </button>
        <form id="scenario-inline-form" hidden>
          <input id="scenario-inline-name" aria-label="Nome dello scenario" maxLength="60" required />
          <button className="icon-button" type="submit" aria-label="Salva nome"><span className="fa-icon fa-check" aria-hidden="true" /></button>
          <button id="scenario-inline-cancel" className="icon-button" type="button" aria-label="Annulla rinomina"><span className="fa-icon fa-xmark" aria-hidden="true" /></button>
        </form>
      </div>
      <button id="scenario-create" className="icon-button" type="button" aria-label="Nuovo scenario" title="Nuovo scenario" aria-haspopup="dialog" aria-controls="scenario-editor" aria-expanded="false"><span className="fa-icon fa-plus" aria-hidden="true" /></button>
    </div>
  </>;
});

const BoardToolbar = memo(function BoardToolbar({ session }) {
  const privacy = useSyncExternalStore(session.subscribe, session.getPrivacy);
  return <>
    <button id="toggle-nodes" className="icon-button" type="button" aria-label="Apri pannello Elementi" aria-controls="nodes-panel" aria-expanded="false"><span className="fa-icon fa-angle-right" aria-hidden="true" /></button>
    <button id="close-nodes" className="icon-button" type="button" aria-label="Chiudi pannello Elementi" hidden><span className="fa-icon fa-angle-left" aria-hidden="true" /></button>
    <div className="board-action-pair">
    <button id="add-node" className="primary-button icon-button" type="button" aria-label="Aggiungi" aria-haspopup="dialog" aria-controls="new-node-dialog">
      <span className="fa-icon fa-plus" aria-hidden="true" />
    </button>
    <button id="add-transfer" className="icon-button" type="button" aria-label="Collega" aria-pressed="false">
      <span className="fa-icon fa-diagram-project" aria-hidden="true" />
    </button>
    </div>
    <div className="board-action-pair">
    <button id="open-currency" className="icon-button" type="button" aria-label="Valuta di visualizzazione: EUR" aria-haspopup="dialog" aria-controls="currency-view" aria-expanded="false"><span data-currency-code="" aria-hidden="true">€</span></button>
    <button id="toggle-privacy" className="icon-button" type="button" aria-label="Nascondi importi" aria-pressed={privacy} onClick={session.togglePrivacy}>
      {privacy ? <span className="fa-icon fa-eye-slash" aria-hidden="true" /> : <span className="fa-icon fa-eye" aria-hidden="true" />}
    </button>
    </div>
    <div className="board-action-pair">
    <button id="open-table" className="icon-button" type="button" aria-label="Vista tabella" aria-controls="simulation" aria-expanded="false">
      <span className="fa-icon fa-table-cells" aria-hidden="true" />
    </button>
    <button id="open-backup" className="icon-button" type="button" aria-label="Download e ripristino backup" aria-haspopup="dialog" aria-controls="backup" aria-expanded="false">
      <span className="fa-icon fa-download" aria-hidden="true" />
    </button>
    </div>
  </>;
});

const ScenarioActions = memo(function ScenarioActions() {
  return <>
    <button id="scenario-delete" className="danger-button" type="button">Elimina</button>
    <button id="scenario-copy" type="button" aria-haspopup="dialog" aria-controls="scenario-editor" aria-expanded="false">Duplica</button>
    <button id="scenario-rename" type="button">Rinomina</button>
  </>;
});

const ScenarioEditor = memo(function ScenarioEditor() {
  return <>
    <form id="scenario-form" className="editor">
      <div className="dialog-heading"><h2 id="scenario-editor-title">Scenario</h2><button id="scenario-cancel" className="icon-button" type="button" aria-label="Chiudi"><span className="fa-icon fa-xmark" aria-hidden="true" /></button></div>
      <div className="field"><label htmlFor="scenario-name">Nome</label><input id="scenario-name" name="name" maxLength="60" aria-describedby="scenario-error" enterKeyHint="done" /><p id="scenario-error" className="field-error" role="alert"></p></div>
      <div id="scenario-links-field" hidden><label><input id="scenario-keep-links" type="checkbox" defaultChecked /> Mantieni i collegamenti</label></div>
      <div className="editor-actions">
        <button className="primary-button" type="submit" id="scenario-save">Crea</button>
        <button id="scenario-demo-create" type="button">Crea demo</button>
      </div>
    </form>
  </>;
});

const QuickEditor = memo(function QuickEditor() {
  return <>
    <form id="quick-form">
      <div className="quick-heading"><h2 id="quick-title">Modifica</h2><button id="close-quick-editor" data-popover-close="" className="icon-button" type="button" aria-label="Chiudi editor"><span className="fa-icon fa-xmark" aria-hidden="true" /></button></div>
      <div id="quick-node-fields">
        <div className="field"><label htmlFor="quick-name">Nome</label><input id="quick-name" name="name" maxLength="60" /></div>
        <div className="field"><label htmlFor="quick-provider">Fornitore</label><input id="quick-provider" name="provider" maxLength="60" /></div>
        <div className="field"><label htmlFor="quick-type">Tipo</label><select id="quick-type" name="type">
          <option value="bank">Conto bancario</option><option value="deposit">Conto deposito</option><option value="investment">Investimento</option><option value="savings">Risparmio</option><option value="cash">Liquidità</option><option value="source">Entrata</option><option value="expense">Spesa</option><option value="other">Altro</option>
        </select></div>
        <div className="quick-account-field field"><label htmlFor="quick-opening">Saldo iniziale (€)</label><input id="quick-opening" data-private-input="" name="opening" inputMode="decimal" /></div>
        <details id="quick-balance-snapshot" className="quick-account-field summary">
          <summary>Saldo rilevato</summary>
          <div className="field"><label htmlFor="quick-observed-date">Data del saldo rilevato</label><input id="quick-observed-date" name="observedDate" type="date" /></div>
          <div className="field"><label htmlFor="quick-observed-balance">Saldo rilevato (€)</label><input id="quick-observed-balance" data-private-input="" name="observedBalance" inputMode="decimal" /></div>
          <div className="form-summary" id="quick-reconciliation" aria-live="polite" hidden>
            <p id="quick-reconciliation-status" className="field-help"></p>
            <dl id="quick-reconciliation-values" hidden>
              <dt>Previsione alla stessa data</dt><dd id="quick-reconciliation-forecast"></dd>
              <dt>Differenza rispetto alla previsione</dt><dd id="quick-reconciliation-difference"></dd>
            </dl>
          </div>
        </details>
        <div id="quick-flow-field" className="field"><label htmlFor="quick-flow">Importo del flusso (€)</label><input id="quick-flow" data-private-input="" name="flow" inputMode="decimal" aria-describedby="quick-flow-help" /><p id="quick-flow-help" className="field-help">+ entrata, − uscita</p></div>
        <label id="quick-share-toggle-field" htmlFor="quick-share-enabled" hidden><input id="quick-share-enabled" type="checkbox" /> Spesa condivisa</label>
        <div id="quick-share-fields" className="field" hidden>
          <div className="field"><label htmlFor="quick-share-total">Spesa totale (€)</label><input id="quick-share-total" data-private-input="" inputMode="decimal" /></div>
          <div className="field"><label htmlFor="quick-share-people">Partecipanti (te incluso)</label><input id="quick-share-people" type="number" min="1" step="1" /></div>
          <p className="field-help">La tua quota <output id="quick-share-amount" htmlFor="quick-share-total quick-share-people"></output></p>
        </div>
        <div className="field"><label htmlFor="quick-schedule">Cadenza del flusso</label><select id="quick-schedule" name="schedule">
          <option value="">Mensile, dal mese iniziale</option><option value="monthly">Mensile con data</option>
          <option value="annual">Annuale, importo intero</option><option value="installments">Annuale, in 12 quote</option>
          <option value="once">Una tantum</option><option value="interval">Ogni N mesi</option>
        </select></div>
        <div id="quick-schedule-fields" className="field" hidden><label htmlFor="quick-schedule-start">Data di partenza</label>
          <input id="quick-schedule-start" name="scheduleStart" type="date" />
          <div id="quick-schedule-interval-field" className="field" hidden><label htmlFor="quick-schedule-interval">Ogni quanti mesi</label>
            <input id="quick-schedule-interval" name="scheduleInterval" type="number" min="1" step="1" />
          </div>
        </div>
        <div className="quick-account-field field"><label htmlFor="quick-rate">Rendimento annuo (%)</label><input id="quick-rate" data-private-input="" name="annualRate" inputMode="decimal" /></div>
        <details id="quick-position" className="summary">
          <summary>Posizione sulla board</summary>
          <div className="field"><label htmlFor="quick-position-x">Posizione orizzontale (px)</label><input id="quick-position-x" name="positionX" type="number" min="0" step="1" /></div>
          <div className="field"><label htmlFor="quick-position-y">Posizione verticale (px)</label><input id="quick-position-y" name="positionY" type="number" min="0" step="1" /></div>
          <button type="submit" formNoValidate>Salva modifiche</button>
        </details>
        <details className="summary"><summary>Riepilogo del mese 1</summary><div id="quick-node-summary" className="form-summary"></div></details>
      </div>
      <div id="quick-transfer-fields" hidden>
        <p id="quick-transfer-route" className="connection-summary"></p>
        <fieldset id="quick-transfer-endpoints" hidden>
          <legend>Estremi del collegamento</legend>
          <div className="field"><label htmlFor="quick-transfer-from">Conto di origine</label><select id="quick-transfer-from" name="transferFrom"></select></div>
          <div className="field"><label htmlFor="quick-transfer-to">Conto di destinazione</label><select id="quick-transfer-to" name="transferTo"></select></div>
        </fieldset>
        <p id="quick-linked-flow" className="field-help" hidden>Importo e cadenza seguono il nodo collegato. Modificali nel nodo.</p>
        <div className="field"><label htmlFor="quick-transfer-mode">Movimento</label><select id="quick-transfer-mode" name="mode"><option value="fixed">Importo fisso</option><option value="percent">Percentuale delle entrate</option></select></div>
        <div className="field"><label htmlFor="quick-transfer-value">Valore</label><input id="quick-transfer-value" data-private-input="" name="value" inputMode="decimal" /></div>
        <div className="field"><label htmlFor="quick-transfer-frequency">Frequenza</label><select id="quick-transfer-frequency" name="frequency"><option value="monthly">Ogni mese</option><option value="annual">Ogni anno</option><option value="once">Una volta</option></select></div>
        <div id="quick-transfer-dates" hidden>
          <div className="field"><label htmlFor="quick-transfer-start">Data di inizio</label><input id="quick-transfer-start" name="transferStart" type="date" /></div>
          <div className="field"><label htmlFor="quick-transfer-end">Data di fine (facoltativa)</label><input id="quick-transfer-end" name="transferEnd" type="date" /></div>
          <div className="field">
            <label htmlFor="quick-transfer-exclusions">Date da saltare</label>
            <input id="quick-transfer-exclusions" name="transferExclusions" aria-describedby="quick-transfer-exclusions-help" />
            <p id="quick-transfer-exclusions-help" className="field-help">Usa il formato AAAA-MM-GG. Separa più date con una virgola.</p>
          </div>
          <div className="field">
            <label htmlFor="quick-transfer-overrides">Importi per singola data (€)</label>
            <textarea id="quick-transfer-overrides" name="transferOverrides" rows="2" data-private-input="" aria-describedby="quick-transfer-overrides-help"></textarea>
            <p id="quick-transfer-overrides-help" className="field-help">Una riga per occorrenza, ad esempio 2026-07-15 = 150,00.</p>
          </div>
        </div>
      </div>
      <p id="quick-error" role="alert"></p>
      <button id="quick-delete" className="danger-button" type="button">Elimina</button>
    </form>
  </>;
});

const NodeChooser = memo(function NodeChooser() {
  return <>
    <form id="new-node-form">
      <h2 id="new-node-title" className="visually-hidden">Cosa vuoi aggiungere?</h2><button id="close-new-node" data-popover-close="" className="icon-button visually-hidden" type="button" aria-label="Chiudi selettore"><span className="fa-icon fa-xmark" aria-hidden="true" /></button>
      <div className="node-chooser-content">
        <div className="node-type-grid">
          <button type="submit" name="type" value="source"><span className="type-icon" aria-hidden="true">+</span><span><strong>Entrata</strong><small>Stipendio o altra fonte</small></span></button>
          <button type="submit" name="type" value="expense"><span className="type-icon" aria-hidden="true">−</span><span><strong>Uscita</strong><small>Uscita mensile</small></span></button>
          <button type="submit" name="type" value="bank"><span className="type-icon" aria-hidden="true">▤</span><span><strong>Conto</strong><small>Saldo e movimenti</small></span></button>
          <button type="submit" name="type" value="deposit"><span className="type-icon" aria-hidden="true">▣</span><span><strong>Deposito</strong><small>Saldo e rendimento</small></span></button>
          <button type="submit" name="type" value="investment"><span className="type-icon" aria-hidden="true">↗</span><span><strong>Investimento</strong><small>Capitale e rendimento</small></span></button>
          <button type="submit" name="type" value="savings"><span className="type-icon" aria-hidden="true">◇</span><span><strong>Risparmio</strong><small>Disponibilità accantonata</small></span></button>
        </div>
      </div>
    </form>
  </>;
});

const BackupPopover = memo(function BackupPopover() {
  return <>
    <div className="dialog-heading">
      <h2 id="backup-heading">Backup della board</h2>
      <button id="close-backup" className="icon-button" type="button" aria-label="Chiudi backup"><span className="fa-icon fa-xmark" aria-hidden="true" /></button>
    </div>
    <div className="editor">
      <p id="backup-privacy-warning" className="field-help" hidden>La privacy è attiva. Il backup JSON contiene comunque gli importi in chiaro.</p>
      <div className="editor-actions"><button id="export-backup" type="button">Scarica backup JSON</button></div>
      <div className="field">
        <label htmlFor="backup-file">Ripristina da un file di backup JSON</label>
        <input id="backup-file" type="file" accept=".json,application/json" aria-describedby="backup-help" />
        <p id="backup-help" className="field-help">Il ripristino sostituisce la board corrente.</p>
      </div>
      <div className="editor-actions"><button id="restore-backup" type="button" disabled>Ripristina board</button></div>
      <div id="backup-confirm" className="backup-confirm" role="group" aria-labelledby="backup-confirm-text" hidden>
        <p id="backup-confirm-text"></p>
        <p className="field-help">Prima di continuare, scarica un backup della board corrente.</p>
        <div className="editor-actions">
          <button id="export-backup-before" type="button">Scarica backup attuale</button>
        </div>
        <div className="editor-actions">
          <button id="confirm-restore" className="danger-solid-button" type="button">Sostituisci board</button>
          <button id="cancel-restore" type="button">Annulla</button>
        </div>
      </div>
      <p id="backup-status" className="field-help" role="status"></p>
    </div>
  </>;
});

const CurrencyPopover = memo(function CurrencyPopover() {
  return <>
    <form id="currency-form" className="editor">
      <div className="dialog-heading"><h2 id="currency-heading">Valuta di visualizzazione</h2><button id="close-currency" className="icon-button" type="button" aria-label="Chiudi"><span className="fa-icon fa-xmark" aria-hidden="true" /></button></div>
      <p className="field-help">La conversione è indicativa. Dati, calcoli, campi di modifica e backup restano in EUR.</p>
      <div className="field"><label htmlFor="display-currency">Valuta</label><select id="display-currency"><option value="EUR">EUR · Euro</option><option value="USD">USD · Dollaro USA</option><option value="GBP">GBP · Sterlina</option></select></div>
      <div id="currency-rate-field" className="field" hidden><label id="currency-rate-label" htmlFor="currency-rate">Tasso fisso</label><input id="currency-rate" data-private-input="" inputMode="decimal" /></div>
      <p id="currency-error" className="field-error" role="alert"></p>
      <div className="editor-actions"><button className="primary-button" type="submit">Applica</button></div>
    </form>
  </>;
});

const MapControls = memo(function MapControls() {
  return <>
    <div className="zoom-pair">
      <button id="zoom-in" className="icon-button" type="button" aria-label="Aumenta zoom"><span className="fa-icon fa-plus" aria-hidden="true" /></button>
      <button id="zoom-out" className="icon-button" type="button" aria-label="Riduci zoom"><span className="fa-icon fa-minus" aria-hidden="true" /></button>
    </div>
    <button id="fit-view" className="icon-button" type="button" aria-label="Adatta la vista a tutti i nodi" title="Adatta la vista a tutti i nodi">
      <span className="fa-icon fa-crosshairs" aria-hidden="true"></span>
    </button>
    <button id="toggle-fullscreen" className="icon-button" type="button" aria-label="Schermo intero" aria-pressed="false" title="Attiva schermo intero">
      <span className="fa-icon fa-expand fullscreen-enter" aria-hidden="true"></span><span className="fa-icon fa-compress fullscreen-exit" aria-hidden="true"></span>
    </button>
  </>;
});

const CanvasSimulationControls = memo(function CanvasSimulationControls() {
  return <>
    <details id="canvas-sim-options">
      <summary>Periodi e dettagli</summary>
      <div className="simulation-options">
        <button id="add-simulation-period" type="button">+ Simula periodo</button>
        <button id="simulation-details" type="button" aria-controls="simulation" aria-expanded="false">Dettagli</button>
        <div id="canvas-sim-extra"></div>
      </div>
    </details>
    <div className="simulation-range">
      <span className="fa-icon fa-calendar-days" aria-hidden="true"></span>
      <div className="simulation-month"><input id="canvas-sim-start" type="month" aria-label="Mese iniziale" /></div>
      <span className="simulation-arrow" aria-hidden="true">→</span>
      <div id="canvas-sim-targets"></div>
      <button id="close-canvas-simulation" className="icon-button" type="button" aria-label="Chiudi simulazione sulla board"><span className="fa-icon fa-xmark" aria-hidden="true"></span></button>
    </div>
    <p id="canvas-sim-status" className="field-help visually-hidden" role="status"></p>
  </>;
});

export function renderBoardChrome(targets, session) {
  return [
    createPortal(<BoardHeader session={session} />, targets['board-header'], 'board-header'),
    createPortal(<MapControls />, targets['board-map-controls'], 'board-map-controls'),
    createPortal(<CanvasSimulationControls />, targets['canvas-simulation'], 'canvas-simulation'),
    createPortal(<BoardToolbar session={session} />, targets['board-toolbar'], 'board-toolbar'),
    createPortal(<ScenarioActions />, targets['scenario-actions'], 'scenario-actions'),
    createPortal(<ScenarioEditor />, targets['scenario-editor'], 'scenario-editor'),
    createPortal(<QuickEditor />, targets['quick-editor'], 'quick-editor'),
    createPortal(<NodeChooser />, targets['new-node-dialog'], 'new-node-dialog'),
    createPortal(<BackupPopover />, targets['backup'], 'backup'),
    createPortal(<CurrencyPopover />, targets['currency-view'], 'currency-view'),
  ];
}
