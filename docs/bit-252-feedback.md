# Feedback Cashflow · attivazione separata

GitHub Pages continua a servire la board. Il link apre `?feedback` senza inizializzare la sessione. Con la meta `feedback-endpoint` vuota si può solo copiare la bozza. Nessun indirizzo viene accettato dalla query string. [Linear Free](https://linear.app/pricing) esclude Email intake e [Web Forms](https://linear.app/docs/linear-asks-web-forms) richiede Enterprise.

## Prima di pubblicare

1. Usare un account Cloudflare autorizzato con Workers Free. Verificare che sia Free. [Workers](https://developers.cloudflare.com/workers/platform/limits/) include 100.000 richieste/giorno e [D1](https://developers.cloudflare.com/d1/platform/pricing/) 100.000 righe scritte/giorno. Non abilitare upgrade. Creare D1 dedicato, eseguire `worker/schema.sql` nella console D1 e sostituire il segnaposto database_id in una copia di configurazione. Il binding del Worker si chiama DB.
2. In una bozza privata del Worker caricare il modulo ES `worker/index.js` e configurare le variabili di `worker/wrangler.toml`. Verificare ORIGIN rispetto a Pages e gli ID rispetto a BIT-252. Disabilitare anteprime pubbliche e log del contenuto. Verificare prima le regole di Triage e di assegnazione BIT per escludere deleghe ad agenti. Il servizio non passa delegati, etichette o assegnatari.
3. In [Linear](https://linear.app/docs/api-and-webhooks), Settings → Account → Security & Access → Personal API keys, creare una chiave limitata al team BIT con il solo permesso Create and update issues. Questo permesso include aggiornamenti. Se non accettabile, fermarsi. Verificare in staging che il payload della mutation consenta di leggere gli ID di destinazione senza aggiungere privilegi.
4. In [Cloudflare](https://developers.cloudflare.com/workers/configuration/secrets/), Workers & Pages → cashflow-feedback → Settings → Variables and Secrets → Add → Secret, nome LINEAR_KEY. Inserire il valore direttamente nella console e salvare nella versione da verificare. Mai in chat, file, variabili pubbliche, comandi o Pages. Se la console richiede di pubblicare, attendere l’autorizzazione al deploy.
5. Collaudare prima in ambiente isolato. Dopo approvazione pubblicare il Worker e inserire in index.html solo l’URL HTTPS completo con percorso /feedback. Ricompilare e verificare in una PR separata. Riprovare dall’ingresso su Pages dopo il rilascio. Per disabilitare subito revocare la chiave e disattivare la route.

## Contratto e limiti

POST JSON con kind Bug o Idea, title 1–120 caratteri su una riga, message 1–2000, massimo 16 KiB. Idempotency-Key UUID v4. Nessun cookie, referrer, allegato o dato della board. Il provider vede i metadati di rete necessari. Il Worker neutralizza @ e indenta il messaggio come codice. Linear riceve solo il feedback con prefisso e destinazione fissa.

D1 registra UUID, impronte HMAC di IP e contenuto, data e conferma. Pulizia oltre sette giorni al prossimo inserimento. Limiti di cinque prenotazioni per IP in un’ora e cento complessive in 24 ore. Duplicati dallo stesso IP bloccati per dieci minuti. CORS non autentica il mittente. Per aperture su larga scala valutare protezione anti-bot a monte. Evitare la rotazione della chiave durante un test perché cambia le impronte.

201 indica creazione verificata, 200 conferma già registrata. In caso di timeout o destinazione errata il servizio blocca un secondo invio con la stessa chiave. Un 409 richiede controllo manuale in Linear prima di ripresentare il testo. Nessuna garanzia oltre la finestra di conservazione. 429 indica duplicato o limite. La bozza resta in memoria fino alla chiusura o al ricaricamento.

## Prove

`node --test test/feedback.test.js` usa lo schema reale in SQLite. `npm run build` e `node scripts/check-board-browser.js` esercitano copia locale, invio, doppio clic e guasto upstream con il gestore del Worker e Linear simulato. Nessuna chiamata esterna nei test. [BIT-253](https://linear.app/erpolipo/issue/BIT-253) verifica soltanto la destinazione tramite il connettore nativo ed è stata annullata.
