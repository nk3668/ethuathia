---
id: ETH-401
title: Show which quiet toggle button is selected
type: bug
status: in-progress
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
- [ ] A pressed ghost button is clearly marked, not by color alone, at rest, on hover and with keyboard focus.
- [ ] Checked on the log filters, Codex filters, Stats outcome filter, map Legend, auto-pause button and Possess.

## Notes
- Predates ETH-396, whose builder found it.

## Log
- 2026-12-23: Filed from the ETH-396 build. Nate put it in Wave UI-2 the same day.
- 2026-12-23: Ready for Wave UI-2 (branch m56-ui-wave-2). Starts when a builder is free.
