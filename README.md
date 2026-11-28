# Cashflow Studio

Map where your money goes and see how your account balances could change over the next 1 to 120 months. Connect income, expenses and accounts on a board, then step through the projection one month at a time. You supply the amounts and rates. Cashflow calculates in euros and saves the board in your browser.

[Open Cashflow Studio](https://politialex.github.io/cashflow/) · [Component playground](ui-lab/README.md) · [Feature plan](FEATURE-IMPLEMENTATION-PLAN.md)

## Build your first scenario

The example board splits a salary between a main account, a spending account and a deposit earning 2% annually. Open the simulation to see what happens to each balance, then change a transfer and compare the result.

1. Add a node for each account, deposit, investment, income source or expense. Enter monthly income as a positive amount and expenses as negative amounts. Accounts also have an opening balance and a rate of return.
2. Drag one of the four ports on a node to another node. Transfers between accounts can use a fixed amount or a percentage of incoming funds. The engine determines the order from the graph.
3. Open the simulation from the floating toolbar, choose a horizon and select a month to inspect. The board itself shows income, expenses and available funds at the end of month one.

For a shared expense, enable expense sharing in its details and enter the total and the number of participants, including yourself. The board and simulation use your share, rounded to the nearest cent. The expense can stand alone or draw from one account at the frequency set on the node.

## Navigate and edit the board

The board fills the window. The left panel lists elements and the right panel shows the selection. On smaller screens, use the panel buttons.

| Action | Control |
| --- | --- |
| Pan or zoom | Drag the background to pan. Use the wheel or **+** and **−** to zoom. |
| Frame the board or selection | The lower-right fit control frames the whole board and switches to center the selection when nodes or connections are selected. |
| Toggle full screen | Use the full-screen button. Press Esc or use the button again to exit. |
| Edit a node or connection | Double-click the node or arrow to open its quick editor. |
| Select multiple nodes | Shift-click to toggle a node, or Shift-drag the background to draw a selection rectangle. On a focused node, use Shift+Enter or Shift+Space. Esc clears the selection. |
| Move a group | Drag a selected node or press an arrow key on the focused node. Nodes snap to the grid. Each group move is one undo step. |
| Delete, undo or redo | Delete acts on the active item, which also supplies the details panel in a group. Use Ctrl/Cmd+Z to undo and Ctrl/Cmd+Y to redo. |

## How the projection works

- Each month starts with the previous balance. The engine records external flows, then processes transfers in the direction of the connections. Each connection runs at most once per month, even in a cycle.
- Percentage transfers use credits received by the source node that month. Annual transfers run in months 1, 13, 25 and so on. One-time transfers run in month 1.
- After the flows settle, positive balances earn the monthly compound return equivalent to the annual rate. Amounts round to the nearest cent. Fixed transfers can produce negative balances.
- Node categories organize the scenario and share the same calculation rules. Taxes, fees, volatility and currency conversion require assumptions supplied outside the model.

The table view shows balances and movements in the engine’s date and connection order. Privacy mode masks amounts in the table as well as on the board. The display currency selector estimates USD or GBP values at a fixed scenario rate. Editors, calculations and JSON backups use EUR.

## Storage and backups

Cashflow saves changes in IndexedDB and falls back to localStorage when needed. On first launch it imports an earlier save from the same site. The viewport is saved separately.

Use the download and backup control on the vertical toolbar to export the board as JSON or restore it from a local file. A successful restore replaces the board and clears session undo history. An invalid backup leaves the current board intact. You can export the last open board even when the browser blocks autosave. Backup files contain the actual board data and amounts in plain text. The backup dialog reminds you of this when privacy mode is active.

## Run locally

From the repository root, with Node.js 24 or later and npm, run the following commands.

```sh
npm ci
npm start
```

Open http://127.0.0.1:3000. The server accepts optional `HOST` and `PORT` environment variables.

```sh
npm run lint
npm test
npm run build
```

The build writes static assets to `dist/`. Stop the development server and run `npm start -- dist` to check the build.

## Releases

GitHub Pages serves the root of `main`. A tag matching the npm version starts the release workflow. Each release provides a ZIP for static hosting and an executable npm package. [Releases](https://github.com/politialex/cashflow/releases)

To run v3.3.0, download the release tarball and use the following command.

```sh
npm exec --package=./politialex-cashflow-studio-3.3.0.tgz -- cashflow-studio
```

The package is also available under the `@politialex` scope. Registry installation requires an authorized account configured for `https://npm.pkg.github.com`. [GitHub Packages](https://github.com/politialex/cashflow/pkgs/npm/cashflow-studio)
