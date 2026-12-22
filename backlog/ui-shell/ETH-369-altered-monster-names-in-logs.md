---
id: ETH-369
title: Name altered monsters in full in the remaining log lines
type: bug
status: in-progress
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
- [ ] The "is in the way" and "cannot swap places" messages (`describe` in `src/sim/coreActions.ts`) use the monster's shown name.
- [ ] The highlights for spotting and slaying an elite (`eliteSighted`, `eliteSlain`) include a title such as "Roused". Today they are built from the variants only.
- [ ] The highlights for meeting a rare unique (`rareMet`, shared with ETH-288) and for an out-of-depth monster (`oodSighted`) use the shown name.
- [ ] A cause of death that names a monster (`causeText`) uses the shown name where the event has it.
- [ ] Moments saved before the change still read correctly.
- [ ] Tests cover a variant, a Roused monster and a named foe.

## Spec (Nate, 2026-12-22)
Built with [ETH-288](ETH-288-unique-and-template-monster-names-in-logs.md) in one PR.
- A chronicle entry gets an optional `shown` name, stored only when it differs from the plain kind. It is not keyed by entity id, because the run history drops monster ids. The history schema keeps it.
- Entries saved without it read as they do today, so there is no migration.
- `causeText` looks unreachable for monsters, since every kill by a monster has a killer. Confirm that and note it here instead of adding a field.

## Notes
- **Overlap with ETH-288 (milestone `later`):** that item owns `fellBy`, `nearDeath`, `rareMet`, `pushedBack`, the AI's `nameOf` and `throwOrderRedirected`, and how `who()` treats uniques. This item covers only the lines above. The two could be built together.
- The text is in `src/ui/shell/logText/combat.ts`. Chronicle moments store def and template ids only, so a title needs to be stored with the moment. That may change state hashes, as in ETH-355; if so, show that only text differs.

## Log
- 2026-12-22: Filed at Nate's request after Wave 6, as a candidate for Wave 7.
- 2026-12-22: Placed in M5.6 Wave 9 with ETH-288 (Nate). Corrected the spec: the `met` highlight is `rareMet`. Started on `eth-369-monster-names` from `m56-wave-9`.
