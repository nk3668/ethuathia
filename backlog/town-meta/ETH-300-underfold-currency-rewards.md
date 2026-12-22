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
updated: 2026-12-22
---

## Summary
Add Chart Fragments, the Cartographer's currency. They come from the deep Underfold strata, its relic, bonus sections in either dungeon and mini-bosses whose Lost Chart is owned. The amounts are in ETH-292, "Settled rules".

## Why
Let players earn their first chart on a deep Underfold expedition, before any chart is owned.

## Acceptance criteria
- [ ] The deep-Underfold source pays 4, 6, 8 and 12 on the first arrival each run in strata 4 to 7, and 15 for the relic brought home, before any chart is owned. Shallow arrivals and ordinary Old Delve floors pay nothing.
- [ ] Add a Chart Fragment outcome to ETH-116's encounter outcomes, for the bonus sections' guaranteed awards in either dungeon. Prevent duplicate awards on revisits or reloads.
- [ ] Surface at-risk, lost, banked and spent amounts in the HUD, summary, tooltips and a Codex entry for the currency. Check victory, retreat, wipe and Omens.
- [ ] Lost Charts (ETH-292): a 50% drop from the Underfold stratum mini-bosses, rolled from a stream of its own, never one the guild already owns, at most 2 per run (both tunable). A mini-boss whose chart was owned when the run began pays 2 Fragments instead. The Sump Matron and the Tidemarshal drop a spare of any chart the guild still lacks (ETH-292), or 2 Fragments when there is none. They are recorded when found, banked on a victory or a retreat and lost on a wipe. Show them in the run summary and the Codex.
- [ ] Tests: a fixed seed where a mini-boss drops its Lost Chart and one where it doesn't; an owned chart never drops and pays 2 Fragments; owning a chart changes no other roll; a spare is never a chart already owned or found this run; the third find in a run is blocked by the cap; banked on retreat, lost on a wipe.
- [ ] Migrate existing balances and test deterministic settlement across restarts. Keep general economy tuning outside this item.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: renamed to Chart Fragments, sources limited to the deep Underfold and bonus sections, moved to M5.6, depends on ETH-166.
- 2026-12-14: Added Lost Charts, the named one-time pieces (Nate), to this item.
- 2026-12-22: Criteria tightened to the rules Nate settled in ETH-292.
- 2026-12-22: M5.6 replan with Nate: planned for Wave 11 with ETH-302. ETH-311 and ETH-312 now propose Lost Charts for the Sump Matron and the Tidemarshal. If Nate approves them before this is built, keep the spare rule only until those types ship.
