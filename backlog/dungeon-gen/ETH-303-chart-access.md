---
id: ETH-303
title: Let parties discover, enter and skip bonus sections
type: feature
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-116, ETH-301, ETH-302]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Let parties discover, enter and skip bonus sections.

## Why
Give players control over optional detours without making idle parties wait.

## Acceptance criteria
- [ ] Show discovered entrances and their required chart. Sealed areas block travel, sight, targeting and aggro. Keep them out of exploration, surge placement and accessible-area turn budgets.
- [ ] Build the gate mechanism here: sealed and open states, the chart check, tooltip and Codex entry. **Every section type has its own themed gate** (Nate, 2026-12-14), never a shared one: each section item supplies its gate's look, name and text, and gates are never told apart by color alone.
- [ ] The return surge can spawn in any area the party can reach, opened sections included, never in a sealed one.
- [ ] Allow entry with the matching chart and preserve an exit. The party stance decides whether the AI enters (rules in ETH-293). Support possession, explain choices in the trace and honor retreat.
- [ ] Every interaction is an ETH-116 encounter. One reward claim per section, deterministic.
- [ ] Test locked, unlocked and skipped routes on the same seed, including return visits and a mid-run reload.
- [ ] Entry rules: the party considers an open section once the stairs down are known and no enemy is in sight, gathers at the gate and goes in together. *Steady*, *Plunder* and *Reckless* enter all; *Cautious* enters at 70% combined HP or more, and the Elder Grove when anyone is below 70%; *Delve* and *Fall back* enter none.
- [ ] No new detours on the way home, and no going back in after fleeing. When the floor's time limit runs out, the party leaves. An opened section raises that limit by its share of the floor area.
- [ ] Owned charts are read when a run starts, Rematch included, so buying one mid-run changes nothing in that run.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; built on ETH-116; stance decides entry; surge uses opened sections; gate look decided here.
- 2026-12-14: Nate: gates match the theme of the section they lead to.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
