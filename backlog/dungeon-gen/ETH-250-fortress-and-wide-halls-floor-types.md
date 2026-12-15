---
id: ETH-250
title: Fortress and wide halls floor types
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: S
depends_on: [ETH-006, ETH-229]
created: 2026-12-10
updated: 2026-12-14
---

## Summary
Add `floor.fortress` (88x44), `floor.fortress_vast` (112x56) and `floor.halls_wide` (96x48), mostly data on the existing GenStep pipeline.

## Why
`CLAUDE.md` section 6. Design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10). Used by the Ash Kilns, the Hollow Court and the Salt Catacombs.

## Acceptance criteria
- [x] Fortress: many small rooms (3x3 to 6x5) packed tight with thick walls, short corridors and a door on nearly every mouth (90%, mostly closed), an optional central keep holding the stairs; the room cap raised if needed. Wide halls: the halls steps with 22 rooms and extra caches along the corridors (burial niches).
- [x] Knobs as data: room count and size range, wall thickness, door chance and closed share, keep on or off, cache count.
- [x] Always connected; exploration, doors and stuck detection work (smoke run per type shows no new stuck or turn-cap runs); group engagement still behaves in small rooms.
- [x] Sim tests on fixed seeds; the Old Delve is unchanged (T0).

## Notes
- Page label "232c".

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Started in M5.5 Wave 2 on `m55-wave-2`, lane B, with ETH-249 in lane A; branch `eth-250-fortress-wide-halls`, worktree `.claude/worktrees/eth-250`. Spec drafted below for Nate's review.
- 2026-12-14: Nate approved all four recommendations in the spec's Questions: (1) a new unguarded `gen.niches` step, one item each, 6 on wide halls; (2) 22 rooms on wide halls, `attempts` raised so it places reliably (and the design page's "20 rooms" corrected to 22 in `docs/design/m55-deep.html`, so the page matches the repo; Nate republishes the artifact after the wave merges); (3) a plain central keep hall (14x8, vast 18x10) holding the down stairs; (4) gap 2, try gap 1 in the first smoke run and switch only if placement or door share is poor.
- 2026-12-14: Built Phase 2 (code commit bf9e496, test and docs follow-up after it). Deviations from the spec: `gen.niches` runs after `gen.monsters` and `gen.caches` (a patrol spawned in a niche when it ran before them); the harness flag registers a stratum-less copy of the Old Delve per floor type inside `tools/headless/config.ts` (so worker threads need no setup), and `--floor-type halls` is the baseline; `gen.corridors` is unchanged. Door share on the fortress measured 0.86 of mouths (0.87 vast; gap 1 gave the same, so gap 2 stays), with 0.89 to 0.91 of doors closed; wide halls keep the halls' 0.69 at chance 0.7. 22, 27 and 41 rooms placed on all 30 measured seeds. T0: 20 seeds vs `m55-wave-2`, 0 state-hash diffs. Smoke (20 seeds, party 1, fresh, `--floor-type`; the run cap is scaled by area as for the Underfold, since the default 6000 turns ends a long-floor run early and 17 of 20 fortress runs hit it): halls baseline 20/20 victories, 9 seeds with stuck detection (11 firings), 327 turns per floor, 0 cap runs; fortress (cap 12000) 19 victories and 1 wipe (poison), 4 seeds stuck, 593 per floor (max 851 against a floor cap of 1900), 0 cap runs; fortress_vast (cap 18500) 20 victories, 5 seeds stuck, 894 per floor (max 1263 against 3100), 0 cap runs; halls_wide (cap 13500) 20 victories, 7 seeds stuck, 600 per floor (max 823 against 2300), 0 cap runs. No new stuck or cap behavior: stuck seeds are no more than the halls baseline's.
- 2026-12-14: Pending review. Opus reviewed bf9e496 and d44a1a6 and approved: the diff meets the spec, and his `npm run check` passed apart from the load-sensitive files (headless, runSummary, workerHost, soak), which pass alone on a quiet machine (55/55). Accepted: a door share of 0.86 to 0.87 of mouths with `gen.corridors` untouched is acceptable for "a door on nearly every mouth". PR opened against `m55-wave-2`. Peer-review priority: Low.
- 2026-12-14: Done. PR #261 merged into `m55-wave-2` (a0b2258) on Nate's go-ahead, with no peer review (Low priority). Worktree removed. `docs/design/m55-deep.html` changed (wide halls 22 rooms): republish the artifact after the wave merges to `main`.

## Spec

### Player-visible behavior
Three floor types exist and nothing uses them yet: `floor.fortress` (88x44), `floor.fortress_vast` (112x56) and `floor.halls_wide` (96x48). The Ash Kilns (ETH-139), the Hollow Court (ETH-253) and the Salt Catacombs (ETH-140) will name them as their `floorType`. Until then they show only in tests and the harness. The Old Delve and the Underfold's placeholder floors do not change.
- **Fortress:** 26 (vast: 40) small rooms (3x3 to 6x5) split by thick walls and joined by short passages. About 90% of room mouths hold a door, and 90% of those start closed. A central keep, one big hall, holds the down stairs, so the party fights through the cells to reach it. Up stairs are in an outer cell.
- **Wide halls:** the Hewn Halls with 22 rooms on 96x48, plus a few "burial niches": small unguarded alcoves off the corridors, each with one item.

### Scope
In: the three floor-type defs; a `gen.keep` step (central big room, placed first); a `keep` option on `gen.stairs` (down stairs in room 0 when set); a `gen.niches` step; Codex text for the floor types if the Codex lists them; tests; a harness flag to force a floor type. Out: new terrain, new monsters, stratum wiring (ETH-139, 140, 253), difficulty tuning (the ETH-166 capstone).

### Data knobs and where they live
All in `src/content/floors.ts` as step params unless noted.

| Knob | Where | Fortress / vast | Wide halls |
|---|---|---|---|
| Room count | `gen.rooms.maxRooms` (cap 200, so no raise needed) and `attempts` | 26 / 40 | 22 (the design table says 20, see Question 2) |
| Room size range | `gen.rooms.minWidth..maxHeight` | 3x3 to 6x5 | 4x3 to 12x7, as `floor.halls` |
| Wall thickness | `gen.rooms.gap` (existing, min 1) | 2 (Question 4) | 2 |
| Door chance, open share | `gen.doors.chance`, `openChance` | 0.9, 0.1 | 0.7, 0.25 as `floor.halls` |
| Keep on or off | `gen.keep` in the step list, plus `gen.stairs.keep` (0 or 1) | on | off |
| Keep size | `gen.keep.width` / `height` | 14x8 / 18x10 | n/a |
| Cache count | `gen.caches` is the seeded artifact cache (at most one per floor) and stays as it is. The extras are `gen.niches.count` | 0 | 6 |

Corridor `extraChance` stays at 0.15 (loops), so the keep gets two or three ways in. Loot counts scale with area like the Underfold placeholder halls.

### GenSteps: new and reused
Reused unchanged: `gen.rooms`, `gen.corridors`, `gen.doors`, `gen.fountains`, `gen.loot`, `gen.monsters`, `gen.caches`. New: `gen.keep` (carves one room at the floor's center and pushes it as `draft.rooms[0]`, so `gen.rooms` keeps its gap from it) and `gen.niches` (carves 1x1 or 1x2 dead-end alcoves into the wall beside a corridor tile and places one item in each from the floor's loot stream). Changed: `gen.stairs` gets `keep` (default 0, so every existing floor type is untouched).

### Connectivity guarantees
`gen.corridors` joins all rooms, the keep included, in a minimum spanning tree, so the floor is connected before doors. Doors only go on one-tile mouths and can be walked through, so they cannot cut a route. `gen.niches` only adds dead ends off existing floor. A test per type over 50 seeds asserts one connected floor component, the two stairs reachable from each other, and the down stairs inside the keep when it is on.

### Edge cases
- **Corridors cut through cells.** `gen.corridors` draws L-shaped passages between room centers. On a packed floor they cross other rooms, which leaves fewer clean one-tile mouths for `gen.doors`, so the 90% could land well under 90% of passages. I will measure the door share per seed. If it is under about 80%, the cheapest fix is a larger gap, then a `nearestOnly` option on `gen.corridors` (that would touch a shared step and raise review priority, so I would ask first).
- **Stairs in and out of the keep.** Up stairs go in a random non-keep room, down stairs in the keep. `gen.stairs` with `keep: 1` throws a clear error if room 0 does not exist. The keep is central and the up stairs are in a cell, so they are far apart in walking distance.
- **Closed doors and the AI.** Doors open as the party walks into them. With about 80% of mouths closed, door-opening adds turns. `floorTurnCap` scales by area (1900 at 88x44, 3100 at 112x56). If the smoke run shows turn-cap runs, tune knobs first and the cap last.
- **Small rooms and group engagement.** A 3x3 room has 9 tiles. `populateRoomSquad` places squads by threat budget, so a squad may not fit a small room. Test that no placement throws and every squad member lies inside its room. With 26 rooms `targetOccupiedRoomCount` has a bigger pool, so more cells are occupied at the same total budget, which is the intended "fights in small rooms" feel.
- **Room cap.** `gen.rooms.maxRooms` allows 200: no raise. `attempts` has to go up (about 1500) because packed placement rejects many tries, and I will check generation time stays small.
- **Cache room.** `gen.caches` skips rooms with stairs, so the keep never holds the artifact cache.

### Affected files
`src/content/floors.ts` (3 defs), `src/sim/gen/steps.ts` (`keep` option on `gen.stairs`), new `src/sim/gen/keep.ts` and `src/sim/gen/niches.ts` registered where the other steps are, `tools/headless/args.ts` and `runOptions.ts` (a `--floor-type ID` flag), a new `test/sim/gen.fortress.test.ts`, `docs/ARCHITECTURE.md` step list, this item and `backlog/INDEX.md`. `docs/design/m55-deep.html` only if a decision changes.

### Save impact
None expected. Floors are generated from the seed and floor type id when first entered, with no new saved fields or terrain codes. If niches turn out to need a new feature kind, I stop and ask before any `STATE_VERSION` bump (current 58).

### Tests
Fixed-seed sim tests: each type is connected with reachable stairs; fortress room count and sizes in bounds; door share and closed share within tolerance; keep holds the down stairs and the up stairs are outside; niches are dead ends next to a corridor and their count is right; no squad member outside its room; `validateGame` accepts the defs; same seed gives the same floor; `floor.halls` output is identical before and after the `gen.stairs` change.

### Proving T0 and the smoke run
- **T0:** `npm run sim -- --seeds 20 --compare m55-wave-2`, expecting 0 state hash diffs, since no dungeon names the new types and `gen.stairs` defaults to `keep: 0`. The hashes and commit go in the Log.
- **Smoke per type:** no dungeon uses these types, so I add a harness-only flag `--floor-type ID` (resolved like `--dungeon`) that overrides the floor type of every floor in the run. Three smoke runs of 20 seeds each (`floor.fortress`, `floor.fortress_vast`, `floor.halls_wide`) with a turn cap scaled by area as for the Underfold, against a `floor.halls` baseline on the same seeds. I report win rate, depth, stuck runs, turn-cap runs and mean turns per floor. The flag lives in the tools only, so it adds no sim path.

### Peer-review priority
Low, as planned (floor-type data plus two small local steps, identical T0). It rises to Medium if `gen.corridors` has to change; I will flag that before doing it.

## Questions
1. **How do the extra caches ("burial niches") work?** The existing `gen.caches` is the seeded artifact cache: one per floor, guarded by a squad, tied to the run seed.
   - (a) New `gen.niches`: unguarded alcoves off corridors, each holding one ordinary loot item.
   - (b) Give `gen.caches` a `count` and place extra guarded, non-artifact caches. Reuses guard code but changes a step the Old Delve runs, so T0 is at risk.
   - (c) No niches: just more `gen.loot` items.
   - Recommendation: (a). It delivers the burial-niche feel, touches no existing step and leaves the one-artifact-per-floor rule alone.
2. **Wide halls room count: 20 or 22?** The design page's size table says 20 rooms, its floor-type table and the item say 22.
   - (a) 22. (b) 20.
   - Recommendation: (a) 22, with enough `attempts` to reach it reliably. The item text is the more recent statement.
3. **Keep shape.**
   - (a) A plain central rectangle (14x8, vast 18x10), placed first, with the down stairs inside.
   - (b) The same, ringed by its own wall with one to three gates.
   - (c) No keep: random stairs as in the halls.
   - Recommendation: (a). The thick walls and the doors already make it an objective worth fighting to; a gated ring is a pitch below.
4. **Wall thickness (`gen.rooms.gap`).**
   - (a) 1: single shared walls, densest, the most mouths.
   - (b) 2: the halls default; visibly thicker, fewer rooms fit.
   - (c) 3: very thick, 26 rooms may not fit in 88x44.
   - Recommendation: (b), the lowest-risk fit for 26 small rooms in 3,872 tiles. I will try (a) in the first smoke run and switch only if (b) fails to place the rooms or the door share is poor.

### Thematic ideas (pitches, not scope)
- **Gated keep:** the keep's ring has one iron gate that opens when a lever or a key item from a cell is used, giving the Ash Kilns a "find the foreman's key" beat.
- **Wards:** cluster 3 or 4 cells around a shared antechamber so the Hollow Court reads as sealed wards rather than uniform cells.
- **Niche epitaphs:** a one-line inscription in the log on first sighting of a burial niche, tying the Catacombs to the Lineage graveyard tone.
- **Arrow slits:** some fortress walls let a ranged monster shoot through a closed door (a new mechanic, so a later item).
