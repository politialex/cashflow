import React, { useLayoutEffect, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export function createSimulationView() {
  let snapshot = { layout: { open: false, collapsed: false, percent: 40, canShrink: true, canGrow: true }, summary: null };
  const listeners = new Set();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    update(key, value) {
      const current = snapshot[key];
      if (current && Object.keys(value).every((field) => current[field] === value[field])) return;
      snapshot = { ...snapshot, [key]: value };
      flushSync(() => { for (const listener of listeners) listener(); });
    },
  };
}

export function SimulationPanel({ host, session, view }) {
  const { layout, summary } = useSyncExternalStore(view.subscribe, view.getSnapshot);
  const privacy = useSyncExternalStore(session.subscribe, session.getPrivacy);
  useLayoutEffect(() => {
    host.hidden = !layout.open;
    host.classList.toggle('is-collapsed', layout.collapsed);
  }, [host, layout.open, layout.collapsed]);
  return <>
    <div id="sim-panel-handle" className="sim-panel-handle" role="separator" aria-orientation="horizontal" aria-label="Ridimensiona il pannello Simulazione" aria-controls="simulation" aria-valuemin="25" aria-valuemax="70" aria-valuenow={layout.percent} aria-valuetext={layout.percent + '% dell’altezza'} tabIndex="0"></div>
    <div className="sim-panel-header">
      <button id="sim-panel-toggle" className="sim-panel-toggle" type="button" aria-expanded={!layout.collapsed} aria-controls="sim-panel-body">
        <span className="cf-icon cf-icon-angle-down" aria-hidden="true" />
        <span className="sim-panel-title"><span className="eyebrow">Proiezione</span><span id="simulation-heading">Simulazione</span></span>
      </button>
      <p id="sim-panel-summary" className="sim-panel-summary" aria-live="polite">{summary && <>{summary.months} mesi · Disponibilità finale <strong data-simulation-amount="">{privacy ? '••••' : summary.amount}</strong></>}</p>
      <form id="simulation-form" className="simulation-form"><div className="field"><label htmlFor="projection-start">Mese iniziale</label><input id="projection-start" name="startMonth" type="month" aria-label="Mese iniziale" required /></div><div className="field"><label htmlFor="projection-length">Orizzonte in mesi</label><input id="projection-length" name="months" type="number" min="1" max="120" defaultValue="12" required /></div><button className="primary-button" type="submit">Calcola</button></form>
      <div className="field sim-panel-period"><label htmlFor="projection-month">Periodo</label><select id="projection-month" disabled></select></div>
      <div id="sim-panel-size" hidden={layout.collapsed} role="group" aria-label="Altezza del pannello">
        <button id="sim-panel-smaller" aria-disabled={!layout.canShrink} className="icon-button" type="button" aria-label="Riduci altezza del pannello"><span className="cf-icon cf-icon-minus" aria-hidden="true" /></button>
        <button id="sim-panel-larger" aria-disabled={!layout.canGrow} className="icon-button" type="button" aria-label="Aumenta altezza del pannello"><span className="cf-icon cf-icon-plus" aria-hidden="true" /></button>
      </div>
      <p id="sim-panel-size-status" className="visually-hidden" role="status"></p>
      <button id="close-simulation" className="icon-button" type="button" aria-label="Chiudi simulazione"><span className="cf-icon cf-icon-xmark" aria-hidden="true" /></button>
    </div>
    <div id="sim-panel-body" className="sim-panel-body">
      <p id="simulation-status" className="field-help" role="status"></p>
      <div className="table-scroll" role="region" aria-label="Risultati" tabIndex="0"><table><thead><tr><th scope="col">Elemento</th><th scope="col">Inizio</th><th scope="col">Entrate</th><th scope="col">Uscite</th><th scope="col">Rendimento</th><th scope="col">Disponibilità</th></tr></thead><tbody id="projection-rows"></tbody></table></div>
      <details id="scenario-comparison" className="summary" hidden>
        <summary>Confronto con il riferimento</summary>
        <div className="table-scroll" role="region" aria-label="Confronto dei saldi" tabIndex="0">
          <table>
            <caption id="scenario-comparison-caption"></caption>
            <thead><tr><th scope="col">Conto</th><th scope="col">Riferimento</th><th scope="col">Variante</th><th scope="col">Differenza</th></tr></thead>
            <tbody id="scenario-comparison-rows"></tbody>
          </table>
        </div>
      </details>
      <details id="projection-event-details" className="summary"><summary>Movimenti del periodo</summary>
        <div className="table-scroll" role="region" aria-label="Movimenti in ordine di applicazione" tabIndex="0">
          <table><thead><tr><th scope="col">Data</th><th scope="col">Origine</th><th scope="col">Destinazione</th><th scope="col">Cadenza</th><th scope="col">Importo</th></tr></thead><tbody id="projection-movement-rows"></tbody></table>
        </div>
      </details>
    </div>
  </>;
}
