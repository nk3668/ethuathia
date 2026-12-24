---
id: ETH-401
title: Show which quiet toggle button is selected
type: bug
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
A pressed `ghost` button looks pressed, so the player can see which log filter, Codex filter or map control is on.

## Why
In `kit/Button.module.css` `.ghost` comes after `.pressed` and overrides its fill, so the selected log filter looks like the others until it is hovered.

## Acceptance criteria
- [x] A pressed ghost button is clearly marked, not by color alone, at rest, on hover and with keyboard focus.
- [x] Checked on the log filters, Codex filters, Stats outcome filter, map Legend, auto-pause button and Possess.

## Notes
- Predates ETH-396, whose builder found it.

## Log
- 2026-12-23: Filed from the ETH-396 build. Nate put it in Wave UI-2 the same day.
- 2026-12-23: Ready for Wave UI-2 (branch m56-ui-wave-2). Starts when a builder is free.
- 2026-12-23: Built on branch eth-401-pressed-ghost. A pressed ghost button gets a `--bg-hover` fill and an accent underline, fixed in the kit's Button. Checked in the browser on every place listed; Possess is not a ghost button and keeps the accent fill.
- 2026-12-23: Merged into `m56-ui-wave-2` in #379 on Nate's go-ahead. Gemini reviews the whole wave before it goes to `main`.
