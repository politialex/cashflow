# Cashflow Studio · technical and usage reference

## Canvas controls

- Drag the canvas to pan. Scroll or use the on-screen controls to zoom. **Adatta** fits the board; **Centra** centers the selected items. **Schermo intero** toggles fullscreen.
- Double-click a node or connection to open its quick editor. Drag a connection handle at the edge of a node to another node. Delete removes the selection; Ctrl/Cmd+Z and Ctrl/Cmd+Y undo and redo.
- Shift-click or Shift-drag to select several nodes. With keyboard focus on a node, press Shift+Enter or Shift+Space to extend the selection, and use arrow keys to move it. Escape clears the selection.
- A shared expense charges your share only. Enter the total and the number of participants, including yourself. An expense can be assigned to a single funding account.

## How the projection works

The model starts each period from the previous balance, records external flows, and applies transfers in the order of the links. A percentage transfer uses the source node’s incoming funds. Fixed transfers can take an account below zero. Balances and transfers are rounded to cents. A positive balance earns the monthly rate equivalent to its annual rate after flows. Use the table to inspect dates and movements rather than relying solely on monthly closing balances.

EUR is used for calculation, editing, and backups. USD and GBP display estimates use an exchange rate entered in the scenario. They are not live rates.

Boards are stored in the browser. The backup dialog downloads plain JSON. A valid restore replaces the current board; a file that fails validation does not replace the board. If a partly unreadable archive opens read-only, the app leaves the original intact and lets you export what it can read. That export is not a full recovery.

## Build and release

The pre-1.0 series starts at `v0.5.0`. Use `v0.5.x` for fixes and `v0.6.0` for the next feature series. Existing v1–v3 tags remain historical. Package managers treat 0.5.x as older than 3.x, so existing installations must opt in explicitly.

- See the [README](../README.md#run-locally) for Node.js, npm and test commands. The build writes static assets to `dist/`; stop the development server and run `npm start -- dist` to serve that output. Optional environment variables: `HOST` and `PORT`.
- GitHub Pages serves the root of `main`. If application source changes, run the build and include the generated `public/cashflow.js` in the commit. The npm release workflow runs from a version tag.
- [GitHub Releases](https://github.com/politialex/cashflow/releases) offers a static ZIP and an npm package. For example, with the v3.3.0 archive downloaded:

```sh
npm exec --package=./politialex-cashflow-studio-3.3.0.tgz -- cashflow-studio
```

[GitHub Packages](https://github.com/politialex/cashflow/pkgs/npm/cashflow-studio) requires an authorized account and the `https://npm.pkg.github.com` registry for the `@politialex` scope.

## Design tokens and UI Lab

Edit [design-tokens.json](../design-tokens.json) in a branch and run `npm run check:tokens` for schema and contrast checks. Changes made inside the UI Lab are local to the current browser unless exported and committed.

The hosted UI Lab is a separate static snapshot from [the React/Mantine foundation](https://github.com/politialex/cashflow/commit/8fc7ab19f35b73b4dd75dc1467f7a91e3df5ea8f). To refresh that snapshot, apply [the preview patch](../scripts/ui-lab-preview.patch) on a clean checkout of that foundation and build from its `ui-lab/` directory using Node.js 24 and `npm ci`. Keep the dependency license notices with the published files. See [AGENTS.md](../AGENTS.md) for additional project conventions.
