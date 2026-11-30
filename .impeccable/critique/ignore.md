# Critique ignore list

- **side-tab** on `.board-node` (`public/styles.css`, `border-left: 4px solid var(--node-color)`): the family-colored left bar is the agreed node identity (board v2.1, PR #22; BIT-198). Color carries the family only on the bar and the symbol, while the background stays neutral. Not a decorative accent.
- **border-accent-on-rounded** on `.board-node[data-type="source"]::before` and `[data-type="expense"]::before`: CSS-border triangles are the income (up) and expense (down) symbols (board v2.1, PR #22). False positive: they are shapes, not border accents.
