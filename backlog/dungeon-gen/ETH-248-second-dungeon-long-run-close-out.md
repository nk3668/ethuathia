---
id: ETH-248
title: The Underfold long-run close-out - full measurements and cap fixes
type: chore
status: in-progress
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-253]
created: 2026-12-10
updated: 2026-12-17
---

## Summary
ETH-230's second half ("230b"): measure the finished Underfold and fix caps where a run cannot finish. It does not tune difficulty (ETH-166 does).

## Why
The relic is on the bottom floor, so a victory needs 21 to 25 floors down and back up. See the "Long runs" section of the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10).

## Acceptance criteria
- [ ] Full measurements at party 1 and 4 with `npm run sim -- --dungeon`: turns per floor and per run, whole-run limits and the auto-restart timer, return-trip wipe share against the 15 to 25% target, level by floor, Renown, Trophies and gold per wall-clock hour next to the Old Delve's, harness speed at the large floor sizes, and headless run time for time-away (ETH-128).
- [ ] Cap and surge fixes where a run cannot finish (area-scaled cap, per-dungeon `surge`, scaled stuck threshold if false stuck reports appear); anything that changes difficulty is left for ETH-166.
- [ ] Trim the deepest floor sizes if the report says so (Decision 1: for example 112x56 to 100x50).
- [ ] T0 identity check of the Old Delve; smoke runs at party 1 and 4 on the finished dungeon; report recorded in the Log.

## Notes
- Repeats the first report ETH-230 recorded on halls-only placeholders.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-15: Replanned to M5.5 Wave 7 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 9, was Wave 7 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 9 (branch `eth-248-underfold-long-runs` from `m55-wave-9`), alongside ETH-294 and ETH-329 (Nate: three builders at once). The final measurements and cap judgements wait for ETH-329's step budget to merge, so healthy long seeds don't read as caps.
