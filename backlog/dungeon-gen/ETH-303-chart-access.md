---
id: ETH-303
title: Seal bonus sections behind gates that charts open
type: feature
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-116, ETH-302]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Build the gate of a bonus section: sealed or open, what it blocks, and what the player learns about it. How the party decides to go in is ETH-376.

## Why
A sealed gate the party finds is the reason to seek the Cartographer. It has to be readable, and it must leak nothing about what is behind it.

## Acceptance criteria
- [ ] Show discovered entrances and their required chart. Sealed areas block travel, sight, targeting and aggro. Keep them out of exploration, surge placement and accessible-area turn budgets.
- [ ] Build the gate mechanism here: sealed and open states, the chart check, tooltip and Codex entry. **Every section type has its own themed gate** (Nate, 2026-12-14), never a shared one: each section item supplies its gate's look, name and text, and gates are never told apart by color alone.
- [ ] The return surge can spawn in any area the party can reach, opened sections included, never in a sealed one.
- [ ] With the matching chart, the gate opens when a party member steps up to it, stays open for the run and always leaves a way out. Until ETH-376, only a possessed adventurer opens gates: the AI neither opens one nor explores an opened section.
- [ ] Nothing reveals an unfound section: the snapshot, map size, sounds, log and AI are the same with and without one (extends ETH-302's two-seeds test).
- [ ] When the gate opens, join the stored section to the floor with ETH-302's `joinSection`. The map grows then, not when a sealed gate is found (Nate, 2026-12-22). Check that the map camera and any open targeting survive the resize.
- [ ] Every interaction is an ETH-116 encounter. One reward claim per section, deterministic.
- [ ] Test locked and unlocked gates on the same seed, including return visits and a mid-run reload.
- [ ] Owned charts are read when a run starts (the `RunConfig` field from ETH-302), Rematch included, so buying one mid-run changes nothing in that run.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; built on ETH-116; stance decides entry; surge uses opened sections; gate look decided here.
- 2026-12-14: Nate: gates match the theme of the section they lead to.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: split. This item keeps the gate; the party's behavior moved to ETH-376. No longer depends on ETH-301: both use the `RunConfig` field ETH-302 adds. Planned for Wave 12.
- 2026-12-22: From the Wave 11 planning: ETH-302 stores a sealed section beside the floor, so this item places the gate on the stored gate tile and joins the section when it opens.
