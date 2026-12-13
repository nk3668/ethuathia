---
id: ETH-261
title: Keep ground-zone alerts on the correct floor and report wakes
type: bug
status: done
assignee: codex
priority: P1
milestone: M5.4.1
epic: combat-items
size: M
depends_on: [ETH-219, ETH-221, ETH-097]
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Keep monster pursuit on the affected floor and report visible group wakes caused by hostile zones.

## Why
Cast Mire Rune on a sighted sleeper. It wakes without a `monsterWoke` event. Leave an ally behind and descend while the rune is active. On the next pulse a monster on the 11-tile-wide first floor pursued the caster’s second-floor coordinates (14, 1), violating the group invariant.

## Acceptance criteria
- [x] Reproduce the split party on two different-sized floors. No alert uses coordinates from another floor, and group invariants hold after each pulse.
- [x] Pursue a living same-floor caster as before. When the caster leaves, dies or disappears, investigate the zone origin. Keep the zone active for its normal duration after the caster dies.
- [x] Damage always wakes sleepers. A fully resisted debuff alone leaves them asleep. A debuff that lands, even with reduced duration, wakes them. Test a mixed pulse where only one debuff lands.
- [x] Emit one cause-specific wake message naming the zone for a sighted sleeping group. Repeated pulses on awake monsters produce no duplicate, and unseen sleepers stay hidden.

## Notes
The review covered PRs #174, #184, #220 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/combat/zones.ts](../../src/sim/combat/zones.ts).

## Review decisions
1. **A.** Use the zone origin when the caster is unavailable on that floor. Keep pursuit separate from ownership and kill credit.
2. **A.** Persistent zones survive the caster's death until normal expiration.
3. **C.** Damage always wakes. For debuffs, check whether any harmful status landed. A fully resisted debuff must not alert a sleeping group on its own. Independent cast noise still follows ETH-258.
4. **B.** Name the cause in the wake message, for example “Mire Rune wakes the Gloam Rat and its packmates!” Preserve existing visibility rules.

## Approved implementation spec

### Pulse behavior

- On the immediate pulse and each later pulse, a hostile zone can wake and alert
  a monster and its same-floor group. Use the zone's saved faction to check
  hostility, so the alert works when the caster is missing. Neutral and
  friendly effects cannot wake or alert through this path.
- Pursue a living hostile caster on the zone's floor. Otherwise investigate the
  zone center. Keep the existing alert duration and pack broadcast. The zone
  keeps its normal duration and active-floor ticking rules. The original owner
  remains the source for effects and existing kill attribution, independently
  of the pursuit target.
- A damage effect wakes even when a Ward absorbs all HP loss. A harmful status
  wakes only when the application succeeds, including a refresh or a shortened
  duration. Use the actual application outcome from the effect interpreter.
  A blocked or fully resisted status contributes no alert. Any successful
  harmful effect in the pulse is sufficient. Preserve current pushback and
  hostile dispel alert behavior and independent cast noise.
- Use the existing group wake and sighting rules. Emit one combat-log entry on
  the transition from asleep, using the zone's display name, for example
  "Mire Rune wakes the gloam rat and its packmates!" Keep the existing subject
  and name handling. Awake targets can refresh their alerts on later pulses.
- For a lethal pulse, match a direct hit and wake surviving
  packmates before removing the victim. A sighted surviving subject gets a
  zone-named entry, and a lone victim produces no wake entry.

### Affected systems and saves

Update zone pulse resolution, the shared group wake and alert path, the wake
event, and combat-log rendering. A zone wake carries the display name from
the zone record so the log can render it after the zone expires or the caster
disappears. Use the existing stored floor, position, faction, owner and name.
No new persisted fields, save or state version bump, or migration is required.
Existing wake events retain their rendering, including events from before this fix.

### Verification

- In a seeded split-party fixture, keep an ally on the 11-tile-wide first
  floor and place the living caster at (14, 1) on the second. Check the
  victim and its packmate after the next pulse and through zone expiry.
  Both investigate the first-floor origin and group invariants pass after
  every pulse. Use the same group ID on floor two to check floor isolation.
- Verify alert targets with a living same-floor caster, a caster on the other
  floor, a fallen caster, and a removed caster. Advance through normal expiry
  after the caster falls and confirm the pulses still apply. Check that an
  attributed direct zone kill retains the existing killer and cause.
- Use deterministic effects to cover full avoidance or immunity, shortened
  application, a mixed two-debuff pulse where exactly one lands, and fully
  shielded damage. Check status state, sleeping state and alert state. Cover
  cast noise independently so a noise wake cannot satisfy a zone assertion.
- Verify exactly one zone wake event and rendered line for a sighted group,
  with the correct zone name, floor, subject and living packmate count. Check
  repeated pulses, unseen sleepers, a sighted surviving packmate after a
  lethal pulse, and a lethal pulse with no survivor. Exercise the existing
  hidden-event contract with an unseen group.
- Run focused sim and log tests, the full check, and the applicable 20-seed
  identity comparison. Exercise Mire Rune directly in the focused fixture.
  Extended 200-seed runs remain on hold.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 1 (ETH-261 and ETH-262).
- 2026-12-12: Nate selected A, A, C, B in the individual design review. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 1 on `m541`. Nate will review the item spec before implementation.
- 2026-12-12: Codex claimed M5.4.1 Wave 1 (ETH-261 and ETH-262) on `m541-eth-261` in `.claude/worktrees/m541-eth-261`, targeting `m541`. Nate selected GPT-6.2 Sol for complex items and GPT-6.1 Terra for straightforward items. Sol handles ETH-261. Awaiting spec approval before implementation.
- 2026-12-12: Reproduced both failures at `e1cbfd0` with seed 11. The immediate Mire Rune pulse applied Chilled and Weakened and woke a sighted rat without emitting `monsterWoke`. After the caster descended, the next pulse set the first-floor alert to (14, 1) and failed `combat.groups`. Drafted the Wave 1 spec for Nate. Approval is pending.
- 2026-12-12: Nate directed implementation of the presented spec at `6229335`, including the recommendation to wake surviving packmates on lethal pulses.
- 2026-12-12: [PR #240](https://github.com/nk3668/ethuathia/pull/240) targets `m541`. At `5559dcf`, five failures reproduced before the fix and all seven new cases passed afterward. Edge displayed one Mire Rune wake with no console errors or overflow. The seed 11 alert stayed at (4, 1) with no invariant failures. No save changes.
- 2026-12-12: Full `npm run check` passed with one host Vitest worker (3,156 tests). The sandbox blocked the tsx user lookup and a two-worker host run crashed in the parallel harness. All six harness tests also passed in isolation. All 20 simulation hashes matched `4ccfa8f`. Extended 200-seed runs remain on hold. Awaiting independent review and M5.4 integration via #238 before merge. ETH-262 follows in Wave 1.
- 2026-12-12: Addressed the [PR #240](https://github.com/nk3668/ethuathia/pull/240) review findings on `m541-eth-261`. Split `pulseZonesOnFloor` in `src/sim/combat/zones.ts` into an effect pass followed by wakes/alerts, kills, and `reapDead` so multi-tile lethal pulses never select an about-to-die packmate as the wake subject or over-count `kin`; updated `monsterWoke` zone wording in `src/ui/shell/logText/combat.ts` for singular (`packmate!`) vs plural (`packmates!`); and added regression cases in `test/sim/zoneWake.test.ts`. Verified with 37 focused tests (`zoneWake.test.ts` 12/12, `logText.test.ts` 25/25), `npm run typecheck`, `npm run lint`, all 3,161 tests across 265 files (`--maxWorkers=4`), 20/20 matching T0 simulation hashes against `4ccfa8f`, and `git diff --check`.
- 2026-12-12: Closed ETH-261 and merged [PR #240](https://github.com/nk3668/ethuathia/pull/240) (`81f338c`) into `m541` after [PR #238](https://github.com/nk3668/ethuathia/pull/238) (`1d79bd1`) landed on `main`. `ETH-262` remains in M5.4.1 Wave 1.
