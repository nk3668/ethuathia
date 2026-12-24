---
id: ETH-410
title: Warn before a reload drops the run, or save and resume it
type: feature
status: idea
priority: P2
milestone: later
epic: saves-platform
size: M
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
The game has no mid-run load. Reloading or closing it during a run drops the run and opens Prepare, with no warning. Add a warning, or save the run and let the player pick it up again.

## Why
The run's earnings are lost, and what starting it changed stays changed, such as new adventurer records.

## Acceptance criteria
- [ ] Decided with Nate: a warning, a mid-run save, or both.
- [ ] The player is never surprised by losing a run to a reload or by closing the window.
- [ ] A resumed run, if there is one, settles exactly once.

## Notes
- The sim can already serialize a run, and `test/sim/sectionReload.test.ts` shows it goes on identically. Nothing in the app calls `deserialize`.
- From reading the code, not tested: town supplies packed for the run stay deducted after a reload.
- See ETH-309, which is about a run save that can't be loaded.
- Check the desktop window as well as the browser tab.

## Log
- 2026-12-24: Found in ETH-296 (Wave 18), filed at Nate's request. Not placed in a wave.
- 2026-12-24: From ETH-309: if runs get saved, also decide what happens to a run's at-risk currency when its save can't be loaded, and keep the run save apart from the town save.
