# Prompt per Codex — BIT-237

Un prompt per passo. Incollane uno alla volta. Ogni prompt è autonomo e punta a `AGENTS.md` e a `docs/bit-237-restyle-v3.md`. Non unire i passi. Non fare merge.

## 1. Palette e token

Leggi `AGENTS.md` e il passo 1 di `docs/bit-237-restyle-v3.md`. Applica solo la palette scura V3 «Flusso luminoso». Collega le variabili `--v3-*` già in `public/styles.css` ai token `themes.dark` di `design-tokens.json` e alle variabili vive del tema scuro. Non modificare light né contrast, e non aggiungere chiavi allo schema v1. `npm run check:tokens` deve passare. Non fare merge.

## 2. DotGrid

Leggi `AGENTS.md` e il passo 2 di `docs/bit-237-restyle-v3.md`. Sostituisci lo sfondo della board con un DotGrid adattato da React Bits, nella cartella `src/vendor/react-bits/` con l’attribuzione. I punti si muovono con la camera via `translate3d`, senza ridisegno per frame. Ferma la reazione al cursore durante pan, zoom e drag. Niente shockwave. Con reduced motion la griglia è statica. Tieni il test del browser sulla griglia e il gate da 16,7 ms. Non fare merge.

## 3. Nodi

Leggi `AGENTS.md` e il passo 3 di `docs/bit-237-restyle-v3.md`. Dai ai nodi l’effetto tipo ChromaGrid: contorno più forte, luce che segue il puntatore solo in hover, una sola variabile CSS condivisa. I conti hanno una tinta interna leggera del loro colore. Entrate e spese: sfondo neutro, barra colorata, importo neutro col segno, niente riempimento rosso o verde. Nessuna ombra sul piano. Testo minimo 12 px. Non cambiare le misure 160×84 e 160×58. Light e contrast restano come sono. Non fare merge.

## 4. Collegamenti

Leggi `AGENTS.md` e il passo 4 di `docs/bit-237-restyle-v3.md`. I collegamenti hanno un tratto sottile con gradiente dal colore del nodo sorgente a quello di destinazione. Il glow, se c’è, sta solo sulla linea. Se il pan con 51 nodi supera 16,7 ms di p95 nella traccia Chrome, togli il blur e tieni il gradiente. Un impulso percorre il collegamento solo quando un valore cambia, una volta, 240 ms, curva enter. Mai in loop, mai durante pan o zoom, assente con reduced motion. Non fare merge.

## 5. Disponibilità

Leggi `AGENTS.md` e il passo 5 di `docs/bit-237-restyle-v3.md`. La cifra di disponibilità del nodo usa CountUp in modalità roll, oppure il `RollingNumber` già presente se pesa meno. Formato italiano `1.234,56 €`. Anima solo dopo un cambiamento confermato. Mai mentre si digita, al primo paint o al cambio scenario. Con reduced motion l’aggiornamento è istantaneo. Mai dentro un input. Non fare merge.

## 6. Avvio

Leggi `AGENTS.md` e il passo 6 di `docs/bit-237-restyle-v3.md`. Togli il loader Tron e aggiorna i test. Mostra MagicRings, adattato da React Bits, solo se il caricamento dura più di circa 300 ms, e smontalo appena la board è pronta. Poi i nodi del primo caricamento entrano uno dopo l’altro in ordine di flusso, 180 ms, curva enter, stagger breve. Non rilanciare l’entrata su pan, zoom o cambio scenario. Con reduced motion compaiono tutti insieme, solo con l’opacità. Con l’orologio del test fermo i nodi restano visibili. Non fare merge.

## 7. Dock

Leggi `AGENTS.md` e il passo 7 di `docs/bit-237-restyle-v3.md`. Metti in basso al centro un Dock con «+», Collega, Adatta vista, Annulla e Simula. «+» apre un menu, non un modale: Entrata, Spesa, Conto, Trasferimento. Togli il FAB e le icone di aggiunta separate. Quando Simula si apre, il Dock si aggancia al bordo alto del pannello e sale con lui. Superficie piena, solo `--cf-shadow-overlay`, niente backdrop blur. `aria-pressed` e `disabled` dove servono. Simula resta arancio. SpecularButton solo su «+» e Simula, con un bottone normale se WebGL non c’è. Conserva gli id che il test del browser già clicca. Non fare merge.

## 8. PillNav

Leggi `AGENTS.md` e il passo 8 di `docs/bit-237-restyle-v3.md`. Adatta PillNav alle tab degli scenari. Restano dinamiche, con rinomina e menu Elimina, Duplica, Rinomina. Restano `role="tab"` e i tasti Home, End e frecce. Superficie solida, senza backdrop blur. Il flusso scenari del test del browser deve passare. Non fare merge.

## 9. Sidenav

Leggi `AGENTS.md` e il passo 9 di `docs/bit-237-restyle-v3.md`. La sidenav elenca solo i conti. Ogni conto si espande e mostra le proprie entrate e spese. Gli elementi non collegati a un conto stanno in fondo sotto «Non assegnati». Resta «Vista tabella», senza duplicare l’id `#open-table`. La lista resta l’alternativa accessibile alla board. Non fare merge.

## 10. Micro-interazioni

Leggi `AGENTS.md` e il passo 10 di `docs/bit-237-restyle-v3.md`. Porta nel popover del nodo, dove è naturale, StatusMark, SquishSwitch, WarmTooltip, HoldButton, RubberSegment e ScrubField, adattati da React Bits. Eliminare non apre un modale. Il progresso dell’hold sta dietro l’etichetta, ma `#quick-delete` deve ancora eliminare col click: l’orologio del test è fermo e un hold non scade. Durate 120 o 180 ms, curve di M1, solo transform, opacity o color. Niente animazioni durante pan, zoom, drag o digitazione. Non fare merge.
