---
id: ETH-311
title: Add the Ember Glassworks, a fire-vented bonus section with a temporary lantern-fire buff
type: content
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376]
created: 2026-12-22
updated: 2026-12-24
---

## Summary
A bonus section (ETH-293) opened by the **Flue Charts** chart (proposed for ETH-292's open slot 2, with Lost Chart **The Glassblower's Folio** carried by **The Sump Matron** in the Drowned Cisterns — washed down from the upper glassworks into the sump). Behind a soot-blackened iron furnace shutter lies an abandoned subterranean glasshouse built over natural fire-vents where lantern-lenses and phials were blown from molten sand. Twin annealing catwalks flank fire-vented pits and raised hearth-piers on the way to the **Heart-Furnace** deck holding the **Ever-Burning Brazier**, an ETH-116 encounter that cauterizes harmful statuses, grants every survivor a temporary **Hearth-Kindled** lantern-fire buff, and pays Chart Fragments.

## Why
Gives the Reach set a high-heat, fire-vented gauntlet and its first **temporary offensive/sight buff + cleanse** reward. Unlike the Elder Grove (which heals HP and drops supplies) or the Silent Bellfoundry (which gives a permanent-for-run damage shield), the Ember Glassworks dares the party to fight through burning attrition and ember flares to carry lantern-fire out into the dark.

## Layout
About **38 × 22** tiles in the Old Delve, scaling up to **52 × 30** on the largest Underfold floors. Added to the right of or below the main floor (ETH-302).

```
##########################
+...#..................#.#
#...#..^^^..^^..^^^...#..#
#...#.^^p^^.^^.^^p^^..#..#
#...#..^^^..^^..^^^...#..#
#...#.....^^^^^^......#B.#
#...#..^^^..^^..^^^...#..#
#...#.^^p^^.^^.^^p^^..#..#
#...#..^^^..^^..^^^...#..#
#...#..................#.#
##########################
```
- `+` soot-blackened iron furnace shutter barred with damper-rods (gate)
- `^` fire-vented pits / grates (open heat channels separating the piers from the catwalks)
- `p` raised hearth-piers held by ranged/caster defenders
- `.` twin stone annealing catwalks along the north and south walls leading to the **Heart-Furnace** deck on the east end
- `B` the **Ever-Burning Brazier** (`ETH-116` encounter, `reach: 'adjacent'`, 1 use per section per run)

*(Sketch shows the arrangement, not the final scale; the built glasshouse is larger and carries twin 2–3 tile wide catwalks and a full Heart-Furnace deck at the far end.)*

## Acceptance criteria
- [x] **Fire-vented glasshouse layout & scaling:** Build an abandoned subterranean glasshouse with twin stone annealing catwalks along the north and south walls flanking central fire-vented pits/grates and raised hearth-piers, converging on a Heart-Furnace deck at the east end. Both catwalks connect back to the furnace shutter so there are always two clear routes in and out. Size starts around 38 × 22 in the Old Delve and grows up to 52 × 30 on the largest Underfold floors (ETH-302).
- [x] **Themed gate (ETH-303):** A soot-blackened iron furnace shutter barred with damper-rods, with its own glyph, silhouette, name and Codex text (never told apart by color alone).
- [x] **Scorching gauntlet & burning attrition:**
  - Place 5–6 floor-scaled guards in the Old Delve (scaling up with floor area): 2–3 ranged/caster defenders on the central hearth-piers (preferring `caster` or `support` monsters from the floor's own pool, falling back to floor-pool skirmishers/monsters when a shallow stratum has none) and 2–3 melee or skirmisher guards holding the twin annealing catwalks.
  - Defenders carry a lightweight **`template.ember_touched`** elite overlay: their hits ignite targets with the existing `status.burning` (2 turns, 2 HP/turn), and on engaging or dropping below half HP they vent a short-lived **Cinder Flare** ground zone (`createZone`, radius 1) that scorches anyone lingering in place.
- [x] **Ever-Burning Brazier encounter (ETH-116):** Placed on the Heart-Furnace deck (`reach: 'adjacent'`, 1 use per section per run). Tapping it uses ETH-116's party-wide `effects` plus ETH-300's Chart Fragment outcome:
  1. Cauterizes/purges all harmful statuses from every living party member on the floor (`removeStatus` with `which: 'harmful'`, extinguishing `status.burning` as well).
  2. Grants every living party member on the floor the timed helpful status **`status.hearth_kindled`** (**Hearth-Kindled**) for **150 turns**: **+2 Damage**, **+1 Accuracy**, **Speed ×1.15 (+15% speed)**, **+2 Sight** (carrying the glassworks' lantern-fire into the dark). Uses its own stacking group (`refresh`) so it stacks cleanly with food buffs, class buffs and the Bellfoundry's ward.
  3. Pays **7 Chart Fragments** (proposed; ETH-292 owns final pricing) once per section per run.
- [x] **One-time claim & entry rules:** Once used, the Brazier is spent for the run; revisiting, leaving or reloading never refreshes the buff, cleanse or Chart Fragments. AI follows the standard ETH-293 / ETH-303 stance rules (*Steady*, *Plunder*, *Reckless* enter; *Cautious* enters at ≥70% combined party HP; *Delve* and *Fall back* skip; possessed players act freely; retreat always wins).
- [x] **Codex, log & tooltips:** Add Codex entries for the Ember Glassworks, the Flue Charts chart, `template.ember_touched` and `status.hearth_kindled`, plus clear log lines and tooltips for the furnace shutter, Cinder Flare vents and Brazier effect.
- [x] **Tests:** Fixed-seed tests with hand-built maps verifying: both catwalk routes back stay passable; pier and catwalk guards draw from the floor's pool (with shallow-floor fallback); `template.ember_touched` applies `status.burning` (2 turns, 2 HP/turn) on hit and vents the radius-1 Cinder Flare zone on engaging or dropping below half HP; tapping the Brazier purges harmful statuses (including `status.burning`), grants `status.hearth_kindled` with exact modifiers and 150-turn duration, and stacks cleanly with food buffs and the Bellfoundry ward; Chart Fragments pay once only; reload and Rematch behave per ETH-302 / ETH-303.
- [x] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Spec (approved by Nate, 2026-12-24)
- **Section:** `section.ember_glassworks`, 38x22 beside the smallest floor to 52x30 beside the largest. Two catwalks 2 to 3 tiles wide run along the long walls from the entrance to the Heart-Furnace deck at the far end; the vents and piers lie between them. Both catwalks join at each end, so there are always two ways out, wherever the gate put the entrance.
- **Vents (Nate):** burning floor, a new terrain (`terrain.fire_vent`), built the way deep water is. It can be walked, seen and shot across. Entering a vent, or starting a turn on one, applies Burning for 2 turns. No item, feature or monster is placed on it.
- **Who avoids it:** the party's AI and ordinary monsters path around vents and cross only when there is no other way. Someone fleeing may cross. Ember-touched monsters are not burned by vents and cross freely.
- **Guards:** five, times `draft.scale`: two in five on the piers, the rest on the catwalks. Drawn from the floor's own pool: casters and supports first for the piers, then skirmishers, then anything; melee and skirmishers for the catwalks. Piers are plain floor ringed by vents, so a melee fighter can reach them by crossing.
- **Ember-touched:** `template.ember_touched`, never rolled outside this section. Its hits apply Burning for 2 turns. It vents a Cinder Flare at most twice: at its first blow given or taken, and when it first drops below half HP. Two new trigger kinds carry this, for any later content.
- **Cinder Flare:** a zone of radius 1 for 3 turns at the monster's tile, which burns adventurers only.
- **Brazier:** used once, from an adjacent tile. In this order it removes harmful statuses, grants Hearth-Kindled and pays 7 Fragments. It reaches every living member on the floor.
- **Hearth-Kindled:** `status.hearth_kindled`, 150 turns: +2 Damage, +1 Accuracy, Speed x1.15, +2 Sight. Its own stacking group, kept through stairs.
- **AI:** the shared section rules, with no new entry rule. After the Brazier the stance decides, as in other sections.
- **Chart:** Flue Charts, 15 Fragments, column 6. The Glassblower's Folio becomes The Sump Matron's own Lost Chart, in place of her spare.
- **Reserved names and glyphs:** `feature.furnace_shutter` `Æ` sealed, `æ` open; `feature.ever_burning_brazier` `Û` lit, `û` spent; vents `^`. Check each in the bundled font. ETH-046 (traps) needs another glyph than `^`.
- **Save impact:** none expected: a new terrain code and optional fields only. No `STATE_VERSION` bump.
- **Checks:** T0 with sections off, 20 seeds. The Underfold can differ in the Lost Chart of the Sump Matron only.

## Notes
- **Proposed ETH-292 / ETH-293 slot 2 assignment** (approved by Nate 2026-12-22):
  - **Chart:** Flue Charts — **15 Chart Fragments** to open, pays **7 Chart Fragments** per run (3 runs to repay).
  - **Lost Chart:** *The Glassblower's Folio*, carried by **The Sump Matron** (Stratum 2: The Drowned Cisterns — washed down from the upper glassworks into the sump).
- **Distinct from existing Reaches:**
  - *vs. Elder Grove:* Temporary offensive/mobility/sight buff + harmful-status purge, rather than HP healing and consumables.
  - *vs. Silent Bellfoundry:* Timed lantern-fire combat surge and burning-zone gauntlet, rather than dormant sentinels and a permanent-for-run damage shield.
  - *vs. Treasure Vault, Collapsed Survey, Trial Hall:* Neither a magic item drop, nor next-floor map reveal, nor a summoned champion for XP/Mastery.
  - *vs. ETH-312 (Cold Crucible):* Fire-vented glassworks gauntlet granting a timed offensive/sight buff and purge, rather than a cold-quench tethered boss fight that permanently upgrades equipped gear via a 2-choice forge.
- **Clean-room naming:** No word overlap with *Ash Kilns*, *Silent Bellfoundry*, *Cold Crucible*, or any other stratum or Reach.
- **Reuses existing systems:** `status.burning`, `createZone`, `removeStatus` (`which: 'harmful'`), ETH-116's party-wide `effects` target, and ETH-300's Chart Fragment outcome.
- `ETH-292` owns final Chart Fragment prices/payouts and `ETH-299` tunes the numbers (duration, stat bonuses, Cinder Flare damage/duration, guard counts).

## Log
- 2026-12-22: Drafted as The Sunken Stillhouse (water-themed), then replaced at Nate's request with The Ember Glassworks (fire-themed) for the reserved ETH-311 Reach slot (slot 2: Drowned Cisterns Lost Chart).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 17. Also depends on ETH-376, split from ETH-303. The design, chart names and prices still need Nate's approval.
- 2026-12-22: Nate approved the design, chart names and prices (Flue Charts 15, pays 7). ETH-292 and the bonus sections page updated. Still planned for Wave 17.
- 2026-12-24: Nate allowed merging this wave's item PRs into `m56-wave-17` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-24: Spec drafted. Nate decided: the vents are burning floor.
- 2026-12-24: Spec approved by Nate. Started on `eth-311-ember-glassworks`, from `m56-wave-17`; worktree `.claude/worktrees/eth-311`. Sonnet builder, Opus review. Peer review: High (terrain, pathing, rewards), waived for this wave (above).
- 2026-12-24: As built. All five (times scale) guards are ember-touched. Vent Burning ignores status resistance (a resisted 1-turn burn would end in the turn it was caught and never bite). The template is kept out of rolls by a new MonsterTemplateDef.section field. Goal maps charge a vent 40 (3 to someone fleeing). Glyphs as specified; all are in the bundled font.
- 2026-12-24: Review fix round. Anyone a vent burns now steps off rather than wait, rest or wander on one (act.leave_vent); flights and adventurers' walks that the burns would not survive take another way.
- 2026-12-24: Done in PR [#386](https://github.com/nk3668/ethuathia/pull/386) into `m56-wave-17`. A fresh-context Claude review of 86465830 found one blocker: nothing made the party's AI leave a fire vent, and five members in four of twelve runs burned to death on one. Fixed in cf322029 (`combat/ventAi.ts`) with the smaller findings. The same reviewer rechecked that commit on the same twelve runs: no deaths on vents, no stuck events, no blockers left.
- 2026-12-24: Decided by Claude, reported to Nate: someone fleeing or walking doesn't enter vents when the burn on the way would kill them, and a vent's Burning ignores status resistance (at 25% or more it would otherwise never bite). The survival check allows arriving with 1 HP. Any safety margin is left to ETH-299.
- 2026-12-24: Merged with ETH-312 in bda167be: one `MonsterTemplateDef.section` field and one helper, `rollsOnItsOwn`, serve both sections. Claude read that merge.
- 2026-12-24: T0 on bda167be, 20 seeds each, sections off, against 3274efea: Old Delve solo and a progressed party of four match in every state hash. In the Underfold the two new Lost Charts change what mini-bosses drop; in a scratch copy with only those undone, all 20 seeds match. `npm run check` passes on bda167be. Not yet looked at in the browser: planned on the merged wave.
- 2026-12-24: Checked in the browser on the merged wave (7fa93142): a Steady party crossed vents, stoked the brazier and gained Hearth-Kindled; vents, shutter, guards and log read correctly. No console errors.
