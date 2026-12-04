# Baseline di parità della board

Riferimento funzionale: `307f8ae68828d40c96f4424987b3a28a4fac623e` su `main`, dopo il merge della PR #43. Questa pagina inventaria la board operativa prima delle fasi successive di BIT-198 e indica quali comportamenti copre la CI.

| Area | Comportamenti da conservare | Evidenza automatica già disponibile |
| --- | --- | --- |
| Nodi ed Elementi | Aggiunta dei tipi di nodo, modifica ed eliminazione, conti e saldi, entrate e uscite, spesa condivisa, fornitore, gruppi per conto, selezione singola e multipla, spostamento con puntatore o tastiera, coordinate e aggancio alla griglia, annulla e ripeti. | Modello finanziario, modifica dei flussi, movimento con mouse e tastiera, modifica delle coordinate, salvataggio e ripristino del focus. |
| Collegamenti | Porte, modalità Collega, creazione tramite trascinamento o selezione, anteprima, direzione, percorso e importi, dettaglio, modifica e cancellazione, cadenza, eccezioni e override datati. | Aggiornamento della geometria durante il trascinamento, attivazione da tastiera, editor, importi e override nel calendario. |
| Toolbar ed editor | Azioni per aggiungere, collegare, cambiare valuta, attivare privacy, aprire la tabella e gestire backup. Editor e popover ancorati al controllo o alla selezione, con errori, Esc e ritorno del focus. | Editor e backup da tastiera, vincoli dei campi, chiusura e focus. |
| Simulazione | Mese iniziale, una o più date di arrivo, proiezione sulla board, pannello ridimensionabile, orizzonte fino a 120 mesi, saldi mensili e annuali, tabella e movimenti, confronto con una variante, snapshot e riconciliazione alla stessa data. | Proiezioni e frequenze unitarie, navigazione mese/anno, scarto osservato, confronto scenario, movimenti, altezza del pannello e focus. |
| Backup e persistenza | Salvataggio per scenario nel browser, ricarica, import ed export JSON, lettura dei dati precedenti, conferma e annullamento del ripristino, rifiuto dei dati non validi. | Suite storage, backup sintetico, file invalido, annullamento, ripristino e reload in Chromium. |
| Scenari | Cambio scenario, rinomina, creazione, duplicazione, eliminazione, variante con riferimento e isolamento dei dati. | Cambio da tastiera, duplicazione con riferimento, persistenza dopo reload e confronto. |
| Valuta e privacy | Euro come unità del motore, cambio di visualizzazione per scenario, formati locali e oscuramento di importi su card, tabella, etichette, input e nomi accessibili. | Calcoli in centesimi e verifica Chromium del mascheramento sulle frecce e nei nomi accessibili. |
| Temi e motion | Tema chiaro, scuro e contrasto alto, token comuni, indicatore di focus visibile, animazioni 120/180/240 ms secondo la specifica, accento sulle azioni, piano senza ombre, rispetto di Riduci movimento. | Validazione schema e contrasti dei token; Chromium verifica l'ingresso di card e frecce con entrambe le preferenze di movimento. |
| Camera e viewport | Pan, zoom, Adatta e Centra, schermo intero, salvataggio dell'inquadratura, griglia allineata al puntatore nel tema scuro, avviso sotto 1024 CSS px. | Chromium verifica zoom, pan, posizione della griglia e trascinamento. |

## Baseline verificata

- Il commit della [PR #43](https://github.com/politialex/cashflow/pull/43) è stato verificato con installazione pulita, lint, **44 test unitari**, build e [collaudo Chromium](https://github.com/politialex/cashflow/actions/runs/47186179171).
- La [validazione dei token](https://github.com/politialex/cashflow/actions/runs/47186179078) ha verificato schema e contrasti previsti dallo script.
- Per ripetere la baseline: `npm ci`, `npm run lint`, `npm test`, `npm run build`, `npm run check:tokens`, `npx playwright-core install --with-deps chromium`, `node scripts/check-board-browser.js`.

I controlli automatici esistenti sono un sottoinsieme dell'inventario. Nei passaggi che toccano queste aree, verificare anche la resa a 1024 × 700 e a 1440 × 900, la soglia desktop e la conservazione dei dati al resize, tutti e tre i temi, l'intero percorso da tastiera, Safari e VoiceOver. Usare dati sintetici per prove e screenshot.
