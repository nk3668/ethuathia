---
id: ETH-291
title: "Fix possessed UI status/floor-use parity, export OrderStashCommand, and clean up dead code/tooltips"
type: chore
status: idea
priority: P3
milestone: later
epic: ui-shell
size: S
depends_on: [ETH-035, ETH-155, ETH-204, ETH-206, ETH-245]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Polish possessed targeting/chip parity, export OrderStashCommand in CoreCommand/src/sim, fix Gear first OptionTooltip copy, and remove unused proficiency exports.

## Why
Five small parity and cleanup items across M4–M5.1: (1) `targetEval.ts` ignores talent-added `addEffects` statuses (`Drowning Grip`, `Shield of Ice`, etc.) in tactical warnings; (2) `PartyAbilities.chipState` ignores `view.usedThisFloor` on active `oncePerFloor` abilities (`Call Back`), showing `'cooldown'`/`'low-mp'` instead of `'blocked'`; (3) `OrderStashCommand` is registered in `CORE_COMMANDS` (`src/sim/coreCommands.ts:52`) but omitted from `CoreCommand` and `src/sim/index.ts`; (4) `ACT_USE_IDENTIFY` has an unreachable `plain?.item !== target.item` hit-credit branch and `OptionTooltip` prints `"This run: it changes nothing by itself."` for parameter habits (`def.params !== undefined`); and (5) `classTrainedIn` and `TRAINING_LEVEL_NAMES` in `src/content/proficiency.ts` have zero callers.

## Acceptance criteria
- [ ] Expose resolved `appliedStatuses` on `AbilityView` for `targetEval` warnings and handle `view.usedThisFloor === true` in `PartyAbilities.chipState`.
- [ ] Include `OrderStashCommand` in `CoreCommand` and export it from `src/sim/index.ts`, replacing internal imports / `as unknown as Command` casts.
- [ ] Update `OptionTooltip` for parameter habits (`def.params !== undefined`), remove the dead `ACT_USE_IDENTIFY` branch, and remove unused `classTrainedIn` and `TRAINING_LEVEL_NAMES` exports.

## Notes
Source: PR #163 (`ETH-035`, `S1-03`), PR #195 (`ETH-204`, `S3-03`), PR #188 (`ETH-206`, `S4-03`), PR #205 (`ETH-155`, `S6-05`), and PR #231 (`ETH-245`, `S9-06`).
- Files: `src/ui/input/targetEval.ts:25-77`, `src/sim/snapshot.ts:120-133, 246-260`, `src/ui/shell/PartyAbilities.tsx:17-32`, `src/sim/coreCommands.ts:30, 52`, `src/sim/index.ts:47-48`, `src/sim/items/rules.ts:443-455`, `src/ui/tactics/OptionTooltip.tsx:56-62`, `src/content/proficiency.ts:25, 61-63`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
