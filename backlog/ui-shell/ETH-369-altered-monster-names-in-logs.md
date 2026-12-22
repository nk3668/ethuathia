---
id: ETH-369
title: Name altered monsters in full in the remaining log lines
type: bug
status: done
priority: P3
milestone: M5.6
epic: ui-shell
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-22
---

## Summary
Some log lines still name a monster by its plain kind and leave out its variant, its own name or "Roused".

## Why
ETH-355 made Roused names readable, but these lines don't use the shown name, so one monster can be called two different things in the log.

## Acceptance criteria
- [x] The "is in the way" and "cannot swap places" messages (`describe` in `src/sim/coreActions.ts`) use the monster's shown name.
- [x] The highlights for spotting and slaying an elite (`eliteSighted`, `eliteSlain`) include a title such as "Roused". Today they are built from the variants only.
- [x] The highlights for meeting a rare unique (`rareMet`, shared with ETH-288) and for an out-of-depth monster (`oodSighted`) use the shown name.
- [x] A cause of death that names a monster (`causeText`) uses the shown name where the event has it.
- [x] Moments saved before the change still read correctly.
- [x] Tests cover a variant, a Roused monster and a named foe.

## Spec (Nate, 2026-12-22)
Built with [ETH-288](ETH-288-unique-and-template-monster-names-in-logs.md) in one PR.
- A chronicle entry gets an optional `shown` name, stored only when it differs from the plain kind. It is not keyed by entity id, because the run history drops monster ids. The history schema keeps it.
- Entries saved without it read as they do today, so there is no migration.
- `causeText` looks unreachable for monsters, since every kill by a monster has a killer. Confirm that and note it here instead of adding a field.

## Notes
- **Overlap with ETH-288 (milestone `later`):** that item owns `fellBy`, `nearDeath`, `rareMet`, `pushedBack`, the AI's `nameOf` and `throwOrderRedirected`, and how `who()` treats uniques. This item covers only the lines above. The two could be built together.
- The text is in `src/ui/shell/logText/combat.ts`. Chronicle moments store def and template ids only, so a title needs to be stored with the moment. That may change state hashes, as in ETH-355; if so, show that only text differs.
- **What changes in the run state:** text only. Entries about a monster whose name differs from its plain kind gain `shown`, a picked throw order at one gains `targetShown`, and trace reasons about a unique drop the article; plain monsters add no keys.
- **`causeText` (checked):** no `killActor` call gives a monster cause with no killer, so no field was added. `cast.ts` and `strike.ts` always pass the striker; `reapDead` with no killer passes `combat.unknown` or a status id; a ground zone with no hostile owner passes its source, which is an ability id (only abilities create zones). So `causeText` is unchanged, and the cause-of-death lines that can name a monster (`fell` and its chronicle moment) use the shown name.

## Log
- 2026-12-22: Filed at Nate's request after Wave 6, as a candidate for Wave 7.
- 2026-12-22: Placed in M5.6 Wave 9 with ETH-288 (Nate). Corrected the spec: the `met` highlight is `rareMet`. Started on `eth-369-monster-names` from `m56-wave-9`.
- 2026-12-22: Built with ETH-288. Chronicle entries carry an optional `shown` name, kept by the run history; `describe` uses the shown name; tests in `test/ui/shownNames.test.ts`.
- 2026-12-22: 20 seeds in each of the three cohorts against `eb526f82`: turns, floors, stuck events and results are identical in all 60 runs. Every state hash moved. Comparing the final states field by field shows only text: 733 added `shown` names and 10 AI memory strings where a unique lost its article. 4,074 tests, typecheck and lint pass.
- 2026-12-22: Done in PR [#338](https://github.com/nk3668/ethuathia/pull/338) into `m56-wave-9`.
