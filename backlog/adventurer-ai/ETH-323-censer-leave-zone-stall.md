---
id: ETH-323
title: Stop adventurers stalling on act.leave_zone near a Thurifer's censer smoke
type: bug
status: in-progress
priority: P1
milestone: M5.5
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-16
---

## Summary
In the Salt Catacombs (Underfold stratum 4) adventurers near a Thurifer spend many turns on `act.leave_zone` without getting anywhere, and this is the most common cause of stuck events in the Underfold smoke runs. Find the loop and make leaving a harmful zone always end in progress or a fight.

## Why
Found in Wave 5 while measuring ETH-252 (2026-12-16): the Catacombs censer `act.leave_zone` stalls near Thurifers dominate the Underfold stuck-event mix. The censer is a positioning tool, not a trap (ETH-140 spec: adventurers step out of harmful zones through `cond.in_harmful_zone` and `act.leave_zone`), so a stall means the escape logic fails. Stuck events hide other problems in the sim reports, so Nate wants this fixed before the M5.5 capstone (ETH-166). Design: `CLAUDE.md` §5.3 (stuck detection, competent baseline).

## Acceptance criteria
- [ ] The cause is found and written in this item (likely suspects: no safe tile in reach because the Thurifer re-lays the cloud where the party stands, a zone that covers the only exit, or `act.leave_zone` winning every decision while a foe stays in melee).
- [ ] A sim test on a fixed seed with a hand-built map reproduces the stall before the fix and shows the adventurer leaving the smoke or fighting the Thurifer after it, with no stuck event within the stated turns.
- [ ] Underfold 20-seed smoke: stuck events on Catacombs floors (10 to 14) fall clearly; no new turn-cap or stuck seeds elsewhere.
- [ ] T0 identity on the Old Delve (20 seeds). Old Delve zones (ETH-209) use the same rule, so if hashes move, explain each case and get Nate's OK.
- [ ] A log or trace line says why the adventurer stopped trying to leave, if the fix adds a give-up.

## Notes
- ETH-320's futile-flight give-up (`AiMemory.futile`) is a possible model for a bounded give-up.
- Overlaps in spirit with ETH-322 (the per-floor net while rules keep firing); keep the fix specific to zones here.

## Log
- 2026-12-16: Created on Nate's go-ahead (Wave 5 carry-over question 3: "prioritize these fixes soon").
- 2026-12-16: Started. M5.5 Wave 7 (ETH-319 lane A, ETH-323 lane B) on `m55-wave-7`; branch `eth-323-censer-stall`, worktree `.claude/worktrees/eth-323`. Claude (Sonnet builder, Opus orchestrator). Peer-review priority: High (AI rules; may move Old Delve hashes).
