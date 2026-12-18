---
id: ETH-333
title: Keep each pursuer ignored until its own futile flight expires
type: bug
status: done
assignee: codex
priority: P1
milestone: M5.5.1
epic: adventurer-ai
size: M
depends_on: [ETH-320]
created: 2026-12-17
updated: 2026-12-18
---

## Summary
An injured adventurer can start fleeing a fast ranged enemy again as soon as a second chase ends. Preserve the original timeout for each pursuer.

## Why
`src/sim/combat/threat.ts:71–81,144–159` excludes earlier pursuers from the new chase and then replaces the entire list. A focused test with two Swift Hexspitting pollen-mites reproduced the immediate restart.

## Acceptance criteria
- [x] Give up on A, then B while A still has time left. Neither may restart or sustain flight until its own timeout expires.
- [x] Keep new threats eligible. Announce each give-up once and include only the newly ignored foes.
- [x] Test staggered expiry, save and reload, revival and deterministic replay, including the existing single-kiter case.

## Notes
Start with a wounded Vanguard at (2,2), A and B at (4,2) and (5,2). Set A’s remaining timeout to 300 turns. Start flight and keep B in reach for 24 decisions. Only B remains in memory and the next threat update starts flight from A. Cover both visible threats and remembered marks.

## Approved spec

A wounded adventurer that gives up on A and later B will ignore each as a reason to flee for its own 400-turn timeout. A becomes eligible again at A's deadline even if B is still ignored. New threats can start or sustain a flight throughout. Keep the existing 24-decision shared chase counter, decay by two per decision without a qualifying chaser, HP hysteresis, combat tactics, and normal threat awareness. Each give-up produces the existing `stuck` event and trace, naming only the new chasers.

### Representation and lifecycle

- Recommend retaining `AiMemory.futile = { foes, until, say? }`, with optional per-foe expiry data (`expiryByFoe?: Record<EntityId, number>`). `until` is the maximum deadline of the listed foes. Absent expiry data means all have that deadline, preserving the single-kiter and simultaneous give-up shape. With staggered deadlines store only earlier overrides. When adding a cohort, preserve the old deadlines and append only eligible new IDs in deterministic order. At decision time remove expired IDs and corresponding overrides, compact equal deadlines to the legacy shape, and delete the record when empty. Expiry is inclusive at `turn >= deadline`. Observation while possessed must also respect the deadline before pruning runs.
- Use one per-foe ignore predicate for `fleeThreats`, `fleeMarks`, and the `act.flee` skipped reason (`combat/rules.ts`). This covers starting and sustaining flight, chase counting, visible and remembered flight path targets, and the boxed-in check (`combat/escape.ts`). Ordinary `visibleThreats`, `freshThreats`, and wounded exploration avoidance retain all threats.
- Keep the pending `say` note specific to the newly ignored chasers and have `checkFutileFlee` consume it once as today. Keep the event schema and `Ran from ` prefix for reporting. Describe the per-pursuer duration in the existing flee tooltip if needed. The existing revival cleanup deletes the entire futile record, including optional expiry data.
- Keep `STATE_VERSION` 58. Existing saves with no record or the shared deadline round-trip unchanged and need no migration. Invariants require unique valid foe IDs and safe integer deadlines bounded by `turn + FLEE_FUTILE_MEMORY`. Overrides are for listed IDs, are earlier than `until`, and may be expired while an actor is possessed. Require at least one foe at the maximum deadline and preserve the existing chase-counter invariant. Dead foes may remain until their deadlines as before.

### Decision options

Use optional overrides to preserve the existing record and hashes outside overlapping pursuits. Replacing the record with a list of (ID, deadline) pairs would require migration and change single-chase hashes. Sharing the latest deadline would incorrectly extend earlier timeouts.

Keep the ETH-320 chase counter shared. Separate counters would change when an adventurer stops fleeing and expand the save changes beyond this bug.

### Tests and gates

- Fixed-seed hand-built two-kiter map with A already ignored for 300 turns and B in reach. Start flight from B, advance 24 chase decisions, assert both original A deadline and B's new deadline, only one newly reported give-up naming B, and no immediate flight from either. Use distinguishable foes or names so event membership is testable.
- Check before/at A and B's staggered expiries, both visible and remembered marks, stale expired records while possessed, compacting expired data, and a third ordinary threat starting/sustaining flight while the kiters are ignored. Check the flee skipped reason and remembered escape consumers as applicable. Keep the shared-deadline/single-kiter ETH-320 tests green.
- Round-trip both legacy and staggered memory through save/load, including a pending note. Resume identical seeded steps and compare state hashes and events across each timeout. Exercise real revival with overlapping memory and check it clears. Extend invariants tests for duplicate/invalid IDs, malformed, excessive, and orphaned deadlines, and valid expired memory.
- Run `npm run check`, including existing invariant soak and deterministic replay, T0 20 seeds against `a9c4d7c` and an Underfold 20-seed comparison smoke. Report any resulting hash, wipe, stuck, or cap differences and explain their causes, seeking Nate's approval for intentional T0 differences. Record the exact base and outcomes. Extended 200-seed runs are on hold. High peer-review priority for AI behavior and saved memory.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#273](https://github.com/nk3668/ethuathia/pull/273).
- 2026-12-18: Nate assigned M5.5.1 Wave 2 (ETH-332 and ETH-333) to Codex on `m551-wave-2` from Wave 1 at `294c176`. ETH-320 is done. Claimed `eth-333-overlapping-futile-flights` in `.claude/worktrees/eth-333` for GPT-6.2 Sol. High peer priority for flight AI and saved memory. Target the wave branch. Spec pending Nate's approval.
- 2026-12-18: Drafted the per-pursuer expiry spec after inspecting ETH-320, threat filters, flee trace, invariants, and revival cleanup. Awaiting Nate's spec approval before implementation.
- 2026-12-18: Nate approved both Wave 2 specs conditional on Codex approval. Codex explicitly approved both before implementation.
- 2026-12-18: Full npm run check passed with 3788 tests across 304 files after retrying timeouts under lower load. Compared against a9c4d7c, all 20 Old Delve and 20 Underfold end hashes matched. Underfold recorded 10 victories, 10 wipes, 0 caps and 31 stuck events across 12 runs, unchanged. Extended 200-seed runs remain on hold. High priority for independent review of flight AI and saved memory.
- 2026-12-18: Opened [#305](https://github.com/nk3668/ethuathia/pull/305) against `m551-wave-2`. Codex compared the published diff at `060718b` with the tested changes against `a9c4d7c` and reviewed staggered deadlines, trace filtering, revival, save compatibility and replay. No actionable findings. GitHub showed no comments, review threads or CI checks. Awaiting independent review.
- 2026-12-18: Nate waived independent review for [#305](https://github.com/nk3668/ethuathia/pull/305), the other Wave 2 item and the combined wave PR. Nate directed promotion to main before ETH-166 after Codex verification. Criteria verified for M5.5.1 Wave 2 (ETH-332 and ETH-333) on `m551-wave-2`. This is the final planned P1 wave. Leave the remaining findings unclaimed.
- 2026-12-18: Verified Wave 2 merges #304 (`622023f`) and #305 (`dd19295`). Combined code passed `npm run check` with 3,792 tests across 304 files. All 20 Old Delve and 20 Underfold hashes matched `a9c4d7c`. Underfold had 10 victories, 10 wipes, 31 stuck events and no turn caps. No implementation changes after these checks. Extended 200-seed runs remain deferred.
- 2026-12-18: Codex reviewed the published [Wave 2 PR #306](https://github.com/nk3668/ethuathia/pull/306) at `e97ebe5` against main `22c71cd`. Both approved fixes and their regressions match the tested tree. No actionable findings, review threads, comments or CI checks. Both item worktrees removed.
