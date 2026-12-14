---
id: ETH-300
title: Earn and bank Chart Fragments
type: feature
status: idea
priority: P2
milestone: M5.6
epic: town-meta
size: M
depends_on: [ETH-292, ETH-230, ETH-166]
created: 2026-12-14
updated: 2026-12-14
---

## Summary
Add Chart Fragments, the Cartographer's currency. They come only from reaching the deep Underfold strata and from claiming bonus sections in either dungeon (ETH-292).

## Why
Let players earn their first chart on a deep Underfold expedition, before any chart is owned.

## Acceptance criteria
- [ ] The deep-Underfold source (from the stratum agreed in ETH-292) pays before any chart is owned. Shallow Underfold floors and ordinary Old Delve floors pay nothing.
- [ ] Support a guaranteed positive award when claiming any bonus section in either dungeon. Prevent duplicate awards on revisits or reloads.
- [ ] Surface at-risk, lost, banked and spent amounts in the HUD, summary, tooltips and a Codex entry for the currency. Check victory, retreat, wipe and Omens.
- [ ] Lost Charts (ETH-292): a seeded chance drop from the Underfold stratum mini-bosses, never one the guild already owns, at most 2 per run (tunable). They are recorded when found, banked on a victory or a retreat and lost on a wipe. Show them in the run summary and the Codex.
- [ ] Tests: a fixed seed where a mini-boss drops its Lost Chart and one where it doesn't; an owned chart never drops; the third find in a run is blocked by the cap; banked on retreat, lost on a wipe.
- [ ] Migrate existing balances and test deterministic settlement across restarts. Keep general economy tuning outside this item.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: renamed to Chart Fragments, sources limited to the deep Underfold and bonus sections, moved to M5.6, depends on ETH-166.
- 2026-12-14: Added Lost Charts, the named one-time pieces (Nate), to this item.
