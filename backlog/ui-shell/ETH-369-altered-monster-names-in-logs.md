---
id: ETH-369
title: Name altered monsters in full in the remaining log lines
type: bug
status: idea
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
- [ ] The highlights for meeting someone (`met`) and for an out-of-depth monster (`oodSighted`) use the shown name.
- [ ] A cause of death that names a monster (`causeText`) uses the shown name where the event has it.
- [ ] Moments saved before the change still read correctly.
- [ ] Tests cover a variant, a Roused monster and a named foe.

## Notes
- **Overlap with ETH-288 (milestone `later`):** that item owns `fellBy`, `nearDeath`, `rareMet`, `pushedBack`, the AI's `nameOf` and `throwOrderRedirected`, and how `who()` treats uniques. This item covers only the lines above. The two could be built together.
- The text is in `src/ui/shell/logText/combat.ts`. Chronicle moments store def and template ids only, so a title needs to be stored with the moment. That may change state hashes, as in ETH-355; if so, show that only text differs.

## Log
- 2026-12-22: Filed at Nate's request after Wave 6, as a candidate for Wave 7.
