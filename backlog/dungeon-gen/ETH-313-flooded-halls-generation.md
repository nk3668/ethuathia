---
id: ETH-313
title: Flooded halls generation - gen.flood and the two flooded floor types
type: feature
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-249]
created: 2026-12-14
updated: 2026-12-15
---

## Summary
Add `gen.flood` and the floors `floor.flooded` (80x40, 15% water) and `floor.flooded_vast` (108x54, 35% water), built on the deep water terrain from ETH-249. Split from ETH-249.

## Why
The Drowned Cisterns (ETH-137) and the Black Fathoms (ETH-252) are flooded floors. Design: `docs/design/m55-deep.html` (approved 2026-12-10).

## Acceptance criteria
- [x] `gen.flood` lays water blobs on hewn halls, keeps **some dry floor in every room**, and guarantees a **dry path always joins the stairs**; no items are placed on water. Knobs as data: room count and size, corridor windiness, water share, blob size, dry floor per room.
- [x] `floor.flooded` and `floor.flooded_vast` defs, always connected; exploration and stuck detection work (smoke run per size shows no new stuck or turn-cap runs).
- [x] Sim tests on fixed seeds; the Old Delve is unchanged (T0).

## Notes
- Page label "232b" (second half).

## Spec

Status: approved by Nate 2026-12-14 (Q1 A, Q2 A, Q3 A, Q4 B); built 2026-12-15 and reviewed (see the Log). Peer-review priority: **High** (a new generation step and connectivity rules that ETH-137 and ETH-252 build on; new RNG draws; placement rules at several sites).

### Player-visible behavior
- Two new floor types exist: **floor.flooded** (80x40, 14 rooms, about 15% of its open tiles water) and **floor.flooded_vast** (108x54, 22 rooms, about 35%). They look like the Hewn Halls (rooms, passages, doors) with ponds and channels of deep water (`≈`) lying over rooms and passages.
- Water slows and never blocks (design page Decision 2, built in ETH-249). Every room keeps some dry floor, and a dry route always joins the stairs up and down, every door, fountain and cache, and every room. The party can walk the whole floor without wading and chooses to wade only when it saves a lot (goal-map cost 3).
- Nothing is placed in water: no loot, fountains, caches, doors, stairs, spawns or party starts.
- Exploration and stuck detection behave as on halls. Water is explored and seen across like floor.
- **The Underfold uses these floors now** (Q4 B, Nate): stratum 2 (the Cisterns) is `floor.flooded` and stratum 6 (the Fathoms) is `floor.flooded_vast`, so Underfold runs meet them in real play. The Old Delve is unchanged. Monsters cannot spawn on water yet (ETH-314 adds swimmers and the water monsters), and the themed ecology, mini-boss and encounters come with ETH-137 and ETH-252, so those two strata are unbalanced until Wave 3. That is accepted. The harness flag still works (`npm run sim -- --floor-type flooded` and `flooded_vast`).

### Scope
In:
- `gen.flood` (new step), a winding-passage step if Q3 says so, the defs `floor.flooded` and `floor.flooded_vast` (in `src/content/floors.ts`), the dry-network helper and its validator, tests, harness smoke runs, and the handoff decisions below.
- One small widening in `reviveEffects.ts` (see the sites table).

Out: the strata's own content (ecology, mini-boss, encounters: ETH-137, ETH-252); making any stratum use these floors is in scope (Q4 B); swimmer monsters and spawning in water (ETH-314); shallow water (pitch only); any change to `gen.corridors`, `gen.rooms`, `gen.doors`, `gen.stairs` or the loot, monster and cache steps; a save change.

### How it fits the code
1. **Pipeline order (floor def).** `gen.rooms`, the passage step, `gen.doors`, `gen.stairs`, **`gen.flood`**, `gen.fountains`, `gen.loot`, `gen.monsters`, `gen.caches`. Flooding runs after the stairs and doors exist (so it can protect them) and before everything that places things. All of those later steps already pick only `=== Terrain.Floor` tiles (ETH-249 spec section 4), so "nothing on water" holds with no change to them, and a test pins it. `gen.flood` throws if it runs with no stairs or no rooms.
2. **`gen.flood` in four phases** (new file `src/sim/gen/flood.ts`, about 250 lines; the dry-network helpers go in `src/sim/gen/dryNetwork.ts` so the validator and the tests share them):
   - **Protect.** Build the **dry network**: start from the up stairs, add a shortest 4-way path (BFS over Floor tiles in `DIRS_4` order, so it is deterministic) to the down stairs, then, rooms in index order, add the shortest path from each room's anchor tile (the open tile nearest its center) to the network built so far. This is a Steiner-like tree, so one dry route links every room. Then protect every feature tile (doors, stairs) and, per room, a **dry patch**: grow from the room's network tiles inside the room until `dryPerRoom` tiles (a count, capped at the room's size) are protected. Protected tiles never become water.
   - **Target.** `water = round(waterShare * openTiles)`, where open tiles are all Floor tiles after `gen.stairs` (Q1).
   - **Blobs.** Until the target is met or `attempts` runs out: pick a random unprotected open tile, grow a blob of `blobMin` to `blobMax` tiles by random frontier growth over unprotected open tiles (8-way, so blobs are round), and set them to `Terrain.DeepWater`. A blob never overshoots the target by more than its own size. A 1-wide passage that is not on the network (a loop passage) can turn wet.
   - **Verify.** A post-pass asserts the invariants with the shared helper and throws (naming the floor type and step, as every step error does) if one fails: a dry BFS from the up stairs reaches the down stairs, every feature tile and every room's patch; no feature on water; open tiles still form one component with water counted walkable. By construction the assertions cannot fail; they are a tripwire for later edits. There is no carve-or-drain repair pass: protected tiles are never flooded in the first place, which is easier to reason about than repairing a path afterwards.
3. **Knobs as data** (`readParams`, validated; defaults in the step, values in each floor def): `waterShare` 0 to 0.6, `blobMin` and `blobMax` (1 to 80), `dryPerRoom` (4 to 40), `attempts`. Room count and size are the existing `gen.rooms` params (`maxRooms`, `attempts`, `min/maxWidth`, `min/maxHeight`, `gap`). Corridor windiness is Q3.
4. **RNG.** `gen.flood` draws from the layout `rng` like every step, after the stairs step. Floors that do not list the step draw exactly as before, so the Old Delve, the Underfold, caves, fortress and burial halls are bit-identical (T0). Draws after the step shift on flooded floors only, which are new. Loot keeps its own stream (`draft.loot`), so a flood change never moves loot content.
5. **Floor defs** (`src/content/floors.ts`, via a small `defineFlooded(...)` helper like `defineFortress`). `floor.flooded`: 80x40, `maxRooms` 14, rooms 4-12 by 3-7, attempts about 400, `extraChance` 0.2, doors as halls, waterShare 0.15, blobs 6 to 24, dryPerRoom 8, loot scaled by `lootFor(size)`. `floor.flooded_vast`: 108x54, `maxRooms` 22, rooms 5-14 by 4-9, attempts about 900, waterShare 0.35, blobs 12 to 60, dryPerRoom 8. Working names "Flooded Halls" and "Drowned Expanse", with description and hint text (floor types become Codex entries when seen). Exact numbers are tuned against the tests below (share within 3 points, enough rooms placed), not for balance.
6. **Registration.** The new steps join the list in `src/sim/domains.ts` line 116 beside `GEN_KEEP` and `GEN_CAVE`; `checkFloorType` and `validate-content` pick the defs up unchanged.

### Sites that treat only Floor as open: decisions
The dry network joins everything that placement and connectivity care about, so dry-only searches see the same graph they always did, minus the ponds on the side. This assumes Q2 option A. With Q2 B, `dungeon.ts`, `miniBoss.ts`, `contracts.ts`, `encounterPatrols.ts` and `groupAi.ts` would all need widening and I would re-spec.

| Site | Exposed by flooded maps? | Decision |
|---|---|---|
| `floors/dungeon.ts` `arrivalTile` (spawn fix-up BFS) | It starts at stairs or a start tile (dry) and walks dry tiles; the network and patches are far larger than a party. | Leave. A test fills a stairs patch with actors and checks it still finds a tile. |
| `combat/miniBoss.ts` (`stepsFrom`, `farthestTile`) | Dry BFS from the stairs reaches every protected tile, so anchor and far end are on the network. | Leave. |
| `quests/contracts.ts` (placement BFS from the up stairs) | Candidates are dry tiles reachable from the up stairs, so the relic or named foe is never on an island; the far quarter is measured in dry steps. | Leave. A test places both on every seed. |
| `combat/encounterPatrols.ts` (own cost array, `safeRoomTile`) | Patrol legs follow dry tiles; the network joins every room. | Leave; a test builds patrols on flooded floors. |
| `combat/groupAi.ts` (`floorOpenPathGrid`, waypoint validation) | Waypoints must stay Floor; legs run on dry paths. Chasing monsters use the normal goal maps, which wade. | Leave. |
| `combat/encounterSurge.ts` (`detectFloorRooms` needs 3x3 dry cores) | A room whose dry patch is a strip yields no surge room; surge groups spawn in the other rooms. | Leave; a test requires at least one surge room. Widen only if that fails. |
| `abilities/reviveEffects.ts` (`findReviveTile`) | **Yes, a real gap.** The search expands only through Floor, so a corpse in the middle of a big pond has no dry neighbor and the revive fails. | **Widen:** the search walks any walkable tile (`isWalkable`) and accepts only Floor as the landing tile. Hand-built `~` test. |
| `gen/steps.ts` (`distancesFrom`, `isFloor`) | Both run before `gen.flood`. | Leave. |
| `gen/cave*.ts` | No flooded cave type exists. | Leave. |
| `combat/monsters.ts` line 130 (`newMonster` rejects a non-Floor tile) and the spawn pickers | No monster spawns in water, which is right for halls fauna. | Leave; flag for ETH-314 (Surprises). |

### Edge cases
- A **door** is protected: water may lap its mouth but never covers it. A doorway between a wet passage and a room is crossed on dry tiles of the network.
- **Loop passages** (the extra ones) are not on the network and may be fully wet. They are optional shortcuts.
- **Tiny rooms** (3x3): `dryPerRoom` is capped at the room's size, so such a room may stay fully dry.
- **Target not reachable:** if protection leaves fewer open tiles than the target needs, the step floods what it can; the share is a ceiling, not a promise. The test asserts the achieved share is within 3 points on the two defs on every tested seed, so a tuning mistake is loud.
- **Hand-built maps and old saves** are untouched: terrain code 2 already loads.
- **Return trip, fleeing, stuck detection:** ETH-249 owns the movement rules; the smoke run checks for new stuck or turn-cap runs.

### Save impact
None. Terrain code 2 is already allowed (ETH-249) and run state gains nothing, so **`STATE_VERSION` stays 58**. A flooded floor saves and loads like any floor (run-length-encoded `u8` terrain). I will not bump the version without asking.

### Tests (fixed seeds)
New `test/sim/flood.test.ts`; the `dryNetwork.ts` helpers are reused.
1. **Invariants over many seeds** (200 seeds per def, generation only, so it is fast): the dry network reaches the down stairs, every door, stairs, fountain and cache, and every room's dry patch (at least `dryPerRoom` tiles); no feature, item, spawn or start on water; all open tiles (water counted walkable) form one component; the room count is at least 90% of `maxRooms` and the size is as declared; the water share is within 3 points of the target.
2. **Determinism:** the same seed gives the same floor; different seeds differ.
3. **Knobs:** `waterShare` 0 leaves no water; `blobMin > blobMax`, shares out of range and unknown params are rejected with a clear message; a larger `dryPerRoom` gives more dry tiles per room; larger blobs give fewer, bigger ponds.
4. **Tripwire:** a hand-built draft with the stairs in a room cut off by water fails the verify phase with a readable error; `gen.flood` with no stairs throws.
5. **Placement on flooded floors:** contract placement (relic and named foe), mini-boss anchor, patrols, room encounters and loot all succeed on every tested seed of both defs, with every item, spawn and start on dry Floor; `arrivalTile` finds room with a full stairs patch; surge finds a room on every tested floor.
6. **Revive:** a corpse in a hand-built pond (`~` map) revives on the nearest dry tile.
7. **Old Delve unchanged:** the existing gen tests stay green; T0 below.
8. **Contract guards (section 11.6):** the `{ min?, max? }`-style knob check (`blobMin` and `blobMax` through `clampRange` with a `{ max: 0 }` boundary), and a guard that no generated floor of any registered floor type has a feature on water (the ETH-249 invariant run over every floor type).
9. `npm run check`.

### T0 and smoke plan (DIFFICULTY_PHILOSOPHY section 9)
- **T0:** `npm run sim -- --seeds 20 --compare m55-wave-2`, all 20 per-seed hashes identical (the Old Delve never runs the step). Results go in the PR.
- **Smoke (new content on):** `npm run sim -- --seeds 20 --floor-type flooded` and `--floor-type flooded_vast`, each next to `--floor-type halls` on the same seeds. Pass if there are no new stuck or turn-cap runs, every run ends normally, and depth and turns look sane (wading floors are slower, not stalled). No T1 to T3 suites (they wait for the M5.5 capstone).

### Peer-review priority
**High**: a new generation step and RNG draws, connectivity guarantees other items depend on, and placement rules at several sites. Second in Gemini's queue after ETH-249 if it has a slot, otherwise a fresh-context Claude reviewer.

## Questions

Answered by Nate, 2026-12-14: Q1 A (the water share counts open tiles), Q2 A (a dry network joins every room, door, stairs and cache; only `reviveEffects.ts` is widened), Q3 A (a new `gen.winding` step), Q4 B (wire the floors into the Underfold now, against the recommendation: stratum 2 uses `floor.flooded`, stratum 6 uses `floor.flooded_vast`).

### Thematic ideas (pitches, not scope)
- Shallow water (a ford, cost 1, own glyph) as the soft edge of each blob, so ponds read as natural and the party wades knee-deep before deep water; also a place for the Soaked status pitch from ETH-249.
- A sluice: a lever that drains one pond for a few turns (a reward for a contract or a Tidewright encounter).
- A rising tide: per floor, a small chance that blobs grow by one ring halfway through, giving Cautious and Delve stances a reason to differ here.
- Items dropped or thrown into deep water wash up on the nearest dry tile (from ETH-249's pitches).

### Surprises noted while reading
- **Monsters cannot spawn in water:** `monsters.ts` line 130 rejects any non-Floor tile and the spawn pickers use Floor only. That is right for halls fauna, but ETH-314's swimmers will want to start in ponds. ETH-314 must widen `newMonster` for swimmers or place them on pond edges; I leave it alone here and will add a note to ETH-314's file if Nate agrees.
- **`encounterSurge.detectFloorRooms` needs 3x3 all-Floor cores**, so wet rooms may yield no surge room. Treated as acceptable above, with a test.
- **At 108x54, `gen.rooms` fills 22 rooms only if `attempts` is scaled** (about 900, as the burial halls do); tuned in the def.
- **ETH-249's handoff lists `gen/steps.ts` and `cave*.ts`**, but both run before the flood step or never run with it, so nothing there needs to change.

## Log
- 2026-12-14: Split from ETH-249 with Nate.
- 2026-12-14: Started in M5.5 Wave 2, lane A, after ETH-249; branch eth-313-flooded-generation, worktree .claude/worktrees/eth-313. Spec drafted; waiting for Nate.
- 2026-12-14: Nate answered the four spec questions: Q1 A, Q2 A, Q3 A, Q4 B (against the recommendation: the Underfold uses the flooded floors now; unbalanced until the Wave 3 swimmer and theme items, accepted).
- 2026-12-15: Built on `eth-313-flooded-generation`. `gen.flood` also drowns any dry floor a blob would strand, so every dry tile stays on the network and fountains, loot and caches never land on an island (a stronger form of Q2 A). Underfold strata 2 and 6 now use the flooded floors. Notes added to ETH-137, ETH-252 and ETH-314; `docs/design/m55-deep.html` updated.
- 2026-12-15: Independent review, no generation correctness bug. Fixes: the pond revive test now fails without the revive change (it used to pass through the caster fallback); `findReviveTile` counts only dry steps toward `MAX_REVIVE_PLACE_DISTANCE` and bounds the whole search at `MAX_REVIVE_SEARCH_STEPS` (16), so a body deep in a pond is revived on its shore; `gen.flood` undoes a blob whose stranded-floor drowning would overshoot the target; new tests for patrols, room groups, the mini-boss and its guards on a stratum with the Black Fathoms' encounter profile, the return-trip surge, relic placement, the blob range boundary, and an `arrivalTile` test that fills every tile within 3 of the stairs. There is no named-foe contract in the game yet, so only the relic is placed. Notes added to ETH-137 and ETH-252 about `miniBoss.ts` placement. Done.
- 2026-12-15: After the review fixes, Underfold seed 8 hits the turn cap on floor 11 (an Ash Kilns placeholder halls floor, no water): a pickup loop at (30,17) ("Pick up items: going for a Riveted mail, 1 turn away", 396 stuck events). The changed Cisterns layouts only changed the run's path to it; with the previous `gen.flood` the seed wins. Not caused by water, left as a separate idea.
- 2026-12-15: Root cause of the seed 8 pickup loop found (remembered items drop enchantments and affixes, so `act.pick_up` disagrees with itself on a full pack); not water related. Filed as ETH-319, not fixed here.
