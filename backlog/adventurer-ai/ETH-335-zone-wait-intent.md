---
id: ETH-335
title: Distinguish Scout zone waits from ordinary stair gathering
type: bug
status: done
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-328, ETH-322]
created: 2026-12-17
updated: 2026-12-30
---

## Summary
Protect a queue behind a Scout waiting for a damaging zone to fade. Keep ordinary stair waits subject to the normal stuck checks.

## Why
`src/sim/combat/zoneHold.ts:31–46` guesses the wait reason from the action. `act.scout_ahead` forwards Explore’s zone wait at `combat/tacticRoles.ts:230–232`, but the saved intent keeps the Scout action. An idle `act.floor_net` while gathering at the stairs passes the same test even without a zone.

## Acceptance criteria
- [x] In a corridor with a visible damaging patch, a Scout can wait and followers keep their goals through the bounded hold.
- [x] A floor-net gathering wait with no patch does not count as a zone hold. A genuine floor-net zone wait still does.
- [x] Test the queue across save and reload, expiry and the 12-decision give-up.

## Notes
Probes confirmed both classifications. Test the party consequence at `src/sim/ai/engine.ts:375–384` where the ten-decision stuck threshold is shorter than the hold limit. Prefer recording the actual reason over matching trace text.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#285](https://github.com/nk3668/ethuathia/pull/285), [#283](https://github.com/nk3668/ethuathia/pull/283).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 wave 4, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Started in M6.1 wave 4 with ETH-388 and ETH-436 (Codex). Branch and worktree `eth-335`, from `m61-wave-4`.
- 2026-12-30: Built on dd92d6cc and opened [PR #491](https://github.com/nk3668/ethuathia/pull/491) into `m61-wave-4`. Each decision now records whether it waits for a zone (`Intent.zoneHold`), so nothing is guessed from the action name. Other idle waits (gathering at a bonus section, say) stop counting as zone holds too. Scope and evidence checked, no findings.
- 2026-12-30: The six new tests fail without the change. T0 over 20 seeds is identical in both dungeons, for the default solo run and for a party of four with one Scout. No Scout held for a zone in those runs, so only the hand-built tests show that case. Typecheck and lint pass; five of 6,724 tests timed out under load and pass when their files run alone. High priority (AI rules): the peer review comes with the wave PR.
- 2026-12-30: Peer-reviewed by Gemini on [#492](https://github.com/nk3668/ethuathia/pull/492#issuecomment-8224261192) at 406522b2; clean. No code changes to this item since.
