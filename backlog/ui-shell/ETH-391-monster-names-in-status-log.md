---
id: ETH-391
title: Name monsters in the status lines of the log
type: bug
status: idea
priority: P2
milestone: M6.1
epic: ui-shell
size: S
depends_on: []
created: 2026-12-23
updated: 2026-12-26
---

## Summary
When a monster gains, refreshes, or loses a status (or opens a door), the log shows its number instead of its name, such as `"#225 is Stunned (1 turn)."` or `"#168 is Bleeding again, stacking (3 turns)."`

## Why
Every log line should say who it is about (`CLAUDE.md` §1). The player has no way to look up a number.

## Acceptance criteria
- [ ] No log line shows `#id` for a monster: statuses taking hold, refreshing and ending, a monster opening a door (`"#74 opens a door."`), and any other line that uses `nameOf` for an actor that may be a monster.
- [ ] Monsters are named as combat lines name them, including uniques, altered monsters, and variant names, and nothing hidden is given away.
- [ ] Lines about party members read as before.
- [ ] A test words every event type with a `nameOf` that knows only the party, and fails on `#id` (covering each status line).

## Notes
- `src/ui/shell/logText/stats.ts` calls `nameOf(e.actor)`, and `LogPanel.tsx` only knows the party's names, so any other id falls back to `#id`.
- The combat lines use `who()` with the monster's def from the event. The status events may need to carry it too. ETH-369 did the same for other lines.
- Merged duplicate [ETH-419](ETH-419-monster-names-in-status-lines.md): ETH-414 fixed this for one line only (The Last Chandler's own), and its event fields can be reused here.

## Log
- 2026-12-23: Found in the Wave 15 browser check. Older than the wave. Not placed in a wave yet.
- 2026-12-23: Widened to the door line, seen in the Wave 16 browser check.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-26: Raised to P2 and merged duplicate [ETH-419](ETH-419-monster-names-in-status-lines.md) (exhaustive event-wording test and ETH-414 event fields) in the [M5.7 merge review](../M5.7-REVIEW.md).
