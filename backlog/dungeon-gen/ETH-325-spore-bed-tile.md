---
id: ETH-325
title: Spore beds - a slowing fungal floor tile for the Mycelial Warren
type: feature
status: done
priority: P3
milestone: M6
epic: dungeon-gen
size: S
depends_on: [ETH-046, ETH-138]
created: 2026-12-16
updated: 2026-12-26
---

## Summary
A "spore bed" floor tile in the Mycelial Warren (Underfold stratum 1): soft fungal ground that is slow to cross and makes whoever steps onto it Drowsy for a moment, unless they live there. It makes the page's "the floor gives under your boots" true in play.

## Why
Pitched by the ETH-138 spec agent (Wave 6); Nate liked it (2026-12-16) and wants it grouped with traps in a traps milestone. Terrain the player can plan around fits CLAUDE.md §1 (readable, risk is a choice) and the trap work in ETH-046.

## Acceptance criteria
- [x] A terrain def with its own step cost, glyph and color (not color alone), placed by Warren generation within the spec's rules; the Old Delve is unchanged
- [x] Stepping on from firm ground makes anyone but Fungi and Mossfolk Drowsy for 3 turns, swaps, shoves and pulls included
- [x] Pathing weighs the cost: a short detour wins, and nobody is ever stuck
- [x] Arrivals, surges, wandering, hatching, revival and drops work on a bed as on plain floor
- [x] Hover tooltip, Codex entry and a log line on the first crossing of a run
- [x] With the switch off, runs match the base; saves from before load through a migration
- [x] Sim tests on hand-built maps

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** a slowing, drowsing floor tile in the Mycelial Warren.
- **Player sees:** bed tiles with a tooltip, a Codex entry, and a log line on the first crossing.
- **Out of scope:** beds in other strata or bonus sections, Omens, tuning.

**Behavior**
- **Slow:** a step onto a bed costs 1.5 times a normal step.
- **Drowsy:** stepping on from firm ground gives Drowsy (speed ×0.75) for 3 turns. Moving between bed tiles doesn't renew it. Being swapped, shoved or pulled on counts.
- **Immune:** Fungi and Mossfolk. Everyone else is affected, monsters included.
- **Pathing:** charged 3 per tile, like deep water, so a short detour wins but nobody is ever stuck. Someone fleeing also prefers firm ground.
- **Placement:** the Warren only (Underfold floors 1–3), about 10% of open tiles, in patches of 4–10. Never within 2 tiles of stairs or a gate, or under an item, feature, trap, creature or patrol waypoint. A firm route always joins the stairs.
- **No harm:** no damage, and sight and shots cross it.

**Implementation**
- `src/content/terrain.ts`, `src/sim/state.ts`: `terrain.spore_bed`, code 4, in `TERRAIN_IDS` and `isWalkable`.
- New `src/sim/sporeBeds.ts`: placement and the Drowsy effect. Placement is the last step of `planFloor`, after traps, on its own stream, so nothing already placed moves. Reuse `shortestDryPath` (`gen/dryNetwork.ts`) and the patch growth idea in `gen/flood.ts`.
- `src/sim/coreActions.ts`: `stepCost`. Apply the effect wherever `scorchOnVent` is called (`coreActions.ts`, `pull.ts`, `pushBack.ts`).
- `src/sim/goalMap.ts`: charge beds in both grid builders and flag them in the `water` mask, so flee maps already treat them correctly. Add a passability flag for natives beside `swimmer`.
- **Main risk:** about 60 checks for `=== Terrain.Floor`. Generation-time ones stay. Run-time ones (arrivals, surges, wandering, hatching, revival, drops, `besideTile`) must also accept a bed, through one shared helper.
- `mapReveal.ts`, `floorText.ts` (a map character for tests), `ui/map/scene.ts` (tooltip and look), and a once-per-run log line like `waded`.
- Switch `RunConfig.sporeBeds`, set by Prepare, with harness flag `--no-spore-beds`.

**Tests:** step cost and Drowsy for party, native and other monsters; no renewal inside a patch; swap, shove and pull; short detour taken and long one refused; fleeing; placement rules over many seeds; arrivals, drops and revival on a bed; Old Delve floors unchanged; save and load.

## Notes
- Shares placement and "known hazard" pathing with ETH-046 traps, so build it in the same milestone.

## Log
- 2026-12-16: Created from an ETH-138 spec pitch (Nate approved).
- 2026-12-25: Nate kept traps in M6, so this stays with them. M6 wave 5, beside ETH-030 (Nate approved the wave plan).
- 2026-12-26: Nate approved the spec: a step costs 1.5 times as much and stepping on makes the walker Drowsy for 3 turns; Fungi and Mossfolk are immune.
- 2026-12-26: Started in M6 wave 5 on branch `eth-325`, worktree `.claude/worktrees/eth-325`, into `m6-wave-5`. Peer review: High (movement cost, pathing), once, on the wave PR.
- 2026-12-26: Built (1bc5d9be, 6cb0ed17). Readings of the spec: patches never touch; if no firm route joins the stairs a floor gets no beds; status resistance shortens the Drowsy; steps chosen without a path grid (wandering, backing off) don't avoid beds.
- 2026-12-26: Agent review of 6cb0ed17: the return surge's room finder treated beds as corridor. Fixed in cba72348 with a test on generated Warren floors. My own read of the diff found nothing more.
- 2026-12-26: Checks on cba72348: typecheck and lint pass; 6293 of 6294 tests, the one failure a 20 s timeout in `test/tools/forks.test.ts`, which passes alone (10 of 10). T0 with beds off (20 seeds, version matched) is identical: Underfold on cba72348, Old Delve on 6cb0ed17. With beds on, the Old Delve differs only by the new config key.
- 2026-12-26: For the balance pass (Underfold, 20 solo seeds, before the surge fix): 12 deaths on floors 1-3 with beds and 9 without, no wins either way, 2 runs with stuck reports either way. One of them (seed 8) is a flee that flips between two threats; the beds' path cost sets it off, and it ends by itself.
- 2026-12-26: Done, PR #435 into `m6-wave-5`. The browser check and the peer review happen on the wave PR.
- 2026-12-26: Browser check on the merged wave (c4f12b4a): the purple beds stand out from the floor dots, and the tooltip, first-crossing log line, Drowsy badge and Codex entry are right. Out of sight, beds and floor differ only by the size of the dot.
- 2026-12-26: Codex review of the wave PR #437 (8ac6402e) requested changes. Fixed in 66771706: a monster stepping onto a bed out of sight no longer unlocks Drowsy in the Codex. T0 (20 seeds, both dungeons, features off) is identical before and after the fix.
- 2026-12-26: Nate waived the re-review of the fixes to PR #437 and gave the go-ahead to merge it into `main`.
