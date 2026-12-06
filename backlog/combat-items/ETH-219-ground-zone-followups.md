---
id: ETH-219
title: "Ground zone follow-ups: faster tile targeting, no friendly fire, smarter zone seeking"
type: bug
status: done
priority: P2
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-209]
assignee: antigravity
created: 2026-12-05
updated: 2026-12-06
---

## Summary
Fix the four review points on ETH-209 (PR #174) that were carried over at merge. Today nothing in the content creates a zone, so none of them shows in play yet. The first zone abilities (Banner of the Guild in ETH-200, Wellspring in ETH-204) would bring all four in.

## Why
The PR #174 verification comment has the measurements. In a 20-seed smoke run with two temporary zone abilities (a Lorekeeper healing spring and a Vanguard banner), the runs took 120 s against 84 s without them: about 40% slower for about 4% more turns. The other three points are AI and log behavior found in review. See `CLAUDE.md` §5.3 (a competent baseline) and §8 (a readable log).

## Acceptance criteria
- [x] **Speed.** `validTileTargets` → `affectedAtTile` stops recomputing the caster's `visibleAllies` / `visibleEnemies` (a full `fieldOfView` each) and `zoneTiles` for every candidate tile: build the ally and foe pool once per ability per decision, and cache each zone's tiles within a decision. Also cache in the redundant-recast check (`zoneCovers` inside `affected.every(… activeSame.some(…))`) in `src/sim/abilities/candidates.ts`. Re-run the smoke from PR #174 (Mending Circle as a radius-2 heal zone, a `status.inspired` banner zone on the Vanguard, `--party 3 --classes class.vanguard,class.lorekeeper,class.outrider`, 20 seeds, `--jobs 1`). The slowdown against the same run without zone abilities is within about 10%. Report both times in the PR.
- [x] **No friendly fire.** For a zone with `affects: 'both'`, `powerOf` counts harmful sub-effects only on hostile members and helpful sub-effects only on friendly ones. Tile choice avoids a harmful zone that covers the caster or an ally whenever a tile that spares them exists. Test: caster at (1,1), ally at (2,1), a foe at (3,1), a radius-1 `'both'` damage zone. Today the AI scores (2,1) (all three) at 11, (1,1) (caster and ally, no foe) at 8, and (4,1) (foe only) at 3. After the fix it picks a tile that hits the foe and spares the party.
- [x] **Seeking zones.** Out of combat (no foe in sight), `cond.hurt_near_helpful_zone` / `act.seek_helpful_zone` consider only zones that heal. A hurt adventurer no longer detours into a banner while calm: the PR #174 smoke run logged 272 seeks toward the banner zone. Waiting in a healing zone yields to `cond.heading_out` and `cond.party_scattered`, so a hurt adventurer doesn't stay behind while the party heads out (retreat is the player's call). Sim tests with a fixed seed and a hand-built map for both.
- [x] **Log gate.** `zoneCreated` and `zoneExpired` log only when the party can see at least one of the zone's tiles, the same rule as `zonesSnapshot`. Add a §11.6 secrecy test with a zone placed out of sight.
- [x] `npm run check` green. T0 identity check (20 seeds, `--compare origin/main`): nothing in the content creates zones, so expect identical metrics.

## Notes
- Do this before ETH-200 and ETH-204 add the first zone abilities; both depend on this item.
- Where the changes go: speed and friendly fire in `src/sim/abilities/` (`targets.ts`, `candidates.ts`), seeking in `src/sim/combat/zoneAi.ts`, the log gate in `src/ui/shell/logText/combat.ts`. If the PR gets large, split it along those lines.
- Monster AI avoiding party zones is still out of scope (ETH-209 notes: it waits for a monster that uses zones).

## Log
- 2026-12-05: Created from the second review on PR #174 (ETH-209), carried over when Nate merged it. ETH-200 and ETH-204 now depend on it.
- 2026-12-05: Implemented all four follow-ups on `eth-219-ground-zone-followups`: (1) `DecisionCache` (`chooseRule`) + cached FOV/sightBlockers/partyVisible/zoneTiles + symmetric `tileCandidatesWithAffected` and `canEverPassUseWhen` pre-check + precomputed `activeSameCovered` set in `candidatesOf`; (2) `affects: 'both'` friendly-fire filtering/scoring in `powerOf`, `candidatesOf`, and `pickTarget`; (3) calm healing-only zone seeking and `cond.heading_out` / `cond.party_scattered` yield in `zoneAi.ts`; (4) `visible?: false` gate on `zoneCreated`/`zoneExpired` for `logLines` (`quietWhen`) and `discoveries.zoneCreated`. Verified: `npm run check` (179 files, 2242 tests), `npm run validate:content`, `npm run build` all pass; PR #174 20-seed `--jobs 1` smoke benchmark ran in 85.28 s (mean 2565 turns) with temporary zone abilities vs 81.84 s (mean 2579 turns) without (+4.2% slowdown, down from ~43% on PR #174); T0 `sim --compare origin/main` showed 0 delta across all metrics and 20/20 identical state hashes; 200-seed soak (`--cap 2000`, 392,759 steps) passed 198/200 (0 throws, 0 invariant failures, pre-existing stuck-storm seeds 68 and 120 matching `main`). Status `pending-review`.
- 2026-12-06: Reviewed (Claude) and merged main into the branch (conflicts only in `INDEX.md` and one `roles.ts` import). On the merged result: `npm run check` green (186 files, 2333 tests), T0 20/20 identical hashes, and a 3-party smoke with ETH-200's trees (`--talents random:40;none;none`) had the same 20 hashes as ETH-200 alone and ran in 86 s against 100 s. Non-blocking notes are on PR #176. Status `done`.
