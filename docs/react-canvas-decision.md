# Decisione sul canvas della migrazione React

Manteniamo il renderer SVG e React di Cashflow per BIT-227 e continuiamo a usare Motion 14.14.0 per le animazioni di ingresso. React Flow 13.0.3 è tecnicamente utilizzabile. Adottarlo ora richiederebbe integrare un secondo modello per selezione e viewport, adattare focus e scorciatoie e rifare ancoraggi, anteprime e salvataggio della camera. Il suo vantaggio più concreto nella prova è la riconnessione degli estremi. Valutiamo quel gesto su BIT-173 con le regole del modello finanziario e un percorso accessibile da tastiera.

## Prove eseguite

Il [prototipo Chromium](https://github.com/politialex/cashflow/actions/runs/47338402780) usa quattro nodi sintetici, una freccia iniziale, componenti nodo React con porte personalizzate ed edge controllati. [Sorgente della prova](https://github.com/politialex/cashflow/blob/b17a2d1ab43c08e680c4fa56fe190a784c927be6/.github/workflows/probe-react-flow.yml)

| Interazione | Esito nella prova React Flow | Vincolo per BIT-227 |
| --- | --- | --- |
| Porte | Creazione da una porta di origine a una di destinazione con il mouse. | Preservare direzione, validazione, anteprima e alternativa da tastiera. |
| Trascinamento | La posizione controllata cambia quando si trascina il nodo personalizzato. | Preservare aggancio, limiti, selezione multipla, geometria e salvataggio di una sola operazione. |
| Riconnessione | L'estremo di destinazione cambia e l'identificativo della freccia rimane lo stesso. | Applicare convalida, cronologia e compatibilità di importi e regole quando si affronterà BIT-173. |
| Zoom | Il controllo modifica lo zoom del viewport. | Preservare pan, Adatta e Centra rispetto ai pannelli e persistenza della camera. |
| Selezione | Invio seleziona un nodo con focus e le frecce della tastiera lo spostano. | Preservare selezione singola e multipla, focus visibile, apertura e ritorno del focus dall'editor. |

Nella stessa esecuzione è passato il collaudo della board operativa, compresi trascinamento e aggiornamento della geometria SVG, focus dell'editor, griglia, persistenza, simulazione e animazioni di ingresso con preferenza di movimento standard e ridotta. La [baseline della board](react-parity-baseline.md) resta il riferimento per i passaggi successivi.

## Integrazione Motion

Usare `motion/mini` per gli ingressi di card e frecce già verificati. Il controller della board applica direttamente coordinate, zoom e geometria durante i gesti. I marcatori di creazione limitano la riproduzione agli oggetti nuovi. Con Riduci movimento attivo gli elementi compaiono subito. Consolidare le durate 120, 180 e 240 ms e le curve in BIT-217. Applicare i token anche alle uscite in BIT-218 e verificare il budget di prestazioni in BIT-222.

## Verifiche ancora aperte

La prova su quattro nodi non misura la parità a 50 o 200 nodi, la resa nei tre temi, Safari, VoiceOver o l'intero percorso da tastiera. Conservare il layout, i token, la modalità privacy e l'assenza di ombre sulla board. Verificare contrasto e focus secondo WCAG 2.2 AA nelle fasi relative. Motore finanziario, ID, schema e salvataggi restano condivisi. React Flow rimane un'opzione da rivalutare se BIT-173 o il benchmark rendono misurabile il vantaggio.

Fonti: [Riconnessione in React Flow](https://reactflow.dev/examples/edges/reconnect-edge) · [Accessibilità in React Flow](https://reactflow.dev/learn/advanced-use/accessibility)
