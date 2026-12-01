# Board Microanimations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add restrained entrance feedback for newly created board nodes and SVG connections.

**Architecture:** Mark new entity IDs immediately before the synchronous board commit/render, consume each marker in the matching render pass, and discard markers when validation rejects the commit. Use CSS keyframes for the node and a normalized SVG stroke dash for the new connection; existing entities and later renders remain static.

**Tech Stack:** Vanilla JavaScript modules, CSS keyframes, inline SVG, existing Node test/lint scripts, browser Playwright verification.

**Spec:** [2026-12-01-board-microanimations-design.md](../specs/2026-12-01-board-microanimations-design.md)

## Global Constraints

- Add no animation dependency.
- Animate only the newly created node and/or connection, never existing entities on later renders.
- With `prefers-reduced-motion`, show elements in their final state without entrance animation.
- Do not animate panels, balances, or unrelated interactions in this change.
- Preserve existing uncommitted changes to `package.json` and `package-lock.json`.

## Review Focus

- **Existing entities on subsequent renders:** only new IDs may receive entrance classes; verify a later render does not replay either effect.
- **Node created with an origin:** the new node and its automatically created connection both receive their one-time entrance effect.
- **Connection through drag/pointer flow:** only the newly committed SVG path draws in; existing paths remain unchanged.
- **Connection through keyboard selection:** the new connection animates once and retains the current focus behavior.
- **Reduced-motion preference:** neither entrance animation runs while the preference is active, and all elements remain visible.

---

### Task 1: Animate newly created board entities once

**Files:**
- Create: `public/board-motion.js` — one-shot markers for pending node and transfer effects.
- Create: `test/board-motion.test.js` — marker consumption and cleanup tests.
- Modify: `public/app.js` — marker integration with entity creation flows, `drawEdges()`, and `renderBoard()`.
- Modify: `public/styles.css` — node/path keyframes and reduced-motion behavior.
- Modify: `index.html` — cache-busting versions for changed assets.
- Modify: `server.js` and `scripts/build.js` — serve/copy the new browser module.

**Interfaces:**
- Consumes: the existing synchronous `commit()` → `render()` flow and existing `board.nodes` / `board.transfers` IDs; `createBoardMotionMarkers()` from `public/board-motion.js`.
- Produces: one-shot CSS classes `.board-node--entering` and `.board-edge--entering`; the SVG path uses normalized `pathLength="1"` while animating.

- [x] **Step 1: Write tests for one-shot animation markers**

  In `test/board-motion.test.js`, test that `createBoardMotionMarkers()` can mark node and transfer IDs, each marker is consumed exactly once, unmarked IDs are not consumed, and `clear()` removes rejected IDs.

- [x] **Step 2: Run the focused test and confirm it fails**

  Run `node --test test/board-motion.test.js`.
  Expected: FAIL because the marker module/export is not implemented.

- [x] **Step 3: Implement the marker helper**

  Implement `createBoardMotionMarkers()` in `public/board-motion.js` with `mark({ nodes = [], transfers = [] })`, `consumeNode(id)`, `consumeTransfer(id)`, and `clear({ nodes = [], transfers = [] })`. Make each consume operation delete and report whether that ID was pending.

- [x] **Step 4: Run the focused test and confirm it passes**

  Run `node --test test/board-motion.test.js`.
  Expected: all marker tests pass.

- [x] **Step 5: Wire one-shot markers into creation and render flows**

  In `public/app.js`, import the helper and mark IDs before calling `commit()` in the new-node form, pointer connection flow, and keyboard connection flow. Include the generated transfer when a node is created from an origin, and clear the relevant IDs if `commit()` returns false. In `renderBoard()`, add `.board-node--entering` only when `consumeNode(id)` succeeds. In `drawEdges()`, add `.board-edge--entering` and `pathLength="1"` only to the stroke for a transfer whose marker is consumed. Do not mark entities during undo, restore, scenario changes, simulation updates, or ordinary renders.

- [x] **Step 6: Add restrained CSS effects**

  Add a short opacity/scale/vertical entrance for `.board-node--entering` and a stroke-dash reveal for `.board-edge--entering`. Under `prefers-reduced-motion: reduce`, disable both effects so the final state is immediately visible. Keep effects scoped to these classes.

- [x] **Step 7: Register the new module for local and production serving**

  Add `public/board-motion.js` to the resource map in `server.js` and the copied asset list in `scripts/build.js`. Update the cache-busting query values in `index.html` for the changed app and stylesheet, and in the `app.js` import for `board-motion.js`.

- [x] **Step 8: Run automated checks and verify the production build**

  Run `npm test`, `npm run lint`, and `npm run build`.
  Expected: all tests and lint pass, the build completes with `public/board-motion.js` in `dist/public/`, and no package manifest changes are introduced.

- [x] **Step 9: Verify the exact UI behavior in a desktop browser**

  At a viewport at least 1024px wide, verify: creating a standalone node animates it once; creating a node from an origin animates the node and generated connection once; adding a connection by pointer and keyboard animates only that connection; a later render does not replay effects; and emulated reduced motion suppresses both effects. Confirm focus and dragging still work.
