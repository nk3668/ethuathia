---
id: ETH-259
title: Wake sleeping packmates on lethal spell damage
type: bug
status: done
assignee: codex
priority: P2
milestone: M5.4
epic: bestiary
size: S
depends_on: [ETH-097, ETH-037]
created: 2026-12-11
updated: 2026-12-12
---

## Summary
Wake a sleeping group when a spell kills the targeted sleeper in one hit.

## Why
The cast resolution loop alerts surviving targets but sends lethal damage straight to killActor. Surviving packmates can sleep through the kill.

## Acceptance criteria
- [x] Use a seeded encounter with a sleeping group and a lethal non-strike spell. Verify surviving packmates wake even when incidental noise would fail.
- [x] Verify the same group response for a nonlethal hit. Unrelated groups receive no guaranteed wake.
- [x] Assert one kill, correct caster credit and no duplicate wake events for a multi-effect spell.

## Notes
Compare the final affected-target loop in src/sim/abilities/cast.ts with alertMonsterOnDamage in src/sim/combat/groupAi.ts and the group handling in wake.ts.

## Reproduction (2026-12-12)
A temporary Vitest encounter on a hand-built hall with seed 1 used a party caster,
a sleeping Gloam Rat at (4, 1), and its sighted sleeping packmate at (5, 1),
both in group 1. A non-strike test bolt dealt 999 damage to the rat. The cast
emitted exactly one `killed` event with the caster and victim, but the packmate
remained asleep and no `monsterWoke` event appeared. On a clone of the same
initial state, an independent noise check at the impact tile also left the
packmate asleep. The temporary test passed and was removed. This reproduces the
reported bug without relying on noise success or absence of noise range.

## Proposed spec for Nate's review
**Player-visible behavior:** A hostile ability that kills a sleeping monster
wakes and alerts its living packmates on that floor, as a damaging nonlethal hit
already does. If the victim dies asleep and a packmate has been sighted, the
existing group wake event identifies that living packmate with cause `ally`;
unseen wake events remain hidden. Normal incidental noise still applies and can
independently wake other nearby groups.

**Scope and edge cases:** Use the existing hostile, affected, stirred and downed
tracking to invoke the group damage response while the lethally affected entity
still exists, before its existing `killActor` call. Preserve current behavior for
survivors, non-hostiles, weapon strikes, other effects and one kill per victim.
Use existing group wake and alert semantics: only living same-floor packmates
sharing the group ID are guaranteed to respond. Multi-effect and area abilities
must not duplicate wake or kill events, including multiple affected members of
one group. Dead packmates cannot become wake-event subjects. Existing sighting
rules, caster credit and normal post-cast noise remain in force. No new content,
UI, save fields or migration are expected.

**Decision: how to handle lethal victims**
- Recommend calling the existing `alertMonsterOnDamage` for stirred, downed
  hostiles before `killActor`. Its `wakeUp` already handles a dead sleeper's
  surviving packmates and `broadcastAlert` skips the dead source while alerting
  living group members. This matches nonlethal group behavior and reuses the
  existing visibility and event rules.
- Call `wakeUp` alone before the kill. This wakes the group but omits the
  attacker-position alert given by a surviving victim, so it is less consistent.
- Rely on incidental noise. It preserves current behavior but is probabilistic,
  range-limited and fails the stated guarantee.

**Verification after approval:** Add fixed-seed hand-built encounter tests for
lethal and nonlethal non-strike casts, with a separately checked failing noise
roll and an unrelated sleeping group; assert same-group waking and alert,
correct visible wake cause and no guaranteed unrelated wake. Cover a multi-effect
spell and an area cast hitting multiple members, exactly one kill per dead
victim, caster credit, no duplicate group wake events, and hidden wake-event
behavior. Run `npm run check`; simulation identity/smoke gates as applicable,
with extended 200-seed runs on hold.

**Optional thematic ideas:** None proposed for this focused bug fix.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 2 on m54 (ETH-256 and ETH-259). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-12: Codex claimed M5.4 Wave 2 (ETH-256 and ETH-259) for reproduction and spec review on m54-eth-259 in .claude/worktrees/m54-eth-259, targeting m54. Implementation awaits NateÃ¢â‚¬â„¢s spec approval.
- 2026-12-12: Seed 1 reproduction confirmed; proposed spec and options recorded for Nate. No implementation before approval.
- 2026-12-12: Nate approved the recommended spec for implementation.
- 2026-12-12: Implemented the approved group alert before lethal kill settlement. Focused Vitest: 36 passed across lethalSpellWake, sleep and abilityReview; includes seed 1 failing noise, lethal/nonlethal, unrelated group, hidden events and multi-effect area kills. `git diff --check` passed. T0/smoke attempted via `npm.cmd run sim -- --seeds 20 --compare f8847b8`, but Node failed before startup with `uv_os_get_passwd` ENOMEM under the sandbox; handed off for rerun. This behavioral bug fix has no content-off switch. Full `npm run check` delegated to the orchestrator; 200-seed runs remain on hold.
- 2026-12-12: Retried the 20-seed baseline comparison outside the sandbox on implementation 9331004 against f8847b8: all 20 state hashes identical; 18 victories, 2 wipes, no turn caps or stalls. Four runs triggered stuck detection (five events), unchanged from base. This default fresh solo run is also the available smoke; the seeded spell regression exercises the changed behavior directly.
- 2026-12-12: [PR #236](https://github.com/nk3668/ethuathia/pull/236) targets m54. npm run check passed on 81b4a1b (3,118 tests) in a separate rerun after a run-summary timeout during concurrent checks. No timeout changes. Extended 200-seed runs remain on hold. Awaiting independent review.
- 2026-12-12: Nate directed Codex review and merge in place of separate independent review. Codex signed off 4608d94 for PR #236 into m54. Verified group wake and alert, hidden events, unrelated sleepers and single kill credit. Full check passed (3,118 tests) and all 20 hashes matched. Next after the Wave 2 context reset is Wave 3 (ETH-260).
