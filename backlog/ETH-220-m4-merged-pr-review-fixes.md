---
id: ETH-220
title: "M4 review fixes: ETH-218 talent mechanics, ETH-038 class fit and ETH-214 stuck behind fighters"
type: bug
status: done
priority: P2
milestone: M4
epic: none
size: M
depends_on: [ETH-218, ETH-038, ETH-214]
assignee: antigravity
created: 2026-12-06
updated: 2026-12-06
---

## Summary
Addresses post-merge review findings from merged M4 PRs **#177 (`ETH-218` talent mechanics)**, **#178 (`ETH-038` class fit for tactics)**, and **#180 (`ETH-214` hold behind fighting allies / boxed-in rest)**. (PR #179 `ETH-213` had no open issues.)

## Why
PRs #177–#180 merged in rapid succession on 2026-12-06. Post-merge code review identified several correctness bugs, state-sparsity / invariant edge cases, UI sync gaps, and missing regression tests that affect M4 talent trees (`ETH-200` to `ETH-204`), mid-run tactics changes, and boxed-in natural recovery. Fixing them together keeps `main` clean.

## Acceptance criteria

### ETH-218 — Talent mechanics (PR #177)
- [x] **`abilityProblems` (`src/content/abilities.ts`):** Allow empty `effects: []` when `def.intercept !== undefined` (so intercept-only `selfWouldFall` abilities validate without a dummy effect).
- [x] **Sparse state cleanup (`src/sim/abilities/killCut.ts`, `src/sim/abilities/state.ts`):** Delete empty `actor.cooldowns` in `cutCooldownsOnKill` when the last cooldown drops to 0 (matching `tickCooldowns`), and flag an empty `actor.floorUses` object in the `combat.abilities` invariant.
- [x] **`removeStatus` zone polarity, invariant & monster alert (`src/sim/combat/zones.ts`, `src/sim/abilities/cast.ts`):**
  - Classify `removeStatus` zone polarity by inspecting explicit `statuses` against `STATUSES.get(id).harmful` when `which` is unset (stripping helpful statuses is harmful).
  - Validate `removeStatus.statuses` entries against `STATUSES` in `zoneInvariantProblems`.
  - Alert unaware hostile monsters (`stirred`) when `removeStatus` strips helpful buffs in `runCast` and `pulseZonesOnFloor`.
- [x] **Prepare talent tooltips & detail (`src/ui/codex/renderers/talent.tsx`, `src/ui/prepare/components/TalentsPanel.tsx`):** Show generated grant/conditional summaries under `node.description` in both the hover `<Tooltip>` and `TalentNodeDetail`.
- [x] **Conditional bonus math, wording & tests (`src/sim/combat/strike.ts`, `src/sim/combat/conditional.ts`, `src/content/conditions.ts`, `src/ui/shell/logText/combat.ts`):**
  - Include `add` in the base passed to `bonusEntries` for accuracy and in `conditionalEffect` when reporting combined `add` + `mul` bonuses.
  - Handle negative `add` wording cleanly in `amountText` (`healing`) and `bonusApplied`.
  - Add missing tests: `logText.test.ts` (`attacked.bonuses`, `selfWouldFall` `abilityTriggered`, `cooldownCut`, `bonusApplied`, `statusRemoved` with `source`), Guard-redirect conditional check, `def.strike` ability conditional bonus, and `actor.floorUses` save/load round-trip.

### ETH-038 — Class fit for tactics (PR #178)
- [x] **Mid-run `setTactics` vital clamping (`src/sim/stats/getStat.ts`, `src/sim/ai/tacticsCommand.ts`):** Clamp vitals after `applyTactics` in `setTactics` (so losing `Good fit: +2 MP` from `Warden`/`Healer` never exceeds max MP), and delete `actor.mpClock` in `clampVitals` when `actor.mp >= maxMp`.
- [x] **`Skirmisher` urgent yields (`src/sim/combat/shoot.ts`):** Include `habitYields(ctx)` in `COND_SHOT_CLEAR` so a `Skirmisher` yields to leaving harmful ground zones, drinking needed healing, or dropping overload weight.
- [x] **`HABIT_BODYGUARD` healer detection (`src/sim/combat/habitRules.ts`):** Match any role containing `act.tend_ally` (covering both `ROLE_HEALER` and `ROLE_WARDEN`) instead of hardcoding `ROLE_HEALER.id`.
- [x] **Prepare `slotPicks` talent pruning (`src/ui/prepare/components/TacticsPanel.tsx`):** Filter `pick.tactics` through `playablePicks` with the slot's class and current talents so unspending a talent-gating node immediately falls back in the UI and `captureCurrent`.
- [x] **Fit formatting & schema guard (`src/content/tacticFit.ts`, `src/content/tactics.ts`):** Format stat labels cleanly in `bonusText` (e.g. `+2 MP`) and reject duplicate class ids across a tactic's `favors` entries in `TACTIC_KIND`.

### ETH-214 — Hold behind fighters & boxed-in rest (PR #180)
- [x] **`checkBoxedIn` natural recovery window & clear (`src/sim/ai/engine.ts`, `docs/ARCHITECTURE.md`):** Increase `BOXED_STUCK_TURNS` to `13` (strictly above `RECOVERY_INTERVAL = 12`) so resting starting on `12k + 1` never false-positives before the first natural recovery tick, and clear `boxedIn`/`boxedCheck` when `!isBoxedIn(ctx)`. Verify with real natural recovery in `test/sim/escape.test.ts`.
- [x] **Melee-past-caster swaps (`src/sim/ai/navigate.ts`):** Allow a melee hero (`!wieldsRanged(actor)`) to swap past a fighting ally who is casting (`act.cast_ability`) or shooting (`act.shoot`), even if the caster wields a staff rather than a ranged weapon.

## Notes
- PR #179 (`ETH-213`) was reviewed alongside #177, #178, and #180 and had no open bugs or follow-up items.

## Log
- 2026-12-06: Created from Gemini (Antigravity) post-merge review of PRs #177 (`ETH-218`), #178 (`ETH-038`), #179 (`ETH-213`), and #180 (`ETH-214`), and pulled immediately into `eth-220-review-fixes`.
- 2026-12-06: Fixed all items and merged `origin/main` (including PR #176 `ETH-219`). Moved to `pending-review`.
- 2026-12-06: Reviewed by Claude on PR #182: every fix checked against the code and its tests, `npm run check` green, T0 (20 seeds, solo and a 3-class party) identical to main in metrics and state hashes. Marked `done` and merged.
