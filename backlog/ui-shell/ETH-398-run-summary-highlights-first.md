---
id: ETH-398
title: Lead the run summary with unlocks, earnings and best moments
type: feature
status: done
priority: P2
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-384]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
The run summary opens with what the run unlocked and earned and its best moments. The combat tables are folded, and the floor reached shows once.

## Why
The summary is where a run pays off (`CLAUDE.md` §2), but the combat tables sit above the earnings, and the floor reached appears in the facts line, the chips and the track.

## Acceptance criteria
- [x] The first screen shows the outcome and cause, unlocks, banked and lost currency, and the best moments.
- [x] Combat comparison and per-floor tables are folded behind a labelled control, and nothing shown today is lost.
- [x] Floor reached and turns each show once above the fold.
- [x] Runs opened from the history use the same order.
- [x] Tests cover the order and the folded parts. `docs/VISUAL-DESIGN.md` matches.

## Notes
- `RunSummary.tsx` is 599 lines: split it before adding to it.
- ETH-227 later adds its goal line here.

## Log
- 2026-12-23: Filed from Nate’s approved UI idea 6. Planned for Wave UI-2.
- 2026-12-23: Started in Wave UI-2 (branch m56-ui-wave-2) after Nate settled the open choices.
- 2026-12-23: Built on branch eth-398-run-summary: `RunSummary.tsx` split into parts, the new order and the floor and combat fold. Checked in the browser at 1600x950 on a wiped run, live and from Stats. Awaiting review.
- 2026-12-23: Merged into `m56-ui-wave-2` in #377 on Nate's go-ahead. Gemini reviews the whole wave before it goes to `main`.
