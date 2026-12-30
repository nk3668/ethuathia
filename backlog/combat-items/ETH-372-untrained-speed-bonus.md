---
id: ETH-372
title: Decide whether an untrained wearer keeps an item's full Speed bonus
type: bug
status: done
priority: P3
milestone: M6.1
epic: combat-items
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-30
---

## Summary
A wearer who isn't trained with an item gets half its flat bonuses but all of its Speed bonus.

## Why
Training halves only flat (`add`) bonuses, and gear changes Speed by another operation. The tooltip says "half its bonuses", so the number shown to the player and the rule disagree.

## Acceptance criteria
- [x] The spec decides whether training reduces Speed bonuses, and by how much.
- [x] The tooltip, the training text and the AI's gear weighing all match what combat applies.
- [x] Tests cover trained, untrained and unfit wearers of a Speed item.

## Spec (approved by Nate, 2026-12-30)
**In short:** training treats a percentage bonus like any other. An untrained wearer keeps half of it, and an unfit one keeps none.

**Nothing changes in play today.** The only Speed bonus on gear is Windstride, which goes only on boots, and boots have no training family, so everyone counts as trained with them. The rule matters once a weapon, shield or body armor gives Speed, for example a new legendary in M6.2.

**The rule**, for an item's percentage (`mul`) bonuses:
- The item's multipliers for a stat are multiplied together first, as flat bonuses are summed first. Only a net above 1 is reduced.
- Untrained keeps half of the bonus (+4% becomes +2%, with no rounding). Unfit keeps none. Penalties stay in full. Trained and Gifted are unchanged.

**The change** (`src/sim/items/training.ts`): `positiveBonuses` and `trainingPenalty` also handle `mul` modifiers. The penalty is a `mul` part of kept / net, credited to training like the flat one. Combat, the tooltip and the AI's comparison all read this property, so none needs logic of its own.

**Left out:** conditional bonuses and triggers, such as legendary effects, are not reduced by training, as now.

**Text:** "rounded down" applies to flat bonuses only, in `src/content/proficiency.ts`, `src/ui/codex/attributeText.ts` and the comments. The note on training in `src/content/gearCoverage.ts` is corrected.

**Tests** (`test/sim/training.test.ts`, with a test-only weapon or armor that gives Speed):
- Trained, untrained and unfit wearers; a Speed penalty kept in full; a bonus and a penalty on one item netted first.
- The stat parts name the training source, and the AI's weighing equals what combat applies.
- An unidentified Speed bonus stays hidden from the AI and tooltip, but is halved in combat.

**Runs:** T0, 20 seeds in both dungeons, must match the base exactly.

**Saves:** no format change.

**Not chosen:** keeping Speed in full and changing the text; or dropping the item and having the content check refuse Speed on gear that needs training.

## Notes
The rule is in `src/sim/items/training.ts` (`positiveBonuses`). Found in the ETH-363 build (M5.6 Wave 8). Changes balance if the bonus is reduced.

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
- 2026-12-28: Planned for M6.1 wave 5, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Started in M6.1 wave 5 with ETH-457 and ETH-336 (Codex). Branch and worktree `eth-372`, from `m61-wave-5`. No current gear can trigger the bug. Nate chose to halve percentage bonuses like the rest and approved the spec above.
- 2026-12-30: Built on 8a575e43 and opened [PR #493](https://github.com/nk3668/ethuathia/pull/493) into `m61-wave-5`. Scope and evidence checked, no findings. T0 is identical in both dungeons, solo and party of 4, 20 seeds each. 6,741 of 6,742 tests pass; `test/tools/forks.test.ts` timed out and passes when run alone. An untrained hatchet's tooltip and Codex hint show the new text in the browser, with no console errors. Beyond the spec: multipliers in gear text are rounded to 4 decimals. Known gap: the stat tooltip rounds multipliers to 2 decimals, so a halved +4% would be listed as ×1.04 and ×0.98 for a total of ×1.02. High priority (gear AI): the peer review comes with the wave PR.
- 2026-12-30: Gemini approved [#496](https://github.com/nk3668/ethuathia/pull/496#issuecomment-8234232954) at bc6bee02. Its suggestion, a stale example in the `trainingText` comment, is fixed in 06164c54.
