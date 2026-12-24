---
id: ETH-399
title: Add a Start over button that deletes the save, with a confirm dialog
type: feature
status: done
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
- [x] A "Start over" button in the Save section of Options replaces "Hard reset…".
- [x] It opens a modal dialog that says what will be deleted (town, currencies, roster, records, saved loadouts and builds) and that it can’t be undone.
- [x] The dialog offers "Export a backup first", a clearly dangerous "Delete save and start over", and Cancel. Focus starts on Cancel, and Escape cancels.
- [x] Confirming deletes the save, ends any run in progress without banking it, and opens the first-run Prepare screen. Restarting the game doesn’t bring the old save back.
- [x] It also works when the save failed to load.
- [x] Tests cover confirming, cancelling, a run in progress and a failed save. `docs/VISUAL-DESIGN.md` matches.

## Notes
- Build on `profileStore.hardReset`. Check that nothing writes the old profile back afterwards, such as an autosave or the end of the run in progress.
- Decided (Nate, 2026-12-23): the settings kept on this machine survive (log height, map camera, combat callouts, auto-pause choices), and the dialog says so. Auto-restart is part of the save, so it goes back to off. First-run tips show again, even ones dismissed earlier in the session.

## Log
- 2026-12-23: Filed at Nate’s request. Planned for Wave UI-2.
- 2026-12-23: Ready for Wave UI-2 (branch m56-ui-wave-2). Starts when a builder is free.
- 2026-12-23: Built on branch eth-399-start-over. The dialog is kit `ConfirmDialog` with `shell/StartOverDialog.tsx`; Start over replaces the sim host so nothing from the old run arrives; profile writes are now ordered. A failed write keeps the dialog open with Try again. Checked by tests (`test/ui/startOver.test.tsx`).
- 2026-12-23: Merged into `m56-ui-wave-2` in #378 on Nate's go-ahead. Gemini reviews the whole wave before it goes to `main`.
- 2026-12-24: Fixed Gemini’s three review findings on #381. A reset now reports the result of its own write, including when no store is bound. A write from the game that was replaced no longer sets the last-saved time, the error or the unsaved flag. A double click on the confirm button or on Try again acts once.
