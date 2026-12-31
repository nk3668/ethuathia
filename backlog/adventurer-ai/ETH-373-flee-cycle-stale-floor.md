---
id: ETH-373
title: Clear or tag the flee cycle's blocked tile when the floor changes
type: bug
status: done
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: []
assignee: codex
created: 2026-12-22
updated: 2026-12-30
---

## Summary
`fleeCycle.blocked` keeps coordinates from the old floor after an adventurer changes floors.

## Why
The memory stores a position with no floor. On the next floor the same coordinates are an unrelated tile, so an AI decision that reads them can be wrong.

## Acceptance criteria
- [x] A blocked tile recorded on one floor never affects a decision on another.
- [x] A regression test takes an adventurer with a blocked flee cycle down the stairs.
- [x] Saves made before the change still load.

## Notes
The field is on `AiMemory` (`src/sim/ai/types.ts`). `src/sim/combat/escort.ts` reads it. Check whether `fleeCycle.pos` has the same problem. Found in the ETH-370 build (M5.6 Wave 8). Peer review: High (AI decisions).

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
- 2026-12-28: Planned for M6.1 wave 6, Codex's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Wave 6 is open; branch from `m61-wave-6`. Notes for the builder, read from the code and not run (Claude): `fleeCycle.pos` has the same problem, since `updateThreatMemory` (`combat/threat.ts`) compares it with no floor check, so flights on two floors can count as one cycle, and `checkFleeCycle` (`ai/engine.ts`) can copy it into `blocked`. `blocked` is read in `combat/zone.ts`, `combat/recover.ts`, `combat/escort.ts` and twice in `quests/foeRules.ts`. It also raises the HP a rest goes to, so whether a floor change ends the whole cycle or only the tile is a design question for Nate if the criteria do not settle it.
- 2026-12-30: Codex claimed ETH-373 on eth-373 in .claude/worktrees/eth-373 from m61-wave-6 (42602cf), M6.1 wave 6 with ETH-389. Nate approved ending the cycle at stairs, keeping active escorts independently and clearing ambiguous cycles on legacy load.
- 2026-12-30: Opened [PR #498](https://github.com/nk3668/ethuathia/pull/498) into m61-wave-6. Scope and evidence checked on 28085b5, no findings. All 5 new cases failed before the fix. Focused 32/32, npm run check passed 6,777 tests. Resolved adjacent index rows after ETH-389 merged, retaining its done status and ETH-473.
- 2026-12-30: Closing [PR #498](https://github.com/nk3668/ethuathia/pull/498) on cccb954 after integrating wave tip a46f161. Scope and evidence clean. npm run check passed typecheck, lint and 6,784 tests in 496 files. Run v79 clears legacy cycles once because their floor is unknowable. Active escorts cross independently. High (AI memory, saves) peer review belongs to the wave PR.
- 2026-12-30: Seeds 1-20 against 42602cf, stuck events / deaths / mean depth unchanged in Old Delve (4 / 17 / 9.25) and Underfold (2 / 20 / 4). No caps or stalls. After version normalization 38 hashes match. Old Delve 10 explores at turn 5136 instead of continuing the floor 11 rest on floor 12, dying to a Vigil Warden at 5197 instead of a Vigil Lector at 5345. Old Delve 19 loses only the stale floor 3 cycle, with identical events. Replay reproduced all four hashes. All 40 results on cccb954 match 28085b5 exactly. Logs in .sim-compare/eth373/ (cccb954-check.log, per-commit dungeon logs and JSON, red.log, green.log, replay.log).
- 2026-12-30: Gemini approved the wave PR ([#499](https://github.com/nk3668/ethuathia/pull/499#issuecomment-8240639185)). Wave 6 closed.
