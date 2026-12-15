---
name: Cashflow Studio
description: Editorial money board. Neutral surfaces, four node families, numbers in mono, accent only for actions.
colors:
  canvas: "#000000"
  surface: "#050505"
  surface-elevated: "#171717"
  surface-selected: "#333333"
  text: "#ffffff"
  text-secondary: "#b8b8b8"
  interactive: "#fca311"
  interactive-hover: "#ffc264"
  accent-ink: "#000000"
  focus: "#ffffff"
  border: "#303030"
  border-strong: "#777777"
  connection: "#737373"
  positive: "#46e16b"
  negative: "#ff4134"
  warning: "#ffc44d"
  family-accounts: "#5b9dff"
  family-income: "#46e16b"
  family-expense: "#ff4134"
  family-investment: "#c084fc"
  canvas-dot: "#535353"
typography:
  body:
    fontFamily: '"Noto Sans", "Segoe UI", system-ui, sans-serif'
    fontSize: "12px"
    fontWeight: 400
  title:
    fontFamily: '"Noto Sans", "Segoe UI", system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 600
  label:
    fontFamily: '"Noto Sans", "Segoe UI", system-ui, sans-serif'
    fontSize: "12px"
    fontWeight: 650
    letterSpacing: "0.06em"
  scale:
    "12": "12px"
    "14": "14px"
    "16": "16px"
    "20": "20px"
    "24": "24px"
  amount:
    fontFamily: '"Noto Sans Mono", ui-monospace, monospace'
    fontWeight: 700
    fontFeature: '"tnum"'
rounded:
  xs: "0px"
  sm: "4px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  space-2: "4px"
  space-4: "8px"
components:
  node:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
  button-primary:
    backgroundColor: "{colors.interactive}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.sm}"
  button-text:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
  icon-button:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text}"
    rounded: "{rounded.full}"
    size: "32px"
  icon-button-touch:
    rounded: "{rounded.full}"
    size: "44px"
---

# Design System: Cashflow Studio

Source of truth: `design-tokens.json` (themes `dark`, `light`, `contrast`; validated by `npm run check:tokens`). Frontmatter shows the **dark** theme; light and contrast use the same keys. Decisions recorded in Linear BIT-198.

## Overview

**North star: "Editorial money board".** A quiet canvas where the numbers and the flows are the content. Neutral surfaces, one accent for actions, color only where it carries meaning.

- Flat: no shadows on canvas and nodes.
- Information is never carried by color alone: every node family has a symbol, a border line style and a label.
- Dense desktop UI. The type scale floor is 12px. The Figma frame sets captions to 10px and list values and rates to 11px.

## Colors

**The Four Families Rule.** Node types map to four family colors, used only on the node's left bar and corner symbol:
accounts (bank, deposit, savings, cash) `bank` blue · income `income` green · expense `expense` red · investment `attention` violet. Account and investment fills stay neutral (`surface-elevated`). The Figma board frame tints income and expense fills with their family color.

**The Accent Is an Action Rule.** `interactive` (#fca311 in dark and contrast) marks the primary "+". Never a node type. The active scenario tab is text on canvas, from the Figma frame.

**Light-theme exception (decided by Cid).** In light, the primary floating "+" is orange `#fca311` with a `#14213d` icon, like dark (`--action-primary*`). Selection outlines, the active tab and focus stay navy `#14213d`, because orange on a light canvas fails 3:1 for non-text contrast.

**The Neutral Amounts Rule.** Balances are neutral text. Green/red (`positive`/`negative`) only on signed flows (+2400 / −1350).

**The Warning Is Feedback Rule.** `warning` amber only inside feedback components (alerts, states), never on nodes.

## Typography

Noto Sans for UI, Noto Sans Mono with tabular figures (`font-variant-numeric: tabular-nums`) for every amount, rate and edge label. Type scale 12/14/16/20/24 (`--font-sm`, `--font-md`, `--font-lg`, `--font-xl`, `--font-2xl`); nothing below 12px. Node type labels are uppercase 12px, tracked .06em.

## Layout

Full-window canvas with a dotted background (`canvas-dot`) covering the whole viewport at any zoom. Floating chrome: header on top, vertical toolbar on the left, map controls bottom-right (including fit/center, zoom and fullscreen), only "Simula" bottom-center, Elementi panel on the left. Below 50% zoom, secondary labels and captions are hidden. Below 1024 CSS pixels a full-screen notice asks for a wider window. The scenario stays in memory across that threshold.

## Elevation & Depth

**Zero shadows on everything in the plane:** nodes, header, panels, toolbar, zoom, Simula. They are separated by surface + 1px border. One token, `--cf-shadow-overlay` (small), only for overlay layers (popovers, menus). No backdrops. High contrast: no shadows, 2px borders. Selection is an outline, not a shadow.

## Shapes

Scale (change the token, never the component):
- `sm` 4: controls, chips, text buttons, tabs.
- `md` 8: inputs, cards, nodes (every type; type is never told by radius).
- `lg` 12: popovers, menus.
- No modals. Scenario, backup and currency are anchored popovers (`lg` 12, `--cf-shadow-overlay`). The simulation is a bottom-docked panel (`md` 8 on the top corners, no shadow, 1px top border). Below 1024 CSS pixels a full-screen section, not a dialog, asks for a wider window.
- `full`: icon-only buttons (circle, min 32px, 44px for touch), toolbar groups, zoom and the Simula control (pill, Figma frame).
- `radius-sm/md/lg` live in `design-tokens.json`; `full`, the type scale and `--cf-shadow-overlay` are CSS custom properties until the token schema v2 also updates UI Lab.

## Components

- **Node:** Figma frame geometry: 2px border, 160px wide, income and expense fills tinted. Symbols: bank filled square · deposit empty square + dashed bar · savings circle · cash pill + dotted border · investment diamond + dashed bar · income "+" · expense "−".
- **Selection vs focus:** selected = 2px accent outline + handles; keyboard focus = separate `focus` ring offset 2px, no handles; both can show together.
- **Edges:** `connection` color, one arrowhead in the flow direction; outgoing edges leave from right or bottom ports; mono labels with a canvas halo.
- **Connection ports:** 11px visual (Figma frame), 24px hit area (`::before`).
- **Reduced motion:** no movement (no press translate, no port scale); fades and color changes only, 100ms.
- **Privacy:** amounts and edge labels blurred/replaced; signed placeholders keep green/red (accepted choice).
- **High contrast:** black surfaces, white text, 2px borders, color only where it means something.

## Do's and Don'ts

### Do:
- **Do** read every value from `design-tokens.json` / `--design-*` variables.
- **Do** pair every family color with a symbol and a line style.
- **Do** keep amounts neutral, mono, tabular.

### Don't:
- **Don't** use warm colors (orange/amber) for node types.
- **Don't** add shadows to nodes or the canvas.
- **Don't** distinguish types by radius. Income and expense may use the Figma tint; other types stay neutral.
- **Don't** hardcode hex values in `public/styles.css`.

### Dimensioni dei menu e dei popover

La larghezza segue il contenuto. Usa `max-content`, una misura di lettura in `ch` e
`--overlay-limit` per lasciare spazio ai bordi della finestra. Le etichette lunghe
vanno a capo e le righe di azioni possono disporsi su più righe. Per padding,
margini e distanze usa la scala condivisa `--space-2`, `--space-4`, `--space-6` e
`--space-8`. Verifica il posizionamento dopo variazioni del contenuto e della
finestra, anche con traduzioni più lunghe.
**Control icons.** Use Lucide outline at 16 px for board actions, with `undo-2` and `redo-2` in the left toolbar. Keep income green and expenses red; account balances retain their own sign-state colors.
