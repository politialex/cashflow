# Cashflow Component Playground

Catalogo privato per la revisione della Phase 1 di BIT-198. Le demo usano dati sintetici in memoria. Il bundle Vite funziona sotto un percorso relativo e include Noto Sans e Noto Sans Mono.

## Avvio e verifica

Da questa cartella con Node 24:

```sh
npm ci
npm run lint
npm test
npm run build
npx playwright install chromium
npm run qa
npm run preview -- --host 127.0.0.1
```

Aprire l’indirizzo locale stampato da Vite. Per usare Chromium già installato, impostare `CHROMIUM_PATH` al percorso dell’eseguibile. Durante lo sviluppo usare `npm run dev`.

## Fondamenti e proprietà

- La specifica 0.2.1-spec definisce la direzione Soft Minimal / Technical. Dal prototipo Grok provengono la base dei token e la geometria quadratica delle connessioni. I controlli, l’editor contestuale, le card e i formatter estendono il catalogo GitHub esistente.
- `src/ui/tokens.css` definisce temi, tipografia, dimensioni, focus e motion. Il tema Mantine legge le variabili CSS. I bordi sottili separano le superfici. I raggi sono 4, 8, 12, 16 px e pillola.
- `src/domain/FinanceCard.jsx` gestisce card e valori monetari. La privacy globale sostituisce gli importi e rimuove l’input numerico. La preferenza di sistema e il controllo del playground disattivano gli effetti anche nei portal.
- `src/app/effects/` contiene gli adattamenti applicativi TypeScript di StatusMark, SpringCheck e WarmTooltip. Mantengono rispettivamente il glifo SVG a stati, la dinamica spring controllata da Motion e il gruppo di tooltip con timer condiviso e posizionamento in portal. La libreria generica non li esporta.
- Upstream verificato al commit [8252a56](https://github.com/DavidHDev/react-bits/tree/8252a56864a29d98e990b88e7c45bb0ddb81a124/src/ts-default/Micro). I componenti usano React, React DOM e Motion. SpringCheck usa un tracciato locale per il segno di spunta. Gli adattamenti applicano colori semantici, riduzione del movimento, controllo da tastiera e testo di stato. Le animazioni SVG di StatusMark e SpringCheck disegnano tratti locali. Le dimensioni del tooltip cambiano istantaneamente durante il passaggio tra azioni.
- La licenza MIT + Commons Clause consente l’inclusione in applicazioni e limita la redistribuzione dei componenti. Il testo integrale e le licenze OFL dei font sono in `public/notices/` e nella build.

## Revisione

Provare i tre temi, selezionare i nodi, aggiornare l’importo e attivare la privacy. Con Tab, Spazio, Invio ed Esc verificare checkbox, tooltip, dialogo ed editor. La suite Chromium usa il percorso /cashflow/, verifica le larghezze 390 e 1440 px ed esegue axe nei tre temi. I test unitari misurano contrasto di testo, focus, bordi essenziali e connessioni. La decisione estetica e l’avvio della migrazione richiedono approvazione.
