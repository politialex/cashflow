# Microanimazioni della board

## Intento

Rendere più chiara la creazione di elementi e collegamenti nella board di Cashflow con feedback visivi brevi e sobri.

## Obiettivi e limiti

- Animare l'ingresso del solo nodo appena creato con un fade e un lieve movimento/ingrandimento.
- Disegnare brevemente il solo nuovo collegamento SVG.
- Coprire sia i collegamenti creati direttamente sia quello generato quando si aggiunge un nodo da un'origine.
- Rispettare `prefers-reduced-motion`, disattivando gli effetti non essenziali.
- Non animare i nodi esistenti a ogni render, simulazione, trascinamento, ripristino o cambio scenario.
- Non aggiungere animazioni a pannelli, saldi o altre interazioni in questo intervento.

## Approcci considerati

- **Solo CSS:** semplice per l'ingresso dei nodi, ma meno adatto a pilotare il disegno selettivo dei tracciati SVG.
- **Anime.js:** offre timeline e controllo SVG, ma introduce una dipendenza per due effetti brevi in un'app vanilla.
- **CSS e SVG nativi (scelto):** keyframe CSS per i nodi e animazione del tratto SVG per i collegamenti; nessuna dipendenza aggiuntiva e controllo limitato agli elementi creati.

## Comportamento

Il nodo entra con una dissolvenza e un lieve passaggio da scala/posizione iniziale alla posizione finale. Il tracciato del nuovo collegamento viene rivelato lungo la curva, senza animare frecce o collegamenti preesistenti. Gli effetti sono brevi e non devono interferire con selezione, trascinamento o focus. Con movimento ridotto, gli elementi appaiono direttamente nello stato finale.

## Vincoli e verifiche

La board ricrea i nodi e i collegamenti durante il render: l'implementazione deve identificare le nuove entità in modo esplicito, così gli aggiornamenti successivi non ripetono l'animazione. Le modifiche restano limitate ai punti di creazione e al rendering/stile della board. Verificare lint e test esistenti e aggiungere copertura mirata solo se il meccanismo di selezione degli elementi nuovi è separabile dal DOM.

## Decisioni lasciate all'implementazione

Durate ed easing possono seguire i token e le convenzioni CSS già presenti. Le modifiche preesistenti a `package.json` e `package-lock.json` non fanno parte di questo intervento e vanno preservate.
