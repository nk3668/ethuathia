---
id: ETH-391
title: Name monsters in the status lines of the log
type: bug
status: idea
priority: P3
milestone: M6.1
epic: ui-shell
size: S
depends_on: []
created: 2026-12-23
updated: 2026-12-24
---

## Summary
When a monster gains or loses a status, the log shows its number instead of its name, such as "#225 is Stunned (1 turn)."

## Why
Every log line should say who it is about. The player has no way to look up a number.

## Acceptance criteria
- [ ] Status lines about a monster use its name, as the combat lines do, including uniques and altered monsters.
- [ ] The same for a monster opening a door ("#74 opens a door."), and any other line that can fall back to a number.
- [ ] Lines about party members read as before.
- [ ] A test covers a monster in each status line.

## Notes
- `src/ui/shell/logText/stats.ts` calls `nameOf(e.actor)`, and `LogPanel.tsx` only knows the party's names, so any other id falls back to `#id`.
- The combat lines use `who()` with the monster's def from the event. The status events may need to carry it too. ETH-369 did the same for other lines.


## Log
- 2026-12-23: Found in the Wave 15 browser check. Older than the wave. Not placed in a wave yet.
- 2026-12-23: Widened to the door line, seen in the Wave 16 browser check.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
