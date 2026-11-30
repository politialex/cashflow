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
  amount:
    fontFamily: '"Noto Sans Mono", ui-monospace, monospace'
    fontWeight: 700
    fontFeature: '"tnum"'
rounded:
  xs: "0px"
  sm: "4px"
  md: "8px"
  lg: "48px"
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
- Dense desktop UI; 11px is the floor for functional text (target, see open points).

## Colors

**The Four Families Rule.** Node types map to four family colors, used only on the node's left bar and corner symbol:
accounts (bank, deposit, savings, cash) `bank` blue · income `income` green · expense `expense` red · investment `attention` violet. Account and investment fills stay neutral (`surface-elevated`). The Figma board frame tints income and expense fills with their family color.

**The Accent Is an Action Rule.** `interactive` (#fca311 in dark and contrast) marks actions only: the primary "+", the active scenario tab, selection. Never a node type. _Open: light theme uses navy `#14213d` as `interactive`; confirm with Cid._

**The Neutral Amounts Rule.** Balances are neutral text. Green/red (`positive`/`negative`) only on signed flows (+2400 / −1350).

**The Warning Is Feedback Rule.** `warning` amber only inside feedback components (alerts, states), never on nodes.

## Typography

Noto Sans for UI, Noto Sans Mono with tabular figures (`font-variant-numeric: tabular-nums`) for every amount, rate and edge label. Token sizes: `font-sm` 12px, `font-md` 14px. Node type labels are uppercase, tracked .05em.

## Layout

Full-window canvas with a dotted background (`canvas-dot`) covering the whole viewport at any zoom. Floating chrome: header on top, vertical toolbar on the left, map controls bottom-right, "Simula" bottom-center, Elementi panel on the left. Below 50% zoom, secondary labels and captions are hidden. Below 1024 CSS pixels a full-screen notice asks for a wider window. The scenario stays in memory across that threshold.

## Elevation & Depth

Flat by default. **Zero shadows on canvas and nodes.** Selection is an outline, not a shadow. _Open: floating chrome (header, panel, toolbar, dialogs) still uses `--overlay-shadow`; whether "zero shadows" extends to chrome is to decide with Cid._

## Shapes

- Nodes: fixed radius 8 (`radius-md`) for every type; type is never told by radius.
- Text buttons, tabs, inputs: 4 (`radius-sm`).
- Icon-only buttons: circular (`--radius-full`, 50%). Min 32px, 44px for touch areas (toolbar, map controls). Toolbar groups stay pill-shaped.
- `--radius-full` lives in CSS only until the token schema is extended (follow-up on BIT-198).
- _Open: `radius-lg` is 48 in the JSON, so dialogs render as pills; the agreed dialog radius was 16._

## Components

- **Node:** neutral fill, 1px `border-strong`, 4px left bar in the family color, 14px corner symbol. Symbols: bank filled square · deposit empty square + dashed bar · savings circle · cash pill + dotted border · investment diamond + dashed bar · income up triangle · expense down triangle.
- **Selection vs focus:** selected = 2px accent outline + handles; keyboard focus = separate `focus` ring offset 2px, no handles; both can show together.
- **Edges:** `connection` color, one arrowhead in the flow direction; outgoing edges leave from right or bottom ports; mono labels with a canvas halo.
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
- **Don't** distinguish types by radius or by colored backgrounds.
- **Don't** hardcode hex values in `public/styles.css`.
