---
id: ETH-400
title: Keep enough visible lines in the log
type: bug
status: done
priority: P2
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-396]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
The log keeps its recent lines by what it can show, so the All filter always has a useful history.

## Why
`simStore.events` holds the last 500 sim events, moves and waits included. With routine AI lines hidden (ETH-396), All can be left with very little: one early sample had 2 lines.

## Acceptance criteria
- [x] All keeps at least the last 100 lines it has shown in the run, however many moves and decisions came between them.
- [x] The other filters keep at least as much as today, and repeat folding is unchanged.
- [x] The map effects, auto-pause and party cards that read `simStore.events` behave as before.
- [x] Memory stays bounded in a long run, and a test covers a run longer than the buffer.

## Notes
- Likely shape: a second bounded buffer for events that make a visible, non-routine line.

## Log
- 2026-12-23: Filed from the ETH-396 build. Nate put it in Wave UI-2 the same day.
- 2026-12-23: Ready for Wave UI-2 (branch m56-ui-wave-2). Starts when a builder is free.
- 2026-12-23: Built. `simStore.allLog` folds every batch into the All lines and keeps the last 500, apart from the 500 raw events. In one seeded run (52,633 events) the raw buffer alone left All 13 lines.
- 2026-12-23: Merged into `m56-ui-wave-2` in #380 on Nate's go-ahead. Gemini reviews the whole wave before it goes to `main`.
