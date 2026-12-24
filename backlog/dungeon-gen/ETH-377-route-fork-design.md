---
id: ETH-377
title: Design route forks and the changes they need in the sim
type: spike
status: done
priority: P2
milestone: M5.7
epic: dungeon-gen
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-24
---

## Summary
Agree what a route fork is before anyone builds one: its layout, what each branch offers, how the party picks, and what has to change in the sim.

## Why
ETH-297 was sized M, but no fork design is agreed and the sim is built around a straight line of floors. See `docs/GAME-DESIGN.md` §6, "Floor variety and routing".

## Acceptance criteria
- [x] **Deliverable: a design page** for Nate's approval, published as an artifact and committed to `docs/design/` with its README row.
- [x] Settle where forks appear in each dungeon, how long a branch is, where the branches rejoin, and how strata, mini-bosses, contracts and bonus sections sit on them.
- [x] Give each branch a distinct risk and reward, and say what the player and the party know at the fork.
- [x] Settle the way home: which branch the party climbs, and how the return surge, respawns and "deepest floor" treat a branch never visited.
- [x] List every straight-line assumption in the code and the change each needs, starting from the Notes.
- [x] Resize ETH-297 and ETH-298, split them if needed, and plan the M5.7 waves.

## Notes
Straight-line assumptions found on 2026-12-22 (not a full list):
- `dungeonDepth` (`src/sim/floors/dungeon.ts`) counts the graph's nodes, so a second branch would make the dungeon look deeper.
- `floorIdAt(depth)` gives one floor per depth. Contracts and objectives (`src/sim/quests/`) use it to pick their floor.
- `stairsTarget` always takes the first floor down (`down[0]`).
- The floors domain's validation (`src/sim/floors/index.ts`) rejects any dungeon that isn't a straight line.
- Hand-built floors (`RunConfig.floorTexts`) are looked up by depth.

Already prepared for forks: `FloorNode.down` is a list, and each floor's random stream is keyed by floor id.

## Log
- 2026-12-22: Created in the M5.6 replan (Nate moved route forks to M5.7).
- 2026-12-24: No longer waits for ETH-299, which moved to `later` when M5.6 closed (Nate).
- 2026-12-24: Started by Claude on `eth-377-route-fork-design`. Nate chose: a fork swaps a whole stratum for an alternate one; each branch rolls a different named route type each run; signs always show the type and scouting adds more; the party climbs home only the way it came; three alternates (one in the Old Delve, two in the Underfold), each with a new family and mini-boss; a stratum with an alternate forks in every run.
- 2026-12-24: Drafted the design page, `docs/design/m57-route-forks.html` (https://claude.ai/artifact/722oFaFYiprcHe13XN93Rs). It waits for Nate's approval, with six open decisions listed at the top. It proposes ETH-413 to ETH-417; their files wait for the approval.
- 2026-12-24: Nate approved the design: choosing is final, route risk pays only in loot on the route, all five route types, all three strata, and the stance as the default. Nate also asked for click-to-choose in M5.7 beside the Prepare preference and possession, now ETH-418. Created ETH-413 to ETH-418 and rewrote ETH-297, ETH-298 and ETH-378. Peer-review priority: Low (docs and backlog only).
- 2026-12-24: PR [#399](https://github.com/nk3668/ethuathia/pull/399) opened. Self-review: links, dependencies, index rows and the page match; no findings.
- 2026-12-24: Done. Merged on Nate's go-ahead, without an outside review (Low priority).
