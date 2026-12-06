---
id: ETH-209
title: Ground zones - lasting effects on floor tiles that act on whoever stands in them
type: feature
status: done
priority: P2
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-037, ETH-199]
assignee: antigravity
created: 2026-12-04
updated: 2026-12-05
---

## Summary
An ability can leave a zone on the floor: an area of tiles that lasts some turns and applies an effect or status to allies or foes standing in it each turn. The first users are the Warlord's *Banner of the Guild* (ETH-200) and the Mistcaller's Wellspring capstone, a healing spring (ETH-204). Burning ground for the Pyre tree can follow.

## Why
Nate (2026-12-04): push back goes into the ability engine (ETH-037), and zones become their own item next to the Mistcaller trees. Two capstones need them, and they are a new kind of run state (they live on the floor, not on an actor).

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the zone shape (radius around a tile), duration, who it affects (allies, foes or both), and stacking when zones overlap *(built straight to PR for review on the PR per Nate's request; see Implementation spec below)*
- [x] Zones are run state on a floor: saved, invariants registered, a `STATE_VERSION` bump. They tick with the floor's turns and expire.
- [x] An ability effect creates a zone (ETH-037 effect kinds); each turn, everyone in it gets its effect or status (ETH-199 statuses)
- [x] The map draws zones without hiding glyphs, with a pattern or outline so color isn't the only sign; hover inspect names the zone and its turns left (`CLAUDE.md` §8)
- [x] The AI knows about zones: allies step into a helpful zone when hurt and nearby, and out of a harmful one. The trace says why.
- [x] Codex, tooltip and log text. Sim tests with a fixed seed and a hand-built map. T0 identity check (nothing creates zones yet), so 0 hash diffs apart from the version bump.

## Notes
- **Owner: Gemini** (Nate, 2026-12-05), its first item of the rest of M4, followed by ETH-200 and ETH-173. Gemini writes the spec for Nate, then builds.
- Monster AI avoiding harmful zones can wait for a monster that uses them.
- It unblocks ETH-200 (Banner of the Guild) and ETH-204 (the Wellspring capstone).

## Seams
- **The Effect union, `src/content/bundles.ts` and `src/sim/stats/effects.ts` (`runEffect`):** ETH-218 (talent mechanics, Claude) adds its effect kinds there at the same time. Add the zone kind as its own union member and `runEffect` case. Whichever PR lands second merges main and keeps both.
- **`STATE_VERSION` in `src/sim/state.ts`** (45 on main): bump it, and re-bump on merge if another item has bumped it first.
- **`src/sim/abilities/cast.ts` and `useWhen.ts`:** ETH-212 (review fixes) edits these first. Merge main after it lands.
- **The map renderer and hover inspect** are yours alone for now.

## Implementation spec (for PR review)

1. **Shape:** Centered on a floor tile `pos` with integer `radius` (`0..MAX_ZONE_RADIUS`, `MAX_ZONE_RADIUS = 5`), covering open tiles returned by `computeFov({ origin: pos, radius, blocksSight })` filtered to `!blocksSight(x, y)` so walls and closed doors clip the zone.
2. **Duration & ticking:** Positive integer `turnsLeft` (`1..MAX_ZONE_TURNS`, `MAX_ZONE_TURNS = 50`) with `lastTurn: state.turn` (`STATE_VERSION` 45 → 46). Emits `zoneCreated` and runs pulse #1 immediately on creation. `combatTurnEnd` (`tickGroundZones`) ticks by elapsed `state.turn` on floors with a living party member (vacated floors freeze; held possession steps where `elapsed === 0` do not tick), pulsing while `turnsLeft > 0` and emitting `zoneExpired` at `0` (deleting `CombatState.zones` when empty). Total pulses for duration `N` = `N`.
3. **Who it affects:** `ZoneAffects = 'allies' | 'foes' | 'both'`, evaluated relative to `zone.faction` (`'party' | 'monster'`). Tick effects run via `runEffect(..., { ...eff, to: 'other' })`; damage/harmful statuses/push-back stir surviving monsters (`alertMonsterOnDamage`), and kills credit XP/Trophies and call `killActor` + `reapDead`.
4. **Stacking on overlap:**
   - Different `(source, faction)` zones coexist and all apply in ascending `id` order.
   - Placing the same `(source, faction)` on the exact same `(floor, pos)` refreshes in place (`max(turnsLeft)`, `max(radius)`, `lastTurn = state.turn`).
   - Separate overlapping zones of the same `(source, faction)` apply at most once per actor per tick (highest `turnsLeft`, tie-break highest `id`).
   - Per-floor cap: `MAX_ZONES_PER_FLOOR = 16` (evicts shortest `turnsLeft`, tie-break lowest `id`, emitting `zoneExpired`).
5. **Ability, AI, UI & guards:** `createZone` `Effect` kind (`ZoneTickEffect` excludes nested `createZone`), `ABILITY_TARGETS` `'tile'`, `AI_PATH_PENALTIES` (`penalizeHarmfulZones`), `BASELINE_RULES` (`cond.in_harmful_zone → act.leave_zone`, `cond.hurt_near_helpful_zone → act.seek_helpful_zone`), `habitYields` hazard yield, `MapRenderer` translucent washes + distinct non-color geometric cues (corner L-ticks / dotted + diagonal corner hatches / dashed frame), `describeTile` + `FEATURE_GROUND_ZONE` (`~`), Codex/log wording, and §11.6 guards (`EFFECT_POTENCY_CASES.createZone`, `combat.zones`, `probesByKind.feature`, `test/sim/zones.test.ts`).

## Log
- 2026-12-04: Created from Nate's answer on the M4 class design page (question 7).
- 2026-12-05: Rest-of-M4 plan (Nate): assigned to Gemini as its first item; idea → ready (all dependencies are done).
- 2026-12-05: Implemented ETH-209 (Ground zones, `STATE_VERSION` 45 → 46) on `eth-209-ground-zones`, merged `origin/main` through `cc16f32` (ETH-212 and ETH-217), and opened PR for review. Verified: `npm run check` green (179 files, 2231 tests), `npm run validate:content` (0 problems), `npm run build` clean, T0 sim compare vs `origin/main` (`cc16f32`) showed 0 delta across all gameplay metrics (20/20 state hashes differ only from `STATE_VERSION` bump and 2 new `BASELINE_RULES` rows), and 200-seed soak (`--cap 2000`, 392,759 steps) passed 198/200 (0 throws, 0 invariant failures, 0 round-trip failures; pre-existing stuck-storm seeds 68 and 120 failed identically as on `main`). Status `pending-review`.
- 2026-12-05: Two review rounds on PR #174. `dc04f54` fixed the first round's 7 points. Claude verified it: `npm run check` green (2237 tests), T0 metrics identical to `main`, and a 20-seed smoke run with temporary zone abilities (zones cast, pulse and expire cleanly). Merged as `f11d60d` on Nate's word. Status done. The second round's 4 points (speed, `'both'` friendly fire, seeking helpful zones, log gate) carry over to ETH-219.
