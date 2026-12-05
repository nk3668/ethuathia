---
id: ETH-209
title: Ground zones - lasting effects on floor tiles that act on whoever stands in them
type: feature
status: ready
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
- [ ] Spec reviewed by Nate before building (spec gate): the zone shape (radius around a tile), duration, who it affects (allies, foes or both), and stacking when zones overlap
- [ ] Zones are run state on a floor: saved, invariants registered, a `STATE_VERSION` bump. They tick with the floor's turns and expire.
- [ ] An ability effect creates a zone (ETH-037 effect kinds); each turn, everyone in it gets its effect or status (ETH-199 statuses)
- [ ] The map draws zones without hiding glyphs, with a pattern or outline so color isn't the only sign; hover inspect names the zone and its turns left (`CLAUDE.md` §8)
- [ ] The AI knows about zones: allies step into a helpful zone when hurt and nearby, and out of a harmful one. The trace says why.
- [ ] Codex, tooltip and log text. Sim tests with a fixed seed and a hand-built map. T0 identity check (nothing creates zones yet), so 0 hash diffs apart from the version bump.

## Notes
- **Owner: Gemini** (Nate, 2026-12-05), its first item of the rest of M4, followed by ETH-200 and ETH-173. Gemini writes the spec for Nate, then builds.
- Monster AI avoiding harmful zones can wait for a monster that uses them.
- It unblocks ETH-200 (Banner of the Guild) and ETH-204 (the Wellspring capstone).

## Seams
- **The Effect union, `src/content/bundles.ts` and `src/sim/stats/effects.ts` (`runEffect`):** ETH-218 (talent mechanics, Claude) adds its effect kinds there at the same time. Add the zone kind as its own union member and `runEffect` case. Whichever PR lands second merges main and keeps both.
- **`STATE_VERSION` in `src/sim/state.ts`** (45 on main): bump it, and re-bump on merge if another item has bumped it first.
- **`src/sim/abilities/cast.ts` and `useWhen.ts`:** ETH-212 (review fixes) edits these first. Merge main after it lands.
- **The map renderer and hover inspect** are yours alone for now.

## Log
- 2026-12-04: Created from Nate's answer on the M4 class design page (question 7).
- 2026-12-05: Rest-of-M4 plan (Nate): assigned to Gemini as its first item; idea → ready (all dependencies are done).
