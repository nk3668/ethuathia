---
id: ETH-470
title: Stop a walk squeezing past an ally onto a fire vent
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-445]
created: 2026-12-29
updated: 2027-01-01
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

### What was tried in M6.2, and why it was taken out
Refusing the trade leaves the walker on the vent with nowhere to go: it steps off, walks back on and burns again. A fix has to settle what the walker does instead. Each version was compared with the code before it over about 6,600 staged layouts (corridors, L-shaped corridors, small rooms and escorts):
- **Refuse the trade (#506):** behind an idle ally just past a vent, the walker fell from 35 HP to 3 and never got past. It also kept a member burning in a damaging zone behind an idle ally.
- **Refuse, and wait short of the vent (1be4ec8a, reverted):** an escort helper waited for the very ally it was going to, so the party left after 287 turns instead of 11. A walker also waited where it could step round the ally.
- **Wait only with no other route, and never for the ally being walked to:** still worse in 18 of 500 escort corridors, and in 5 rooms with a way round the walker bounced on the vent down to 1 HP.
- **Refuse only with a dry tile to step off to:** two members meeting across a vent bounced in 153 of 752 layouts.

A later try would probably need routes that treat an ally who can't be passed as blocked, and Leave the vent not undoing a walk. That hasn't been built or measured. It changes how everyone moves, so it needs a spec.

## Log
- 2026-12-29: Found by the ETH-426 builder, the same on 5bc3d8bb, and filed by Claude. Not planned into a wave; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Claimed for M6.2, Swarm A (with ETH-465, ETH-470, ETH-472, ETH-473) on branch `eth-470` in worktree `C:\Users\NatePC\ethania\.claude\worktrees\eth-470`.
- 2026-12-30: Implemented `walkSwapSafe` in `src/sim/ai/navigate.ts` using `swapSafe` (ETH-445) with a head-on fire-vent crossing guard (`walkWouldKill`) so two members meeting across a vent in a narrow corridor pass without ping-ponging or getting stuck, while preserving rooted-ally fall-through to `trapOverride`. Added fixed-seed tests in `test/sim/partyYield.test.ts`; moving to `pending-review`.
- 2026-12-30: Opened PR #506 (https://github.com/nk3668/ethuathia/pull/506) into `m62-swarm-a` on commit `55168f63`. Verified clean (`npm run check`: typecheck/lint PASS, 496/496 test files / 6805/6805 tests PASS with 9 CPU-contention timeouts rerun standalone at default timeout; red->green confirmed; 20-seed before/after vs `cdba23ca`: Old Delve 20/20 hashes identical — stuck 6/3 -> 6/3, deaths 28 -> 28, depth 10.4 -> 10.4; Underfold — stuck 1/1 -> 2/2 with d8 `act.hold_front` resolved and d9 `act.explore` traced to unrelated `ALLY_OCCUPIED_COST` + d15 futile flee, deaths 80 -> 80, depth 8.3 -> 8.3). Verifier confirmed scope and evidence clean with no findings. Peer review comes with the M6.2 swarm A PR. Set to `done`.
- 2027-01-01: Claude took over the swarm from Gemini (Nate). The swarm review found the fix in #506 worse than the bug, and three further versions failed too: see *What was tried*. Taken out of the swarm in 72589866 and 03d579d6, and moved back to `later` (Nate). Walks trade places as they did at cdba23ca, and the criteria are open again.
