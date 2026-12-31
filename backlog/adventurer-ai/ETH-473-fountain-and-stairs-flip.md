---
id: ETH-473
title: Stop Delve going back and forth between a fountain and the stairs
type: bug
status: ready
priority: P3
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-389]
created: 2026-12-30
updated: 2026-12-30
---

## Summary
A Delve member below half HP with no healing potion turns between a known fountain and the stairs, a step each way, until stuck detection steps in.

## Why
It is the same family as ETH-382 (exploring) and ETH-389 (looting). The likely cause, not confirmed, is the same too: a threat in sight switches Delve's stairs row off, so the baseline's fountain rule runs, and then the row comes back.

## Acceptance criteria
- [ ] The cause is confirmed in a trace.
- [ ] A hurt Delve member goes to the fountain or heads down, without turning round again and again.
- [ ] A fixed-seed test on a hand-built map covers it, and fails without the fix.
- [ ] Steady and Plunder play as before (T0).

## Notes
- To see it, with ETH-389 in: `npm run sim -- --from 14 --seeds 1 --party 4 --preset progressed --stance delve --bonus-sections none --stuck-by-rule`. Old Delve, turns 1504 to 1514, one member at 47 of 96 HP.
- For the spec: whether Delve goes for the fountain first, as it now does for loot, and how far. The fountain above was 40 turns away.
- Reckless has the same stairs rows and wasn't checked for this.
- Peer review: High (AI rules).

## Log
- 2026-12-30: Found by Claude in the ETH-389 traces. Not planned into a wave yet; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Its spec needs Nate's approval before it is built.
