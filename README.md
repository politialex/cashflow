# Cashflow Studio

**Draw where your money goes. See when it might run short.**

Cashflow Studio is a visual planning board for your accounts, income, expenses and transfers. Connect them on a canvas, then explore how your balance changes over time. **Your financial data stays in your browser.** There’s no Cashflow account, bank connection, server-side storage or cloud sync for your plans.

**[Open Cashflow Studio →](https://politialex.github.io/cashflow/)** · [Explore the UI Lab](https://politialex.github.io/cashflow/ui-lab/) · [Releases](https://github.com/politialex/cashflow/releases)

![Illustration of Cashflow Studio: income flows into an everyday account, which feeds bills and savings.](docs/readme/cashflow-map.svg)

## Try it with the demo

1. **Map your money.** Start with the built-in demo. Add accounts, income and expenses as nodes; connect them to show where the money goes. A transfer can use a fixed amount or a percentage of incoming funds. Draw another arrow between the same accounts for a separate transfer, and optionally name each one.
2. **Change one assumption.** Try a different bill, a shared expense or a new transfer. Use separate scenarios for alternatives you want to keep.
3. **Run a simulation.** Choose a horizon from 1 to 120 months. Inspect monthly balances and open the table to see dated movements that a closing balance alone can hide.

The app currently uses Italian interface labels. Look for **Simula** (simulate), **Vista tabella** (table view), and **Download e ripristino backup** (backup download and restore). The UI Lab is a separate component preview, not the live planning board.

<details>
<summary><strong>Watch two short examples</strong> (animated; expand to play)</summary>

### Connect an account to an expense

![An illustrative connection joins an everyday account to a €120 monthly electricity bill.](docs/readme/cashflow-connect.gif)

A line gives the expense a source: the model debits the account connected to it.

### Spot a shortfall before payday

![An illustrative balance starts at €100, drops to minus €150 after a bill on Thursday, then reaches €50 after a transfer on Friday.](docs/readme/cashflow-timing.gif)

In this fictional example, a €250 bill takes €100 down to **−€150** on Thursday. A €200 transfer brings it back to **€50** on Friday. The positive closing balance doesn't show the earlier shortfall.

*Both animations are simplified illustrations using fictional EUR amounts, not recordings or financial forecasts.*

</details>

## Private by default

| What | Where it goes |
| --- | --- |
| Boards, scenarios and amounts | Saved in this browser profile, primarily in IndexedDB, with local storage as a fallback. |
| Backups | A JSON file you choose to download. Cashflow Studio doesn’t upload it. It contains readable financial data, even when amounts are masked on screen. |
| Hosting | GitHub Pages serves the app’s static files. Cashflow Studio has no backend that receives or stores your plans. |

**Keep a backup.** Clearing site data, switching browsers or devices, or ending a private browsing session can leave you without the saved plan. Export a JSON from **Download e ripristino backup** and keep it somewhere private. A restore validates the file before replacing the current board. **Privacy mode** hides amounts on screen; it doesn’t encrypt your local data or backup.

## What the simulation models

Cashflow uses the amounts, dates and rates you enter. EUR is the base currency; optional USD and GBP display estimates use a fixed rate you choose. Taxes, fees, volatility and live exchange rates are not automatically modelled. This is a planning tool, not a financial forecast or advice.

For keyboard controls, calculation details, design tokens and release steps, see the [maintainer guide](docs/maintainer-guide.md).

## Run locally

Requires **Node.js 24+** and npm.

```sh
npm ci
npm start
```

Open [localhost:3000](http://127.0.0.1:3000).

```sh
npm run lint
npm test
npm run check:tokens
npm run build
```

To run a local accessibility scan after building, install Playwright Chromium with
`npx playwright-core install chromium`, then run `npm run check:a11y`. This uses
only the built-in Demo and reports automated findings on the board, connection
editor, simulation controls, and results table. Use `npm run check:a11y -- --strict`
to fail on a finding. This scan does not replace keyboard or screen-reader testing.
