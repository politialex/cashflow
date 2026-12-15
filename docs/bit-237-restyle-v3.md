# BIT-237 — Restyle scuro V3 «Flusso luminoso»

> 15 December, user correction: the Dock proposal below is historical. Keep all tools on the left, all map controls including fit/center below right, and only Simula below center. Keep semantic green/red flow amounts and use consistent Lucide outline icons. See DESIGN.md.

Direzione approvata dal design lead. **Solo il tema scuro** cambia. Light e contrast restano come sono oggi e i loro test di contrasto devono continuare a passare.

Leggi prima `AGENTS.md`. I prompt per ogni passo sono in `docs/codex-prompts-bit-237.md`. Un passo = un task. Non anticipare i passi successivi. Non fare merge.

Le variabili `--v3-*` sono già dichiarate in `public/styles.css` dentro `:root[data-theme="dark"]` e **non** sono ancora collegate a `--canvas` o a `design-tokens.json`. Light e contrast non le definiscono.

## Palette (dark V3)

| Ruolo | Hex | Note |
| --- | --- | --- |
| Canvas | `#040508` | `--v3-canvas` |
| Superfici UI | `#0b0d12` | `--v3-surface` |
| Superficie nodo | `#0e1117` | `--v3-node` |
| Bordo nodo | `#666c7a` | `--v3-node-border`. 3,87:1 sul canvas `#040508`, 3,59:1 sul nodo `#0e1117`. Non scendere sotto 3,87:1 rispetto al canvas e non sotto il minimo 3:1 del checker su canvas, surface e surface-elevated |
| Bordo UI | `#2b313d` | `--v3-border`. È un bordo di separazione, non l’unico segnale di un controllo |
| Testo | `#f5f7fb` | `--v3-text` |
| Testo secondario | `#a5acbb` | `--v3-text-secondary` |
| Punti DotGrid | `#1f232c` | `--v3-dot` |
| Collegamento di fallback | `#8a92a3` | `--v3-link` |
| Positivo / entrata | `#46e16b` | `--v3-positive`. Già il token funzionale del repo |
| Negativo / spesa | `#ff4134` | `--v3-negative`. Già il token funzionale del repo |

Non introdurre altre tinte funzionali. Arancio dell’azione (`interactive`, Simula) resta quello già nel tema scuro.

### Mappa sullo schema v1

`design-tokens.json` accetta solo le chiavi già presenti (`public/design-tokens.js`). Nel solo oggetto `themes.dark`:

- `canvas` ← `#040508`
- `surface` ← `#0b0d12`
- `surface-elevated` ← `#0e1117`
- `text` ← `#f5f7fb`
- `text-secondary` ← `#a5acbb`
- `border` ← `#2b313d`
- `border-strong` ← `#666c7a`
- `connection` ← `#8a92a3`
- `canvas-dot` ← `#1f232c`
- `positive` e `income` restano `#46e16b`
- `negative` e `expense` restano `#ff4134`

Non toccare `themes.light`, `themes.contrast` né `sizes`. Non aggiungere chiavi: lo schema v1 fallisce. `scripts/check-design-tokens.js` esige anche il testo secondario a 4,5:1 sulla superficie del nodo, il bordo marcato a 3:1 su canvas, surface e surface-elevated, e i verdi/rossi a 4,5:1 se restano colore di importo. Con questi hex i rapporti passano (verde 11,02:1 e rosso 5,45:1 su `#0e1117`).

## Ambito

1. **Sfondo.** DotGrid adattato da React Bits. Si muove con la camera via `transform`, come `#board-grid` oggi, senza ridisegno per frame. Le reazioni al cursore si fermano durante pan, zoom e drag. Niente shockwave al click. Con reduced motion è statico.
2. **Collegamenti.** Tratto sottile con gradiente dal colore del nodo sorgente a quello di destinazione. Il glow sta solo lungo la linea, mai sul piano né sui nodi. Il glow è un blur e conta per M6 (60 fps, 50 nodi, tutti i collegamenti visibili). Se fallisce il gate, si toglie il blur e si tiene il gradiente. Un impulso di luce percorre il collegamento solo quando un valore cambia, per 240 ms. Mai in loop, mai durante pan o zoom, assente con reduced motion.
3. **Nodi, effetto tipo ChromaGrid.** Contorno più forte. La luce che segue il puntatore solo in hover. Una sola variabile CSS di puntatore condivisa da tutti i nodi, non un listener per nodo. I conti hanno una tinta interna leggera del loro colore. Entrate e spese: sfondo neutro, una barra colorata, importo neutro col segno; niente riempimenti rosso o verde. Nessuna ombra sul piano.
4. **Cifra di disponibilità del nodo.** CountUp in modalità «roll» (slot machine), oppure il `RollingNumber` già presente, quello dei due che pesa meno. Formato italiano `1.234,56 €`. Si anima solo su un cambiamento confermato. Mai mentre si digita, al load o al cambio scenario. Con reduced motion l’aggiornamento è istantaneo.
5. **Avvio.** Togliere il loader Tron della PR #61 e aggiornare i test. Mostrare MagicRings (React Bits, WebGL) solo se il caricamento dura più di circa 300 ms, e smontarlo appena la board è pronta. Poi i nodi entrano uno dopo l’altro in ordine di flusso (stagger breve, curva enter, 180 ms ciascuno), solo al primo caricamento, non su pan o zoom. Con reduced motion compaiono tutti insieme, solo con l’opacità.
6. **Nav in alto.** PillNav adattata alle tab degli scenari, che restano dinamiche. Restano rinomina e menu.
7. **Sidenav.** Solo i conti. Ogni conto si espande e mostra le proprie entrate e spese, così la lista resta l’alternativa accessibile alla board. Gli elementi non collegati a un conto stanno in fondo sotto «Non assegnati». Resta «Vista tabella».
8. **Dock** flottante in basso al centro: un solo «+» (apre un menu: Entrata, Spesa, Conto, Trasferimento), Collega, Adatta vista, Annulla, Simula.
   - Via il FAB e le icone di aggiunta separate.
   - Quando si apre Simula, il Dock si aggancia al bordo superiore del pannello e sale con lui.
   - Superficie piena, solo `--cf-shadow-overlay`, niente `backdrop-filter`.
   - `aria-pressed` e `disabled` su ogni voce che ha quello stato.
   - Simula resta arancio.
9. **SpecularButton** (React Bits, WebGL) solo su «+» e Simula, con un bottone normale se WebGL non c’è.
10. **Micro-interazioni** da React Bits `/c/micro`: StatusMark, SquishSwitch, WarmTooltip, HoldButton (elimina senza modale, progresso orizzontale dietro l’etichetta), RubberSegment, ScrubField. Usarle dove è naturale, soprattutto nel popover del nodo. Nessun modale.
11. **Testo minimo 12 px.** Oggi `.node-caption` è 10 px e `.node-rate` è 11 px.

## Vincoli (tutti i passi)

- Token di motion solo 120 / 180 / 240 ms. Curve standard `(0.2, 0, 0, 1)`, enter `(0, 0, 0.2, 1)`, exit `(0.4, 0, 1, 1)`.
- Non animare pan, zoom, drag o digitazione.
- Reduced motion = solo opacità (e colore, come da M3).
- L’anello di focus resta accessibile e finisce sull’offset dell’elemento (`--focus-offset`).
- Contrasto WCAG AA. Il checker in `scripts/check-design-tokens.js` è il minimo automatico.
- Gate M6: p95 ≤ 16,7 ms su un pan con 51 nodi e tutti i collegamenti, misurato con la traccia Chrome già in `scripts/check-board-browser.js`.
- Ricompilare e committare `public/cashflow.js` se cambia `src/`. Se un componente React Bits importa CSS, il build deve includerlo (oggi esbuild bundle-a solo il JS; il CSS dell’app è `public/styles.css`).
- CI verde. Non fare merge.
- Il test del browser tiene gli id `#add-node`, `#add-transfer`, `#fit-view`, `#board-undo`, `#board-redo`, `#open-table`, `#zoom-in`, `#open-simulation`, `#open-backup`, `#toggle-privacy`, `#open-currency`, `#quick-delete`, `#scenario-options`, `#scenario-copy`, `#scenario-delete`. Spostarli è ammesso; toglierli no. Le tab restano `role="tab"`.
- Orologio fermo nel test: vedi `AGENTS.md`. Non guidare l’entrata del pannello o dei nodi con una WAAPI che, in fase before, li lascia invisibili. L’opacità di base dei nodi è 1; lo stagger è un miglioramento che non li nasconde se l’animazione non parte.
- Hover della griglia: il test esige che `#board-grid` abbia un `radial-gradient`, che `::before` sia opacity 0 a riposo e 1 sotto il puntatore fine, con una `mask-image` radiale, e che un pointer `touch` non aggiunga `.has-grid-pointer`.

## Passi

Ogni passo elenca i file reali, il sorgente React Bits e come verificarlo. Upstream: <https://github.com/DavidHDev/react-bits>. Mettere il codice adattato in `src/vendor/react-bits/` con l’attribuzione descritta in `AGENTS.md`.

### 1. Palette e token

File: `design-tokens.json` (solo `themes.dark`), `public/styles.css` (fallback del blocco `:root` e le override `:root[data-theme="dark"]` che dipingono nodi e chrome; collegare `--v3-*` alle variabili vive `--canvas`, `--panel`, `--card`, `--border`, `--border-strong`, `--text`, `--muted`, `--board-dot`, `--edge`), `src/main.jsx` (il `theme-color` segue `--chrome`). Non serve un file React Bits.

Verifica: `npm run check:tokens`. Nel browser, con `data-theme="dark"`, canvas `#040508`, pannello `#0b0d12`, nodo `#0e1117`. Poi forzare `data-theme="light"` e `data-theme="contrast"` e controllare che i loro token in `design-tokens.json` non siano cambiati e che il contrasto light/contrast passi ancora. `npm test`.

Accettazione: il tema scuro usa la tabella sopra; light e contrast sono byte-identici in `design-tokens.json`; `check:tokens` passa; nessuna chiave nuova.

### 2. DotGrid

File: `public/styles.css` (`#board-grid` e il suo `::before`), `src/cashflow-store.js` (`paintCamera`), `src/ui/viewport.jsx` (il listener unico del puntatore e le classi `is-panning` / `is-dragging` / zoom), `scripts/check-board-browser.js` se il selettore del glow cambia, `src/vendor/react-bits/` per l’adattamento.

Sorgente: <https://github.com/DavidHDev/react-bits/blob/main/src/content/Backgrounds/DotGrid/DotGrid.jsx> e `DotGrid.css` nella stessa cartella.

Verifica: pan di una board con nodi, in traccia i punti non producono `RasterTask` per frame (si muove il layer). Durante pan, zoom e drag il glow del cursore è fermo. Click sulla board: nessuno shockwave. `prefers-reduced-motion: reduce`: punti statici, senza maschera che segue il cursore. Il test del browser sulla griglia resta verde.

Accettazione: i punti sono `#1f232c` sul canvas scuro; il movimento è `translate3d`; un solo listener; niente shockwave; reduced motion statico; M6 invariato.

### 3. Nodi, ChromaGrid, entrate e spese, 12 px

File: `public/styles.css` (`.board-node`, `.node-caption`, `.node-rate`, le override `:root[data-theme="dark"] .board-node`), `src/ui/scene.jsx` (`BoardNode`), `src/ui/viewport.jsx` (la variabile di puntatore già scritta sul viewport). Non cambiare `nodeSize` in `src/board-geometry.js`.

Sorgente: <https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/ChromaGrid/ChromaGrid.jsx> e `ChromaGrid.css`. Si adatta la luce, non la griglia di card né il backdrop blur.

Verifica: hover su un nodo con puntatore fine mostra la luce; un secondo nodo non ha un suo listener (ispezione: un solo `pointermove` sul viewport). Conto: tinta interna leggera del colore del tipo, sfondo `#0e1117`. Entrata e spesa: sfondo neutro, barra colorata, importo nel colore del testo col segno `+` o `−`. Nessun `box-shadow` sul nodo in hover. Caption e tasso a almeno 12 px. Light e contrast non perdono il bordo 2 px del contrasto. Focus visibile subito.

Accettazione: i tre tipi di nodo si distinguono come sopra solo nel tema scuro; 12 px minimo; niente ombra sul piano; hover spento durante pan e drag e con reduced motion.

### 4. Collegamenti: gradiente, glow, impulsi

File: `src/board-view.js` (`describeEdges`: tipi o colori di estremità, estremi per il gradiente), `src/ui/scene.jsx` (`EdgeShape`, `BoardEdges`), `public/styles.css` (`.board-edge`, `.edge-glow`), `scripts/check-board-browser.js` (il gate c’è già: non alzare 16,7).

Sorgente: nessuno dedicato. Il colore di fallback è `--v3-link` / `connection`.

Verifica: un collegamento da un conto a una spesa cambia tinta lungo il tratto. Il glow non macchia il canvas. Cambiare un importo confermato fa correre un impulso una volta, 240 ms, curva enter; un secondo pan non lo rilancia. Reduced motion: niente impulso. Poi `node scripts/check-board-browser.js` e leggere la riga `trace`. Se `cost.p95` > 16,7, togliere `filter` / blur e ripetere finché BeginFrame e costo sono ≤ 16,7. Non includere il seed dei 50 nodi nella finestra della traccia.

Accettazione: gradiente corretto; glow solo sulla linea oppure, se il gate fallisce, gradiente senza blur; impulso 240 ms non in loop; M6 verde col numero riportato nel commit.

### 5. Disponibilità (CountUp o RollingNumber)

File: `src/ui/rolling-number.jsx`, `src/ui/scene.jsx` (il saldo del nodo), `src/board-view.js` (`describeCards`, campo `balance`), `src/cashflow-store.js` (`money`, già `Intl` it-IT). Aggiungere CountUp in `src/vendor/react-bits/` solo se è più leggero del roll già in bundle; altrimenti non aggiungerlo.

Sorgente: <https://github.com/DavidHDev/react-bits/blob/main/src/content/TextAnimations/CountUp/CountUp.jsx>.

Verifica: un saldo conto in italiano con migliaia, per esempio `1.234,56 €`. Digitando nel popover le cifre non ruotano. Dopo «Salva saldo e movimenti» o un altro commit, il saldo in board ruota una volta. Cambio scenario e primo paint: nessun roll. Reduced motion: il testo nuovo compare intero. Il test che scrive `1234,56` in `#quick-observed-balance` resta verde.

Accettazione: formato italiano; roll solo dopo un commit; `RollingNumber` resta la scelta se CountUp aggiunge peso senza un roll più economico; mai dentro un `input`.

### 6. Loader, MagicRings, pop-in

File: `index.html` (via il blocco `#starting-grid` e l’SVG Tron), `src/main.jsx` (`waitForTrails`), `public/styles.css` (regole `#starting-grid`), `src/ui/viewport.jsx` o `src/ui/scene.jsx` (stagger al primo paint), `scripts/check-board-browser.js` (le attese su `#starting-grid`).

Sorgente: <https://github.com/DavidHDev/react-bits/blob/main/src/content/Backgrounds/MagicRings/MagicRings.jsx> e `MagicRings.css`.

Verifica: un caricamento veloce non mostra anelli e non aspetta i 3 secondi dell’SVG. Un caricamento tenuto sopra i 300 ms mostra gli anelli e li smonta quando `#root` non è più `inert`. I nodi del primo scenario con nodi entrano in ordine di `flowOrder` (`public/board-model.js`), 180 ms, curva enter, stagger breve, una sola volta. Pan e zoom non rilanciano l’entrata. Reduced motion: opacità, tutti insieme. Con l’orologio del test fermo i nodi sono comunque visibili (il test arriva a `.board-node`). Aggiornare le attese del Tron: la board pronta non dipende da `endEvent` dell’SVG.

Accettazione: niente Tron; MagicRings solo dopo ~300 ms e poi smontato; pop-in solo al primo load; test del browser verde.

### 7. Dock, menu «+», SpecularButton

File: `src/ui/chrome.jsx` (`BoardToolbar`, `MapControls`), `src/ui/app.jsx` (il dock sta nella superficie della board), `src/ui/simulation.jsx` (`--sim-offset`, handle di resize), `public/styles.css` (`.board-dock`, `#open-table`), `src/cashflow-store.js` (`openNewNode`, `createNode`, `toggleConnect`) se il menu deve creare il nodo senza un dialog in più.

Sorgente: <https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/Dock/Dock.jsx> e `Dock.css`; <https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/SpecularButton/SpecularButton.jsx> e `SpecularButton.css`.

Verifica: in basso al centro ci sono solo +, Collega, Adatta vista, Annulla, Simula. «+» apre un menu (popover, non modale) con Entrata, Spesa, Conto, Trasferimento. Gli id citati nei vincoli esistono ancora, compresi `#board-redo`, `#zoom-in`, `#open-backup`. Simula è arancio e ha `aria-pressed` quando il pannello è aperto. Annulla è `disabled` senza storia. Collega ha `aria-pressed` in modalità collega. Aprendo Simula il dock sale col bordo alto del pannello (stesse 240 ms enter / 180 ms exit; durante il drag del resize nessuna easing). Superficie opaca, `box-shadow: var(--cf-shadow-overlay)`, niente blur. SpecularButton solo su + e Simula; senza WebGL il bottone resta un `<button>` normale. Il canvas WebGL non anima durante il pan del gate.

Accettazione: il test clicca `#open-table`, `#fit-view`, `#board-undo`, `#board-redo`, `#zoom-in` e passa; il dock non copre il pannello; niente FAB duplicato.

### 8. PillNav

File: `src/ui/chrome.jsx` (la tablist `#scenario-tabs`), `src/scenario-tabs.js`, `public/styles.css` (le regole `#scenario-tabs`).

Sorgente: <https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/PillNav/PillNav.jsx> e `PillNav.css`. Niente backdrop blur.

Verifica: le tab restano `role="tab"` con i nomi degli scenari. Fine, Home e frecce cambiano scenario come oggi (`End` seleziona Demo nel test). Doppio click e `#scenario-rename` rinominano. `#scenario-options` apre Elimina, Duplica, Rinomina. `#scenario-copy` crea «Variante demo». Superficie della pill solida, sul tema scuro `#0b0d12` / bordo `#2b313d`.

Accettazione: il flusso scenari del test del browser passa; la pill non è un secondo sistema di navigazione.

### 9. Sidenav

File: `src/board-view.js` (`describeNodeList`), `src/ui/chrome.jsx` (`NodePanel`), `public/styles.css` (`.nodes-panel`, `.node-list`).

Sorgente: nessuno.

Verifica: i gruppi in cima sono conti, aperti sul primo. Dentro un conto si vedono le sue entrate e le sue spese. Un nodo senza conto compare sotto il titolo «Non assegnati» (oggi il titolo è «Senza conto»). «Vista tabella» è nel pannello e chiama la stessa azione di Simula senza duplicare l’id `#open-table` (quello resta sul dock). La lista seleziona e centra il nodo. È raggiungibile da tastiera.

Accettazione: nessun gruppo per tipo al posto dei conti; «Non assegnati» in fondo; «Vista tabella» presente; light/contrast leggibili.

### 10. Micro-interazioni

File: `src/ui/editors.jsx` (popover del nodo: elimina, interruttore spesa condivisa, campi numerici, segmenti di cadenza o movimento), `src/ui/chrome.jsx` se StatusMark o WarmTooltip stanno sul dock o sull’header, `public/styles.css`, `src/vendor/react-bits/`.

Sorgenti, cartella `src/content/Micro/` e `src/hooks/useScrubGesture.js`:

- <https://github.com/DavidHDev/react-bits/blob/main/src/content/Micro/StatusMark/StatusMark.jsx>
- <https://github.com/DavidHDev/react-bits/blob/main/src/content/Micro/SquishSwitch/SquishSwitch.jsx>
- <https://github.com/DavidHDev/react-bits/blob/main/src/content/Micro/WarmTooltip/WarmTooltip.jsx>
- <https://github.com/DavidHDev/react-bits/blob/main/src/content/Micro/HoldButton/HoldButton.jsx>
- <https://github.com/DavidHDev/react-bits/blob/main/src/content/Micro/RubberSegment/RubberSegment.jsx>
- <https://github.com/DavidHDev/react-bits/blob/main/src/content/Micro/ScrubField/ScrubField.jsx>

Verifica: nel popover, elimina non apre un modale. Il progresso dell’hold è dietro l’etichetta. `#quick-delete` deve comunque eliminare col click del test: l’orologio è fermo, quindi un hold da 240 ms non scade. Tenere l’attivazione da click e da tastiera, e mostrare il progresso quando il puntatore resta premuto. Gli id `#quick-observed-date`, `#quick-observed-balance`, `#quick-observed-movements`, `#quick-flow`, `#quick-transfer-end` restano input compilabili. SquishSwitch e RubberSegment non sostituiscono un controllo con un elemento senza nome accessibile. Durate 120–180 ms, curve M1, solo transform / opacity / color. Reduced motion: niente squash né scrub animato.

Accettazione: niente modali; il test del browser (incluso `#quick-delete` e gli input del popover) passa; le micro-interazioni non animano durante pan, zoom o drag.

## Definizione di fatto

`npm run lint`, `npm test`, `npm run check:tokens`, `npm run build` con `public/cashflow.js` committato, e `node scripts/check-board-browser.js` verde, compresa la riga `trace` con BeginFrame e costo ≤ 16,7. Light e contrast intatti. Nessun merge.
