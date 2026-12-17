# Feedback Cashflow · BIT-252

La pagina `?feedback` funziona solo come bozza in memoria. Confermare copia il testo negli appunti. La pagina non inizializza la board e non apre servizi esterni.

## Limiti del piano Free

[Linear Email intake](https://linear.app/docs/creating-issues) permette di ricevere posta da esterni tramite un modello di team. Il [confronto dei piani](https://linear.app/pricing) esclude Email intake da Free e Basic. I [Web Forms](https://linear.app/docs/linear-asks-web-forms) richiedono Enterprise. Con un piano compatibile servirebbe un modello BIT che fissi progetto Cashflow Studio e stato Triage, senza assegnatario, regole AI o notifiche indesiderate. Non esporre sul sito un indirizzo di ingresso riservato. La posta rivela il mittente e può includere firme e allegati. Un eventuale passaggio al client di posta richiede avviso e conferma espliciti e non prova la consegna.

## Contratto alternativo da validare prima di attivare l’invio

Servizio separato, da autorizzare. Solo dopo anteprima e conferma dedicata, POST HTTPS con chiave di idempotenza casuale per bozza e corpo JSON con i soli campi seguenti.

| Campo | Validazione lato server |
| --- | --- |
| kind | Bug o Idea |
| title | 1–120 caratteri, singola riga |
| message | 1–2000 caratteri |

Eliminare spazi esterni e respingere campi extra e allegati. Imporre limiti di frequenza e dimensione, origini ammesse, nessun log del contenuto. Credenziale con privilegi minimi solo sul server. Fissare team BIT, progetto Cashflow Studio e stato Triage sul server. Trattare il testo come non attendibile, neutralizzando menzioni, link incorporati e comandi. Disattivare l’instradamento ad agenti per questo ingresso.

Restituire 201 solo dopo aver verificato la destinazione della singola issue. Per retry identico restituire lo stesso esito senza duplicare. A esito incerto riconciliare prima di ritentare. Per input non valido, limite raggiunto o servizio indisponibile conservare la bozza e mostrare un errore comprensibile.

Prima del rilascio verificare con un solo caso sintetico marcato TEST, doppio clic e retry, controllando destinazione e assenza di workflow AI. Dopo il rilascio autorizzato riprovare l’ingresso da Pages.
