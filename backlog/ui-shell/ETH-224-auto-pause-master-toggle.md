---
id: ETH-224
title: "Master on/off switch for auto-pause"
type: feature
status: done
priority: P2
milestone: M4
epic: ui-shell
size: S
depends_on: [ETH-222]
assignee: claude
created: 2026-12-07
updated: 2026-12-07
---

## Summary
Auto-pause could only be turned off by unticking every highlight kind one by one. A master switch turns it off as a whole and keeps the chosen kinds for later.

## Spec
- `uiStore.autoPauseEnabled` (persisted, default on) and `setAutoPauseEnabled`; the persist version stays 1 and a missing field falls back to on.
- `watchAutoPause` does nothing while it is off.
- Options panel: an "Auto-pause" checkbox at the top of the fieldset. Off: the kind checkboxes stay editable, are dimmed, and a text note says they are kept but inactive.
- Top-bar popover: the same master toggle at the top. The trigger shows "off" text and its aria-label and tooltip read "Auto-pause off"; the pressed state and the count badge show only when on with at least one kind.
- No keyboard shortcut: `A` moves west while possessed (WASD), so it is not free in every mode.
- A UI preference only: nothing is written to the sim log. The tooltip explains it.

## Acceptance criteria
- [x] Master switch in the store, persisted and validated
- [x] Watcher ignores highlights while off
- [x] Options panel and top-bar popover toggles, with a text cue that does not rely on color
- [x] Tests for the default, persistence, watcher, popover and Options; `npm run check` passes

## Log
- 2026-12-07: Created. Requested by Nate while reviewing ETH-222/223.
- 2026-12-07: Implemented on `eth-224-auto-pause-master-toggle` (off `eth-223-in-run-combat-feel-awareness`); moved to `pending-review`.
- 2026-12-07: Reviewed and merged with ETH-222/223 on main; marked done.
