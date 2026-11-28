# Design QA

## Board design and verification

The desktop references show a dark dotted canvas, large account cards, compact flow nodes, curved connections, side panels and a floating toolbar. The recorded review covered desktop at 1440 × 900 and mobile at 390 × 844.

- Account, deposit, investment and savings cards show a name, available balance and return. Income and expense nodes show signed amounts.
- Connections make the incoming and outgoing ends distinguishable. Drag a port to connect nodes. Nodes snap to the grid when moved. Double-click a node or a selectable arrow to edit it.
- Pan, zoom, fit to view, simulation and mobile panels worked in the review. The build, lint checks, engine tests and Chromium smoke test passed.

## Design refinements

The review strengthened the hierarchy of labels and figures on financial cards and reduced the visual weight of the side panels. Hover, focus and selection used a consistent acid-green accent. The toolbar, zoom controls, dialogs and contextual editor shared the same surface treatment. Density and contrast passed review at both viewport sizes.

## Release notes

### v3.3.0

- Noto Sans is used for text and Noto Sans Mono for amounts, percentages and tabular values.
- Each arrow shows one absolute amount. Its head indicates direction.
- Components use a 4 px corner radius, with circular indicators retaining their shape.
- Positive and negative balances retain their signs and use accessible semantic colors.
- The board boundary is visible against the surrounding area. Short transitions respect `prefers-reduced-motion`.

### v3.2.1

Income nodes use a deep green surface, a mid-green border and light text. Expense nodes use the equivalent red palette. Both treatments maintain high text contrast. Board zoom uses browser layout zoom. Camera coordinates round to whole pixels to keep text and borders sharp.

### v3.2.0

The Framer and Figma references informed the neutral black canvas, graphite panels and blue accent. The application chrome was reduced to 48 px, with denser panels and smaller corner radii. Decorative green effects were removed and shadows reduced. Nodes and connections retained their financial type colors. Focus, selection, dialogs and floating controls adopted consistent styling.
