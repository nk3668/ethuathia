---
id: ETH-355
title: Fix the names and Codex text of Roused return-trip monsters
type: bug
status: done
priority: P2
milestone: M5.6
epic: codex-tooltips
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-22
---

## Summary
Monsters scaled up for the Underfold's return trip get awkward names, and the Codex says such monsters do not exist.

## Why
- `buildScaledLocalSurgeOverlay` (`src/sim/combat/encounterSurge.ts`) sets the title "the Roused" without a proper name. `nameOf` (`src/sim/ai/navigate.ts:217`) and `who` (`src/ui/shell/logText/combat.ts`) lowercase the whole name and add an article, giving "the gloam rat the roused".
- The Codex dungeon entry (`src/ui/codex/renderers/dungeon.tsx`, "Climb out") says "No monster's base stats grow". In the Underfold a floor 1 local on a full 25-floor return gains 96 HP, 20 damage, 8 accuracy and 8 armor.

## Acceptance criteria
- [x] Log, trace, inspect and death text read naturally, alone and with templates (for example "the roused gloam rat").
- [x] The Codex explains Roused monsters for dungeons with a `localShare` and keeps the current sentence only where it is true.
- [x] A text test covers a Roused monster in the log and as a cause of death.
- [x] The `surgeFloor` doc comment sits above `surgeFloor` again.

## Spec
Approved by Nate, 2026-12-22.

- A title on a monster with no own name reads in front, without its leading "the": "Roused gloam rat", "Roused venomous gloam rat" (before the template prefixes). An own name (or a unique) keeps its title behind it. Display only: the overlay, `STATE_VERSION` and saves' monster data are unchanged.
- The Codex "Climb out" hint keeps "No monster's base stats grow" only for dungeons with no `surge.localShare`. For the others it explains Roused groups, their scaling per point of Danger (named constants in `encounterSurge.ts`) and where the other pursuers come from, without the rolled depth or unreached strata.
- The `surgeFloor` doc comment goes back above `surgeFloor`, covering ETH-358.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-22: Wave 6, on `m56-wave-6` with ETH-342. Nate approved the spec.
- 2026-12-22: Done. `npm run check` parts pass (typecheck, lint, 3985 tests). 20-seed compare against `27080bd7`: Old Delve defaults 20/20 identical hashes. Progressed Underfold 17/20 identical; seeds 2, 4 and 6 differ only in text kept in run state (AI memory threat names and intent detail), checked by running both builds in lockstep: events and state match once "roused" is removed, and every reported metric and spawn count is unchanged. Peer-review priority: High, because state hashes change.
- 2026-12-22: A Roused monster with a Danger gap of 0 was considered: it can't occur in real play, because the surge only runs on floors above the deepest reached.
- 2026-12-22: Text saved before this change (corpse names, death records) keeps the old wording.
- 2026-12-22: PR [#325](https://github.com/nk3668/ethuathia/pull/325) into `m56-wave-6`. Self-review of `a87412a1` found no issues in scope. With ETH-342 merged in, 4,000 tests, typecheck and lint pass. Known gap, reported to Nate: the top bar's floor tooltip also says no base stats grow, which is false in the Underfold; fixing it needs the run's dungeon in the snapshot. Nate authorized merging this wave's item PRs into the wave branch. Next: ETH-359, then ETH-360; no wave is agreed yet.
