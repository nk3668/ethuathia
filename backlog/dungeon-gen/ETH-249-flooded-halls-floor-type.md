---
id: ETH-249
title: Deep water terrain and the swimmer tag
type: feature
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-006, ETH-229]
created: 2026-12-10
updated: 2026-12-14
---

## Summary
Add `terrain.deep_water` and the swimmer tag: how deep water looks, how it slows movement, and how routes and fleeing account for it. The flood generator and the flooded floors are ETH-313; the floor's native water monsters are ETH-314. Used by the Drowned Cisterns and the Black Fathoms.

## Why
`CLAUDE.md` section 6. Design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10); Decision 2: deep water slows movement only.

## Acceptance criteria
- [x] `terrain.deep_water` (state terrain code 2, so old saves need no migration): walkable, a move into it costs double energy, no drowning and no item loss, does not block sight or shots. Glyph `≈` in `#2f6fb0` (use the two-wave canvas drawing and matching offline icon from ETH-254), tooltip, Codex text, a log line on first wade, and an entry in `docs/VISUAL-DESIGN.md`.
- [x] Swimmer-tagged monsters ignore the cost; goal maps cost deep water at 3 (routes prefer dry ground), and fleeing counts it.
- [x] Sim tests on fixed seeds with hand-built maps (a test-only swimmer def is fine until ETH-314); the Old Delve is unchanged (T0).

## Notes
- Page label "232b".
- Handoff for ETH-313 (Nate's Q4 decision): these connectivity and placement sites still treat only `Terrain.Floor` as open, so they ignore water. That is correct while generation keeps a dry path to the stairs and dry floor in every room; widen any that its flooded maps expose: `src/sim/floors/dungeon.ts` (spawn fix-up BFS), `src/sim/combat/miniBoss.ts`, `src/sim/quests/contracts.ts` (placement BFS), `src/sim/combat/encounterPatrols.ts` (its own cost array), `src/sim/combat/groupAi.ts` (waypoint checks and `floorOpenPathGrid`), `src/sim/combat/encounterSurge.ts`, `src/sim/abilities/reviveEffects.ts` (revive spot), `src/sim/gen/steps.ts` and `src/sim/gen/cave*.ts`. Use `isWalkable` for "can walk or see" and keep `=== Terrain.Floor` for "put something here".
- Other step-like effects (knockback in `abilities/pushBack.ts`) use `stepBlocker`, so they can push into water at no extra cost; only `move`, `swap`, `bump` and `flee` charge the wade cost.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Split with Nate: this item keeps the terrain, movement and swimmer tag; `gen.flood` and the floor defs moved to ETH-313; Nate added ~3 native water monsters as ETH-314. Size M, ready.
- 2026-12-14: Use the ETH-254 rendering contract in `docs/VISUAL-DESIGN.md` for `terrain.deep_water`. No system-font fallback.
- 2026-12-14: Started in M5.5 Wave 2 on `m55-wave-2`, lane A, with ETH-250 in lane B; branch `eth-249-deep-water`, worktree `.claude/worktrees/eth-249`. Spec drafted; waiting for Nate's review.
- 2026-12-14: Nate approved the spec (all recommendations): Q1 A, an optional `costOf` hook on `ActionDef` (a move into deep water costs 200 for non-swimmers); Q2 A, movement only; Q3 B, a `waded` event that the log layer shows once per run, nothing stored (STATE_VERSION stays 58); Q4 A, connectivity BFS sites stay dry-only and are listed in Notes for ETH-313. Thematic pitches are not in scope.
- 2026-12-14: Built (71edede). Review fixes: the invariant flags features only (items may lie in water and be picked up; the baseline AI wades to one), and the first-wade log line is deduped where the UI store ingests events (`simStore`, reset per run), not in `logLines`. T0: `npm run sim -- --seeds 20 --compare m55-wave-2`, all 20 hashes identical. `npm run check` green (soak, workerHost, runSummary time out under load and pass alone). PR opened into `m55-wave-2`, status `pending-review`. Peer-review priority High (movement cost, pathing, fleeing; first in Gemini's queue this week). Acceptance criteria are ticked at merge.
- 2026-12-14: Gemini review on 8f94c66 addressed: fleeing no longer prefers water (`buildThreatFleeMap` measures threat distance as plain steps while the flee relaxation keeps the runner's wade cost; all five flee callers use it; `PathGrid.water` marks wade tiles), the map hover explains deep water (`tileSubject`), real tests for swimmer pursuit, hasted and slowed wades and goal maps with water, plus `actionCost` shared by bump and `performAction`, `waded` on a swap into water, a scalable `1em` Codex waves glyph and a corrected test comment. T0 `--seeds 20 --compare m55-wave-2`: all 20 hashes identical. Status stays `pending-review`.
- 2026-12-14: Done. Opus verified ec8f882 merged with `m55-wave-2` (which by then held ETH-250): `npm run check` green (headless, runSummary and soak time out under load and pass alone, 48/48), T0 20 seeds vs `origin/m55-wave-2` all identical. Merged into `m55-wave-2` via #260 on Nate's go-ahead, after Gemini's review (request changes on 8f94c66, all points fixed in ec8f882; Gemini has not re-reviewed the fixes). ETH-313 picks up the dry-only handoff in Notes.

## Spec

Status: approved by Nate 2026-12-14 (Q1 A, Q2 A, Q3 B, Q4 A). Peer-review priority: **High** (movement cost, pathing, fleeing).

### Player-visible behavior
- A deep-water tile (`≈`, two blue waves) is walkable. Its tooltip says wading doubles the time a step takes and that nothing drowns or is lost. Sight and shots cross it.
- A creature without the swimmer tag that steps into deep water pays 200 energy instead of 100. The cost is set by the tile entered, so stepping out onto dry floor costs 100 and water to water costs 200. A swimmer pays 100 everywhere.
- The party routes around water when the dry way is short enough (a water tile counts 3 in goal maps, a dry tile 1) and wades when the dry way is much longer. Fleeing uses the same cost, so a fleeing adventurer prefers a dry escape but can still wade; water is never a wall.
- The first time anyone in the party wades in a run, the log says so once ("Mira wades into deep water; each step takes twice as long."), as a Discovery line. The Codex has a terrain entry. The swimmer tag's own Codex text arrives with the first monsters that use it (ETH-314).
- No drowning, no item loss, no extra damage (design page Decision 2).

### Scope
In:
- `terrain.deep_water` def (glyph `≈` in `#2f6fb0`, tag `wet`), terrain code 2, `Terrain.DeepWater`, `TERRAIN_IDS[2]`.
- Helpers separating "walkable" from "plain dry floor", and a review of every `=== Terrain.Floor` site.
- A variable energy cost for `move` (100, or 200 into deep water for a non-swimmer).
- The `swimmer` tag on monster defs and a swimmer option on the path grid builders.
- Goal-map cost 3 for water (named constant `WATER_PATH_COST`), flee maps through the same grid.
- First-wade event and log line, tooltip, Codex text, and the rules entry in `docs/VISUAL-DESIGN.md` (the glyph contract is already there from ETH-254).
- `parseFloorText` and the text renderer learn `~` for deep water so hand-built test maps can use it. A test-only swimmer def.

Left to other items: `gen.flood`, the flooded floor defs, any water generation, keeping items/doors/stairs off water in generated floors (ETH-313); real swimmer monsters, their ecology and the swimmer Codex entry (ETH-314); the Cisterns and the Fathoms (ETH-137, ETH-252). No generated floor contains water after this item, so the Old Delve and the Underfold are unchanged by construction.

### How it fits the code
1. **Terrain.** `src/sim/state.ts`: `Terrain = { Wall: 0, Floor: 1, DeepWater: 2 }` and `TERRAIN_IDS` gains `terrain.deep_water`. `src/content/terrain.ts`: `TERRAIN_DEEP_WATER`, exported from `src/content/index.ts`. The ETH-254 theme already draws `≈` as waves (`src/ui/map/theme.ts`, `waves.ts`, `WavesIcon.tsx`), so no renderer work is expected; I will verify with a screenshot.
2. **Helpers.** `isWalkable(code)` (Floor or DeepWater) and `isDry(code)` next to `Terrain`. `Terrain.Floor` currently means both "can walk and see across" and "plain floor to put things on", and water makes the two differ.
3. **Sites that mean walkable (convert):** `coreActions.ts` `stepBlocker`; `perception.ts` `sightBlockers` and the `explored` total; `goalMap.ts` `floorPathGrid` and `memoryPathGrid` (water cost 3; memory code is `1 + code`); `ui/input/targetSight.ts` `openFloorBlocker`; `floorText.ts` parse and render. `invariants.ts` only checks for Wall and needs no change.
4. **Sites that mean dry floor (leave as is):** loot, caches, reagent drops, fountains, rare uniques, monster spawns, encounter placement, group waypoints, gen steps. Leaving them on `=== Terrain.Floor` gives "no items on water" and "nothing spawns in water" for free; a test pins it.
5. **Connectivity BFS sites** (`floors/dungeon.ts` spawn fix-up, `combat/miniBoss.ts`, `quests/contracts.ts`, `combat/encounterPatrols.ts` own cost array, `groupAi.ts` waypoints): left dry-only for now, see Q4.
6. **Energy cost.** `ActionDef.cost` is a fixed number and `performAction` returns `def.cost` after `execute`. Add an optional `costOf(ctx, request)` to `ActionDef`, evaluated before `execute` (the mover's position still being the origin), defaulting to `cost`. `move` uses it: 200 when the target tile is deep water and the mover is not a swimmer. Speed, haste and slow already work by changing how fast energy accrues, so a hasted or slowed wader still takes exactly twice as long as it would on dry floor; no special cases.
7. **Swimmer.** `isSwimmer(entity)` is true for a monster whose def has the tag `swimmer`. Adventurers are never swimmers in this item. `Passability` gains `swimmer?: boolean`; `pathGridFor` (`combat/rules.ts`) and the `groupAi` grid pass it for swimmer monsters so water costs 1 for them. Adventurer grids and non-swimmer monster grids use 3.
8. **Features on water.** Doors, stairs, fountains and caches must stand on dry floor. ETH-313's generator guarantees it; here an invariant in `src/sim/invariants.ts` flags a feature on water so a bad hand-built map or save fails loudly. Items are not flagged (review, 2026-12-14): a creature that dies or drops something while wading leaves it there, it can be picked up (no item loss), and generation still places items on dry floor only.
9. **Log.** A new `waded` sim event (actor, position) is emitted by the move when a non-swimmer enters water from a dry tile. The UI sim store (`src/ui/stores/simStore.ts`) keeps only the first one per run in its event buffer (reset on a new run, so a Rematch shows it again); nothing is saved.

### Edge cases
- **Possession and manual moves** use the same `move` action, so a possessed wade costs 200 as well. If the UI previews or labels move cost anywhere, it says "2 turns" for water (check during build).
- **Return trip.** The party's memory path grid includes remembered water at cost 3, so the known route keeps preferring dry ground and only wades when the dry way is more than 2 steps longer per water tile. The return trip's own rules do not change.
- **Monsters without the tag chasing into water** are not blocked; they wade at the doubled cost along cost-3 maps. Blocking them would turn water into a wall for the party to exploit and contradicts "slows movement only".
- **Swimmers on land** pay no penalty in this item. ETH-314 can make the Deepmaw slow on land through its own stats.
- **Stuck detection** compares position and explored share. Water counts in the explored total and sight crosses it, so a mostly-water floor can still reach 100% and the frontier logic is unchanged.
- **Flee maps** scale distances by -1.2 and relax with the same costs, so water-heavy escapes score worse; every cost is at least 1, so no loops arise.
- **Cost 3 vs real cost 2.** A one-tile wade is chosen over a dry detour only when the detour is more than 2 steps longer. This is a deliberate tuning knob (`WATER_PATH_COST`), and the real cost stays 2.
- **Diagonals** into and out of water are allowed; door rules are unchanged. Knockback (`abilities/pushBack.ts`) uses `stepBlocker`, so a creature can be pushed into water at no extra cost (a push is not a move action). Corpses and ground zones only check for walls, so they may lie on water.
- **Crowding** (small folk and swarms sharing tiles) is unchanged.

### Save impact
- Terrain is a `u8` grid saved run-length encoded; the codec accepts any value 0 to 255. I searched `src/sim/migrate.ts`, `serialize.ts`, `validate.ts` and `invariants.ts`: none bounds-checks a terrain code. The only terrain-id check is `TERRAIN_IDS` against the content registry, which gains an entry. Old saves hold only 0 and 1 and load unchanged. Map memory stores `1 + code` (3 for water), still within `u8`.
- **No `STATE_VERSION` bump (stays at 58)** as long as nothing new is stored in run state. Recommended Q3 option B stores nothing. If Q3 option A is chosen, a bump to 59 and a migration would be needed; I will not do it without asking.

### Tests (fixed seeds, hand-built maps using `~`, a test-only swimmer def)
1. `parseFloorText` and render round-trip with `~`; `TERRAIN_IDS[2]` resolves; content validation, the `≈`-reserved-for-water glyph test and the Codex content tests pick up the new def.
2. `stepBlocker`: water enterable, wall not, closed door still blocks, diagonal door rule unchanged.
3. Energy: a non-swimmer entering water pays 200 and leaving pays 100; a 3-tile wade takes twice as long as 3 dry tiles; a swimmer pays 100; hasted and slowed actors stay exactly 2x; a possessed move costs 200.
4. Perception: FOV and `openFloorBlocker` see across water; `explored` counts it.
5. Goal maps: cost 3 for water in both grid builders; a dry detour wins up to 2 steps longer and the wade wins beyond that; a swimmer grid costs 1; the existing "goal maps agree with `stepBlocker` on every step" test is extended to a floor with water.
6. Flee: in a room split by water, a fleeing adventurer takes the dry side when it is comparable, and the flee map is finite; a non-swimmer monster chases through water at cost 3 and a swimmer ignores the cost.
7. First-wade event fires on dry-to-water entry for non-swimmers only, and the log text appears once per run.
8. Placement: items, fountains, caches and spawns never choose water on a map with water; the new invariant flags a feature (not an item) on water; an item lying in water passes it, can be picked up, and the baseline AI wades to it.
9. `npm run check`, and the section 11.6 contract guards extended for the new event and `costOf`.

### T0 and verification
- Nothing generated contains water, so the Old Delve is identical by construction. I will show it with `npm run sim -- --seeds 20` on `m55-wave-2` before and on the branch after, comparing the per-seed hashes (0 diffs), plus a short smoke run of a hand-built floor with water showing the run ends normally. Results go in the PR.
- The ETH-254 visual checks (72, 100 and 112 columns, grayscale, color-vision) are listed in the PR as a screenshot of a hand-built water map.

## Questions

**Q1. How is the double cost modeled?**
- A. Optional `costOf(ctx, request)` on `ActionDef`, evaluated before `execute` (recommended). It keeps the energy model, and haste and slow stay multiplicative. It also gives future terrain (mud, ice) the same hook.
- B. Make `execute` return the cost. Changes the whole `ActionDef` contract: invasive for a High-priority review.
- C. Apply a temporary slow status while standing in water. Simplest, but it clutters status lists and the "every number has a tooltip" rule.

**Q2. Does wading slow anything besides stepping?**
- A. Movement only (recommended). It matches Decision 2, and fights in water cost the same as on land.
- B. Also double the cost of attacks made from water. Harsher, and contradicts the approved page.
- C. A purely visual "wet" mark on the party card, no rules effect.

**Q3. Where does the "first wade" log line remember it was shown?**
- A. A flag in run state. Reliable across save and load, but needs a `STATE_VERSION` bump to 59 and a migration.
- B. Emit `waded` on every dry-to-water entry and let the log layer show it once per run from the event stream, storing nothing (recommended). No bump. The worst case is a second showing after a save/load, which is harmless.
- C. Log on every entry. Noisy.

**Q4. Do the connectivity BFS sites (spawn fix-up, mini-boss and contract placement, patrol routes) treat water as walkable now?**
- A. Convert movement, sight, pathing, explored and UI only; leave placement and BFS dry-only (recommended). ETH-313 guarantees a dry path to the stairs and dry floor in every room, so dry-only BFS stays correct, and ETH-313 can widen any site its own tests expose.
- B. Convert every BFS now. More files in a High-priority review, and no generated map can exercise them until ETH-313.
- C. Convert nothing, not even pathing. Wrong: the AI would treat water as a wall.

### Thematic ideas (pitches, not scope)
- A Soaked status for a few turns after leaving water: puts out burning at once, and makes chill and shock a little stronger (fits the Mistcaller trees).
- Swimming gear: boots or a trinket that make the wearer a swimmer, as a Smithy kit option.
- Shallow water ("ford", cost 1) as the soft edge of flood blobs in ETH-313, with its own glyph.
- Items dropped or thrown into deep water wash up on the nearest dry tile instead of lying on water.
