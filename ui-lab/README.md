# Cashflow Component Playground

This private catalog is the review surface for Phase 1 of BIT-198. Its demos use synthetic data in memory. Vite builds static assets with relative paths and bundles Noto Sans and Noto Sans Mono locally.

## Run and verify

From this directory, using Node.js 24, run the following commands.

```sh
npm ci
npm run lint
npm test
npm run build
npx playwright install chromium
npm run qa
npm run preview -- --host 127.0.0.1
```

Open the local address printed by Vite. To use an installed Chromium binary, set `CHROMIUM_PATH` to its executable path. Use `npm run dev` during development.

## Design and implementation

- Specification 0.2.1-spec sets the Soft Minimal / Technical direction. The Grok prototype supplied the initial tokens and quadratic connection geometry. Controls, the contextual editor, cards and formatters build on the existing GitHub catalog.
- `src/ui/tokens.css` defines themes, typography, sizing, focus and motion. Mantine reads the CSS variables. Thin borders separate surfaces. Corner radii are 4, 8, 12 and 16 px, plus a pill radius.
- `src/domain/FinanceCard.jsx` renders financial cards and amounts. Global privacy mode replaces amounts and removes the numeric input. The system reduced-motion preference and the playground override also apply inside portals.
- `src/app/effects/` holds application-specific TypeScript adaptations of StatusMark, SpringCheck and WarmTooltip. StatusMark draws an SVG glyph for each state. SpringCheck uses a Motion spring. WarmTooltip groups triggers with shared timers and positions the tooltip in a portal. These components are scoped to the application.
- The upstream components use React, React DOM and Motion. SpringCheck uses a local checkmark path. Adaptations cover semantic colors, reduced motion, keyboard operation and status text. StatusMark and SpringCheck animate local SVG strokes. Tooltip dimensions update immediately when switching actions. [Verified upstream revision](https://github.com/DavidHDev/react-bits/tree/8252a56864a29d98e990b88e7c45bb0ddb81a124/src/ts-default/Micro)
- The MIT + Commons Clause license permits inclusion in applications and restricts redistribution of the components. The full terms and the fonts’ OFL notices are in `public/notices/` and the build output.

## Review the playground

Try all three themes, select a node, update its amount and turn privacy on. Use Tab, Space, Enter and Esc to check the checkbox, tooltips, dialog and editor. Chromium QA covers the /cashflow/ base path at 390 and 1440 px and runs axe in each theme. Unit tests check contrast for text, focus indicators, essential borders and connections. Visual approval is the next decision before product migration.
