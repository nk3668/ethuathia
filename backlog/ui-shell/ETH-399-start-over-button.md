---
id: ETH-399
title: Add a Start over button that deletes the save, with a confirm dialog
type: feature
status: idea
priority: P2
milestone: M5.6
epic: ui-shell
size: S
depends_on: []
created: 2026-12-23
updated: 2026-12-23
---

## Summary
A clearly named "Start over" button deletes the player’s save after a confirm dialog and begins a new game.

## Why
Nate asked for it on 2026-12-23. The game can already do this through Options, Save, "Hard reset…", but the name and place make it hard to find, and it confirms in the same row instead of a dialog.

## Acceptance criteria
- [ ] A "Start over" button in the Save section of Options replaces "Hard reset…".
- [ ] It opens a modal dialog that says what will be deleted (town, currencies, roster, records, saved loadouts and builds) and that it can’t be undone.
- [ ] The dialog offers "Export a backup first", a clearly dangerous "Delete save and start over", and Cancel. Focus starts on Cancel, and Escape cancels.
- [ ] Confirming deletes the save, ends any run in progress without banking it, and opens the first-run Prepare screen. Restarting the game doesn’t bring the old save back.
- [ ] It also works when the save failed to load.
- [ ] Tests cover confirming, cancelling, a run in progress and a failed save. `docs/VISUAL-DESIGN.md` matches.

## Notes
- Build on `profileStore.hardReset`. Check that nothing writes the old profile back afterwards, such as an autosave or the end of the run in progress.
- Open: whether display and sound options survive (suggested: yes, only progress is deleted), and whether first-run tips show again (suggested: yes).

## Log
- 2026-12-23: Filed at Nate’s request. Planned for Wave UI-2.
