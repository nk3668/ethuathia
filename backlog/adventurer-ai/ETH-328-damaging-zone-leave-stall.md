---
id: ETH-328
title: Stop adventurers stalling on act.leave_zone near damaging zones such as Thornseed patches
type: bug
status: in-progress
priority: P2
milestone: M5.5
epic: adventurer-ai
size: S
depends_on: [ETH-323]
created: 2026-12-16
updated: 2026-12-16
---

## Summary
In the Petrified Grove (Underfold floors 17 to 19) adventurers still stall on `act.leave_zone` around damaging zones such as the Thornseed patch. ETH-323's fix only tolerates status-only zones, so these remain. Find a fix that ends in progress or a fight without walking adventurers through damage carelessly.

## Why
Found in ETH-323's Phase 1 diagnosis (2026-12-16): 5 of the 30 `act.leave_zone` stuck events in the Underfold 20-seed smoke come from Thornseed patches on d17-d19. They share ETH-323's cause (a two-tile flip-flop: `penalizeHarmfulZones` only costs zone tiles in view, so explore routes back in), but damaging zones are never tolerated under ETH-323 (Nate, ETH-323 question 2). Design: `CLAUDE.md` §5.3.

## Acceptance criteria
- [ ] The loop near damaging zones is reproduced with a hand-built map and fixed after (options to weigh at spec time: remembering out-of-sight zone tiles in route costs, tolerating a damaging zone above an HP threshold, or targeting the zone's owner as ETH-323 does).
- [ ] Underfold 20-seed smoke: `act.leave_zone` stuck events on Grove floors fall; no new caps or stuck seeds.
- [ ] T0 identity on the Old Delve, or each moved hash explained and accepted by Nate.

## Notes
- Builds on ETH-323 (`checkZoneDodge`, `AiMemory.zoneDodge`, zone-owner targeting).
- Should be placed before ETH-166 if Nate wants a loop-free dungeon for the capstone.

## Log
- 2026-12-16: Created from ETH-323's spec question 2 (Nate: only status-only zones are tolerated in ETH-323; the Thornseed stalls get their own item). Not placed in a wave.
- 2026-12-16: Placed in M5.5 Wave 8 as a third item (lane C) beside ETH-322 and ETH-324 (Nate). Peer-review priority: High.
- 2026-12-16: Started in M5.5 Wave 8 (branch `m55-wave-8`). Nate: standing go-ahead to merge once verified; at most two builders at a time.
