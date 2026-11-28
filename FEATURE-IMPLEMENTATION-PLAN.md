# Cashflow Studio feature plan

The plan recorded on November 24, 2026 guides Linear milestones, product decisions and implementation. Use it to keep features compatible with the same data model.

## Implementation principles

1. Keep the board as the primary interface.
2. Preserve pan, zoom, grid snapping, connections, quick editing and simulation.
3. Use a single time model for amounts, frequencies and dates.
4. Build shared foundations before dependent features.
5. Cover every financial engine change with unit tests.
6. Check canvas interactions on desktop and mobile.
7. The November 28 decision for BIT-198 starts the React and Mantine migration with shared tokens and the catalog in `ui-lab/`. Review React Bits licensing, accessibility and performance before adopting effects. Reuse components, preserve the financial engine and validate the foundations before migrating screens.

## Effort estimates

**Low** covers an isolated, low-risk change without a data migration. **Medium** spans components or extends the data model slightly. **High** changes architecture, persistence or the financial model and requires a product decision first.

## Milestone 1 — Polish and quick wins

These items can be scheduled independently.

### Check Noto Sans and board sharpness — Low

Compare text legibility with the existing font at 75% zoom. Completed in v3.3.0 with Noto Sans for text and Noto Sans Mono for values.

### Simplify transfer labels — Low

Show one absolute amount per connection, omit the sign and use the arrowhead to communicate direction. Preserve currency and frequency where relevant. Completed in v3.3.0.

### Standardize corner radii — Low

The v3.3.0 release applied a maximum radius of 4 px to nodes, panels, buttons, inputs, dialogs, popovers, toolbars and empty states, with an exception for circular indicators. The subsequent BIT-198 Phase 1 catalog follows the 4/8/12/16/full scale in specification 0.2.1. [Catalog and validation](ui-lab/README.md)

### Distinguish positive and negative amounts — Low

Use accessible green for positive amounts, red for negative amounts and a neutral color for zero. Keep numeric signs visible. Apply the rule to financial nodes outside the duotone styles and to relevant summaries. Completed in v3.3.0.

### Show the board boundary — Low

Distinguish the border and outer area while preserving the grid, pan and zoom. The visual change shipped in v3.3.0. Enforcing the boundary is a separate Medium item.

### Smooth out interactions — Low / Medium

Use short transitions of 120 to 180 ms for selection, panel opening, dragging and toolbar interactions. Prefer transform and opacity, respect `prefers-reduced-motion` and use the React catalog’s motion tokens. Decorative effects alone do not justify migration. The first iteration shipped in v3.3.0.

## Milestone 2 — Flow model v2

The time model supports recurring and one-time expenses, projections and scenarios.

### Introduce a shared time model — Medium / High

Represent each flow with `amount`, `frequency`, `startMonth`, optional `endMonth` and optional `occurrences`. Start with monthly, annual, one-time and every-N-months frequencies. Convert events to monthly movements while retaining the user’s original amount.

**Open decision:** Should an annual salary be spread across twelve payments or credited in specific months? Support both in the model even if the first release exposes one option.

Acceptance requires tests for every frequency, deterministic monetary rounding, compatibility with existing saves or a migration, and consistent projections over at least 24 months.

### Schedule a one-time expense — Medium

Depends on the shared time model. Let the user choose the debit month with a month picker. Apply the expense exactly once in a simulation.

### Split an expense — Low / Medium

Store `totalAmount`, `participantCount` and `personalShare`. Calculate the personal share and use it in the individual’s flow. Show the total, participant count and applied share on the card.

## Milestone 3 — Canvas interactions v2

### Select and move multiple nodes — Medium

Support Shift-click and rectangle selection, show selection on every affected node, preserve relative positions during group drag and snap the group to the grid. Esc clears the selection. Undo and redo must treat a group move as one operation.

### Connect by dragging a node onto another — Medium

Highlight valid targets during drag and create the connection on release. Prevent self-connections, duplicates and accidental links during repositioning. Choose a gesture, time threshold or modifier key to distinguish the two actions.

### Create a node by dropping an arrow on empty space — Medium

Keep the source, direction and drop coordinates. Open the node-type picker near the drop point and connect the new node automatically. Cancellation must leave no partial connection.

### Reconnect an arrow endpoint — High

Dragging the first half changes the source. Dragging the second half changes the destination. Preview the connection and indicate valid targets. Preserve the amount, frequency and metadata, and support undo and redo.

### Keep elements inside the board — Medium

Enforce bounds during individual and group drags, creation, auto-layout and restoration of saved data.

## Milestone 4 — Information architecture

### Group the left panel by account — Medium

Give each main account an accordion listing connected income and expenses. Provide sections for unconnected items and shared nodes. Identify repeated references to the same node.

### Add providers to nodes — Medium

Start with a provider name, category and locally generated initials or avatar in a compact card layout. A later phase can cover logo lookup, caching and fallbacks after checking the source’s licensing, availability and privacy practices.

## Milestone 5 — Scenario planning

### Show simulations on the canvas — High

Use month pickers for start and end months. Provide an action to simulate another period for comparison. Preserve the current scenario’s data and distinguish current values from projections. Decide between node overlays, temporary visual copies and a canvas timeline.

### Support multiple scenarios — High

Support creation, duplication, renaming, confirmed deletion, switching and comparison of two scenarios. Store boards and simulations separately.

### Explore linked scenarios — Discovery / High

Define the relationship before implementation. Possibilities include derivation from another scenario, a transition over time, inherited changes, a comparison or an event dependency. Record the decision with examples and expected behavior.

## Milestone 6 — Product research

### Estimate Italian take-home pay — Discovery / High

Define supported employment arrangements, contributions, taxes, deductions, regional and municipal surtaxes, thirteenth and fourteenth salary payments, the tax year and the update policy. Define the disclaimer and accuracy limits. Present the first version as an estimate supported by verifiable regulatory sources.

## Suggested sequence

1. Independent quick wins.
2. Shared time model.
3. Frequencies, one-time expenses and expense splitting.
4. Multiple selection and canvas interactions.
5. Time-based simulation on the canvas.
6. Multiple scenarios.
7. Discovery for linked scenarios and gross-to-net pay.

## Product discussion for November 27, 2026

Decide how to allocate annual amounts, distinguish connection gestures, represent simulations on the canvas, structure and compare scenarios, and define a linked scenario. Agree on the scope of Italian net-pay estimates and the source and handling of provider logos.

## Linear issue structure

Create the milestones above in the Cashflow Studio project. Give each feature its own issue with an outcome-oriented title, description and rationale, effort (Low, Medium, High or Discovery), explicit dependencies, verifiable acceptance criteria and required tests. Start in Backlog and link the GitHub issue or pull request when development starts. Track financial engine changes, canvas interactions and styling separately.

## Definition of done

A feature meets its acceptance criteria, passes lint, build and tests, and includes unit tests for new calculations. Verify interactions in the browser and check for desktop and mobile regressions. Update the README or other documentation as needed, and link and update the Linear and GitHub records.
