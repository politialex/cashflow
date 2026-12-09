# Cashflow Studio — guida per gli agenti

Leggi questo file prima di modificare il repository. La spec del restyle scuro V3 è in `docs/bit-237-restyle-v3.md`. I prompt già pronti sono in `docs/codex-prompts-bit-237.md`.

## Come è fatto il repo

L’interfaccia è React 19 (`src/main.jsx` monta `src/ui/app.jsx`). I moduli di dominio restano JavaScript puro e vengono inclusi nel bundle: `public/board-model.js`, `public/board-storage.js`, `public/board-session.js`, `public/flow-calendar.js`, `public/sim-panel.js`, `public/anchored-popover.js`, `public/design-tokens.js`.

`npm run build` (`scripts/build.js`) produce `public/cashflow.js` con esbuild (minify, `legalComments: eof`, JSX automatico) e copia gli asset statici in `dist/`. **GitHub Pages pubblica la radice del repository da `main`, senza un build sul server.** `index.html` carica `./public/cashflow.js` e `./public/styles.css`. Ogni modifica a `src/` va ricompilata e il nuovo `public/cashflow.js` va committato. Il CSS si committato in `public/styles.css`; non passa dal bundle JS.

I token di colore e di misura sono `design-tokens.json`, schema versione 1. `public/design-tokens.js` rifiuta chiavi in più o in meno. `applyDesignTokens` scrive `--design-*` su `:root[data-theme]`. Il CSS legge `var(--design-canvas, fallback)`. Le durate di motion **non** stanno in `design-tokens.json` (fallirebbe la validazione); stanno in `src/motion-tokens.js` fino allo schema v2 (BIT-236).

Il tema prodotto della board è `data-theme="dark"`. Light e contrast devono continuare a funzionare come oggi. Non esiste un selettore di tema: `#toggle-theme` e `#theme-picker` restano assenti (il test del browser lo verifica).

Lo stato di sessione è uno store esterno (`src/cashflow-store.js`). `setCamera`, `updatePan` e `setZoom` dipingono il canvas con `paintCamera()` e **non** notificano React. `publishCamera()` notifica solo per fit, reveal, center e register. Non reintrodurre un re-render dell’albero a ogni pan.

La griglia è `#board-grid`. `paintCamera` la sposta con `translate3d` e `will-change: transform`. Non aggiornare `background-position` né `--grid-x` / `--grid-y` a ogni frame: quel percorso rasterizzava la griglia e superava il gate.

Geometria nodi usata da hit-test e drag (`src/board-geometry.js`): conti 160×84, gli altri 160×58. Il mondo è 6400×4400. Il CSS deve restare allineato a queste misure.

Il pannello Simulazione è aperto con `transform: translateY(0px)`. La compressione usa `translateY(calc(100% - var(--sim-bar)))`. La chiusura è l’`exit` di AnimatePresence: `translateY(100%)` in 180 ms sulla curva exit; con reduced motion la durata è 0. Non interpolare l’apertura da un `calc(...)`: il valore aperto diventava `translateY(calc(0% - var(--sim-bar)))` e il pannello restava 64 px troppo in alto. L’`exit` ha un `onUpdate` vuoto così Motion la guida sul clock di JavaScript. Senza quello, WAAPI segue il document timeline, che il test del browser congela (`setFixedTime`) e l’uscita non finisce mai.

## Comandi

Node 24 o successivo (CI usa Node 24; la VM locale può avere Node 22).

```sh
npm ci
npm run lint
npm test
npm run check:tokens
npm run build
npm start
```

`npm start` serve la radice su `http://127.0.0.1:3000` (`HOST` e `PORT` sono opzionali). `npm start -- dist` serve la build.

Il check del browser è `node scripts/check-board-browser.js` (Playwright, Chromium). In CI il workflow installa Chromium. In questa VM il download di Playwright può fallire: lanciare lo stesso script con `executablePath` `/opt/google/chrome/chrome` su una copia temporanea, senza committare quella copia.

## CI

Su ogni pull request:

- **Check Cashflow Studio** (`.github/workflows/check-cashflow.yml`, job `verify`): `npm ci`, `npm run lint`, `npm test`, `npm run build`, poi `node scripts/check-board-browser.js`.
- **Validate design tokens** (`.github/workflows/design-tokens.yml`, job `design-tokens`): `npm run check:tokens`.

Entrambi devono restare verdi. Il test del browser congela l’orologio con `page.clock.setFixedTime('2026-06-15T12:00:00Z')`. Non chiamare `page.clock.resume()`: rompe un’asserzione su `aria-invalid` e lascia le animazioni WAAPI nella fase “before” (per esempio un enter Motion da `translateY(100%)` resta fuori schermo). Le classi e i transform CSS si applicano subito anche con l’orologio fermo. `setTimeout` non scade finché l’orologio è fermo: un loader che compare dopo 300 ms non appare in quel test, e un controllo che si attiva solo dopo un hold lungo non riceve il click del test.

## Motion M1–M6

I token sono solo in `src/motion-tokens.js`. `test/motion-tokens.test.js` li blocca.

- **M1 — durate e curve.** Solo 120, 180 e 240 ms. Standard `cubic-bezier(0.2, 0, 0, 1)`, enter `(0, 0, 0.2, 1)`, exit `(0.4, 0, 1, 1)`. Le uscite sono più corte delle entrate (120 ms). Nessun altro easing.
- **M2 — cosa non si anima.** Pan, zoom manuale, drag in corso, digitazione, importi mentre si scrive, totali al primo paint o al cambio scenario. Il disegno `pathLength` di un collegamento dura 240 ms solo quando l’utente crea quel collegamento. Caricamento iniziale, cambio board e pan disegnano i collegamenti già fermi.
- **M3 — reduced motion.** Solo opacità e colore. Niente scale, niente translate, niente path draw. Il roll dei numeri è istantaneo.
- **M4 — molle.** Solo lo settle di fine drag (snap sulla griglia), criticamente smorzata: `damping = 2 * sqrt(stiffness * mass)`, overshoot circa 0. Mai durante il drag. Il preview del drag segue il puntatore senza easing (`moveNodes(..., snapToGrid=false)`); lo snap è committato su `left`/`top` e la molla anima solo l’offset.
- **M5 — hover, press, focus, ombre.** Hover solo con `(hover:hover)` e `(pointer:fine)`, e mai durante pan o drag. Press `scale(0.97)` solo su bottoni icona e CTA. Righe di lista e voci di menu (Elimina, Duplica, Rinomina): solo sfondo, niente scale. L’anello di focus è visibile subito (WCAG 2.4.7): non si anima `outline-color` da trasparente. `cf-focus-ring` dura 120 ms e finisce su `var(--focus-offset)` (viewport −4 px, Aggiungi / Collega / valuta −2 px, collegamento 4 px, nodo selezionato 0). Nessuna ombra sul piano della board (nodi, header, pannelli, toolbar, zoom). L’unica ombra ammessa sugli overlay è `--cf-shadow-overlay`. Niente `backdrop-filter`.
- **M6 — 60 fps.** Con 51 nodi e tutti i collegamenti visibili, il p95 di un pan è ≤ 16,7 ms. Dettaglio sotto.

Eccezione RollingNumber: quando un totale o un saldo **già calcolato** cambia dopo un commit (non mentre si digita, non al primo paint, non al cambio scenario o board), le cifre ruotano in `translateY`, 240 ms, curva enter, stagger da destra ≤ 20 ms. Mai dentro un input. Reduced motion: istantaneo. Il componente è `src/ui/rolling-number.jsx`.

Creazione nodo: fade + scale da 0,96 a 1, 180 ms, curva enter, senza salita di 6 px. Eliminazione: fade + scale a 0,96, 120 ms, curva exit. Popover ancorati: scala da 0,98, 180 ms in entrata e 120 ms in uscita. Il pannello Simulazione entra in 240 ms e si chiude in 180 ms; il resize segue il puntatore senza easing.

## Gate da 16,7 ms

Il cronometro “JS work” intorno a `setCamera` **non** è il gate: non misura React, layout, raster o paint. Il gate è in `scripts/check-board-browser.js` e legge una traccia Chrome DevTools.

1. Seminare 50 nodi **prima** di avviare la traccia (`seedPerformanceBoard(50)`). Non includere il seed nella finestra tracciata. Fai anche un pan di riscaldamento, sempre fuori dalla traccia: i primi frame dopo i 50 nodi sono un raster a freddo e non sono il pan a regime.
2. `Tracing.start` con le categorie `devtools.timeline`, `disabled-by-default-devtools.timeline`, `disabled-by-default-devtools.timeline.frame`.
3. Per circa 480 ms chiamare `setCamera` dentro `requestAnimationFrame` (pan di qualche pixel a frame). Poi `Tracing.end`.
4. Per ogni coppia di eventi `BeginFrame` (`ph === 'I'`), sommare le slice `ph === 'X'` (durata in microsecondi) che cadono nell’intervallo:
   - scripting: `FunctionCall`, `EvaluateScript`, `EventDispatch`, `TimerFire`, `FireAnimationFrame`, `RunMicrotasks`, `V8.Execute`;
   - rendering: `Layout`, `UpdateLayoutTree`, `RecalculateStyles`, `HitTest`, `ScheduleStyleRecalculation`;
   - painting: `Paint`, `PaintImage`, `RasterTask`, `CompositeLayers`, `UpdateLayer`, `UpdateLayerTree`, `PrePaint`.
5. Passa se ci sono almeno 10 frame, il p95 dell’intervallo fra `BeginFrame` è ≤ 16,7 ms **e** il p95 di scripting+rendering+painting è ≤ 16,7 ms. Anche `work.p95` di pan, create e roll deve restare ≤ 16,7: quello è il tempo dentro `setCamera`, non il frame.

Un intervallo `BeginFrame` di 16,67 ms con un costo CPU di una frazione di millisecondo è un frame buono. Un p95 di 18–21 ms sul costo (soprattutto `RasterTask` e `UpdateLayoutTree`) è un fallimento vero. Non alzare la soglia. Se il glow dei collegamenti fa fallire il gate, togliere il blur e tenere il gradiente.

Sul branch del motion fix, prima della griglia a layer, il pan nel test costava p95 20,55 ms (max 21,63) con `RasterTask` ~367 ms. Dopo `#board-grid` in `translate3d`: `BeginFrame` p95 16,67 ms e costo p95 0,83 ms nel test completo, 0,53 ms su una pagina pulita.

## Niente modali

Scenario, backup e valuta sono popover ancorati (`popover=manual`). La simulazione è un pannello agganciato in basso, non un dialog. Sotto i 1024 px una sezione a schermo intero dice di allargare la finestra (`#desktop-required`), non un modale. Eliminare non chiede conferma in un modale. Non aggiungere `dialog.showModal`, overlay a pieno schermo o un secondo focus-trap di tipo modale.

## Pull request

- Non fare merge su `main`. Non force-push di `main`. Non chiudere la PR #55.
- Lavorare su un branch. Questo handoff è `codex/bit-237-restyle-v3`, basato su `cursor/motion-review-fixes-dd59` (PR #62, non ancora su `main`).
- Tenere la CI verde.
- Se cambi `src/`, esegui `npm run build` e committa `public/cashflow.js`.
- Non committare `dist/`, trace, registrazioni o copie temporanee dello script Playwright.

## React Bits

Adattare i componenti da <https://github.com/DavidHDev/react-bits> (David Haz, MIT + Commons Clause). Mettere ogni sorgente copiato o adattato in `src/vendor/react-bits/`, con copyright e URL nel commento in testa. Il README di quella cartella riassume la licenza: il codice può vivere **in questa app**; non si rivende e non si redistribuisce il componente da solo.

Il sorgente upstream è WebGL e ridisegna spesso a ogni frame. Qui la griglia deve muoversi col `translate3d` della camera, senza ridisegno per frame. Le reazioni al puntatore si fermano durante pan, zoom e drag. Niente shockwave al click. Con reduced motion la griglia è statica. MagicRings e SpecularButton possono usare WebGL solo nei momenti descritti dalla spec, con un fallback senza WebGL, e non devono tenere un `requestAnimationFrame` acceso durante il pan misurato da M6.
