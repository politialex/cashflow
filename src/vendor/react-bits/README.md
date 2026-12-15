# React Bits (adattato)

I componenti visivi di BIT-237 si adattano da [React Bits](https://github.com/DavidHDev/react-bits) di David Haz.

Licenza: MIT con Commons Clause (Copyright (c) 2026 David Haz). Il testo è in `LICENSE.md` nel repository upstream: <https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md>.

Si può copiare e modificare il codice **dentro questa applicazione**. Non si vendono, non si sublicenziano e non si ridistribuiscono i componenti da soli, in un bundle o come porta. Ogni file copiato o adattato resta in questa cartella e ripete nel commento in testa il copyright, la licenza e l’URL del sorgente.

Questa cartella è vuota di proposito. Il primo passo che copia un componente ci mette il sorgente adattato, non un’installazione del pacchetto intero.

## Uso in Cashflow
Il tabellone riprende i pattern Dock, PillNav, DotGrid, ChromaGrid, MagicRings,
SpecularButton, StatusMark e WarmTooltip. L'implementazione Cashflow è originale,
in React e CSS, senza codice upstream copiato o dipendenze WebGL. In particolare,
la griglia mantiene il layer della camera, l'alone è limitato al solo nodo sotto
il puntatore, il riflesso è limitato a «+» e «Simula», e gli anelli appaiono solo
oltre 300 ms. Per CountUp si mantiene il già presente RollingNumber, come previsto
dalla specifica BIT-237. I campi e i comandi restano azionabili direttamente,
senza rendere obbligatorio tenere premuto o trascinare.
