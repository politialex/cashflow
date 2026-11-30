# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary user: Alessandro (owner) and people like him who want to model their personal finances visually: where income lands, how it is split across accounts, deposits and investments, and what the balances look like months ahead. They use it on a desktop window at least 1024 CSS pixels wide, in Italian, in euro. A narrower window shows a notice and keeps the scenario until the window is wide enough.

_Inferred from README and repo history, not yet confirmed in an init interview._

## Product Purpose

Cashflow Studio is a visual board to draw personal money flows (nodes and connections) and simulate future availability on each account for 1 to 120 months. Success: the user understands at a glance where money goes each month and what the balance will be at a given date, without a spreadsheet.

## Positioning

A graph, not a ledger: the money flows are edges between nodes, and the simulation engine derives the order of transfers from the graph. All amounts and rates are user assumptions; the product never connects to a bank.

## Operating Context

- Static web app (vanilla JS/CSS) on GitHub Pages from `main`; also shipped as a ZIP and an npm package.
- Data stays in the browser (IndexedDB, fallback localStorage); JSON backup/restore on the device.
- Scenarios as tabs (e.g. "Scenario principale", "Demo"); table view; simulation with month selector; Privacy mode that hides amounts.
- Design tokens are shared with the React/Mantine UI Lab preview through `design-tokens.json`.

## Capabilities and Constraints

- Node types: bank account, deposit, investment, savings, cash, income (source), expense, other.
- Transfers: fixed amount or percentage of incoming credits; monthly, annual, one-off cadence.
- Interest: monthly compound equivalent of the annual rate on positive balances; rounding to the cent.
- Out of scope: taxes, fees, volatility, FX conversion (display currency USD/GBP is an estimate with a fixed rate).
- Three themes: dark (default), light, high contrast.
- Constraint: no build framework; tokens validated by `npm run check:tokens` (schema + contrast).

## Brand Commitments

Minimal, editorial, "Design System First": every visual value comes from the token source. Italian UI copy, plain and direct.

## Evidence on Hand

- `README.md`: user guide and simulation rules.
- `design-tokens.json` + `scripts/check-design-tokens.js`: token schema and contrast checks.
- `test/`: 25 tests for the engine and board model.
- No users, testimonials or metrics beyond the owner: do not invent them.

## Product Principles

1. **Numbers are the content.** Amounts are neutral and tabular; color only carries meaning (sign of a flow, node family).
2. **One meaning per signal.** A color, shape or accent means one thing across the board.
3. **Private by default.** Data stays on the device; Privacy hides amounts everywhere they appear.
4. **Assumptions, not advice.** The tool simulates what the user enters; it never pretends to predict.

## Accessibility & Inclusion

WCAG 2.1 AA: contrast verified by script on every theme, a real high-contrast theme, visible keyboard focus distinct from selection, information never carried by color alone (shape + line + label).
