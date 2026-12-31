---
id: ETH-470
title: Stop a walk squeezing past an ally onto a fire vent
type: bug
status: pending-review
priority: P3
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-445]
created: 2026-12-29
updated: 2026-12-30
---

## Summary
An adventurer that walks past an ally by trading places can put the ally onto a fire vent.

## Why
`followMap` (`src/sim/ai/navigate.ts`) swaps with any willing member without the safety check that a Tank's relief swap has (`swapSafe`, ETH-445).

## Acceptance criteria
- [ ] On the map below, no walk trades the ally onto the vent.
- [ ] A fixed-seed test covers it and fails without the fix.
- [ ] Two members meeting in a corridor with a vent in it still get past each other, or wait without getting stuck.
- [ ] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Notes
- To see it: map `['##############', '#@....^......#', '##############']`, a Tank on the vent at (6,1), an ally with no decision yet at (7,1), a bone gnawer at (8,1) and a tarn spitter at (10,1). `chooseRule` for the Tank returns a swap from Rush the caster.
- Known traps and harmful ground zones may have the same gap. Not checked.
- Not yet seen in an ordinary run.
- Peer review: High (AI rules).

## Log
- 2026-12-29: Found by the ETH-426 builder, the same on 5bc3d8bb, and filed by Claude. Not planned into a wave; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Claimed for M6.2, Swarm A (with ETH-465, ETH-470, ETH-472, ETH-473) on branch `eth-470` in worktree `C:\Users\NatePC\ethania\.claude\worktrees\eth-470`.
- 2026-12-30: Implemented `walkSwapSafe` in `src/sim/ai/navigate.ts` using `swapSafe` (ETH-445) with a head-on fire-vent crossing guard (`walkWouldKill`) so two members meeting across a vent in a narrow corridor pass without ping-ponging or getting stuck, while preserving rooted-ally fall-through to `trapOverride`. Added fixed-seed tests in `test/sim/partyYield.test.ts`; moving to `pending-review`.
