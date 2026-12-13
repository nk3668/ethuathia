---
id: ETH-262
title: Credit kills from damage over time
type: bug
status: done
assignee: codex
priority: P1
milestone: M5.4.1
epic: combat-items
size: M
depends_on: [ETH-037, ETH-199, ETH-204]
created: 2026-12-12
updated: 2026-12-13
---

## Summary
Attribute lethal status damage to the responsible actor and account for the kill once.

## Why
Cast Kindle on a Gloam Rat with 1 HP. Burning kills it on the next turn. The sim emits `died` with `killer: null` and no `killed` event, bypassing party kill rewards and Codex kill progress.

## Acceptance criteria
- [x] Verify a lethal Kindle tick records Burning as the cause and credits the responsible party member once.
- [x] Check XP, Trophies, kill totals and Codex progress against a direct kill of the same foe.
- [x] Apply normal on-kill triggers and cooldown cuts exactly once for an eligible living killer, including one who changed floors. A fallen killer retains historical credit without triggering abilities.
- [x] Cover competing statuses, a refreshed status, an absent source and unattributed damage. Never award a spurious party kill.
- [x] Save before the lethal tick and verify identical attribution and rewards after loading.

## Notes
The review covered PRs #157, #161, #184, #195 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/combat/death.ts](../../src/sim/combat/death.ts).

## Review decisions
1. Credit the lethal stack for independent effects. For refreshing effects, credit the most recent successful application. Keep current damage and stacking rules. See [ETH-266](ETH-266-dot-stacking.md).
2. Preserve posthumous kill credit, Trophies and Codex progress. Only eligible living adventurers share XP.
3. Preserve credit across floors. Use existing XP sharing on the victim's floor, including the living killer if present and allies within six tiles of the victim or a same-floor killer. See [ETH-267](../sim-core/ETH-267-fallen-floor-scheduling.md) and [ETH-268](../sim-core/ETH-268-monster-stairs.md).
4. Apply full on-kill benefits to eligible living killers. This supersedes the delayed-kill exclusion for cooldown cuts in [ETH-218](../characters/ETH-218-talent-mechanics.md). Retain normal trigger requirements.

Keep the actual lethal status visible in the death log, even when the killer is known. Check that the run summary and live kill counts agree.

## Approved implementation spec

- Carry the exact `ActiveStatus.by` and status ID from each status bundle through trigger collection to effect execution. Keep trigger order, stack replacement, potency, duration and resistance rules. A successful refresh or extension replaces the saved applier even when potency stays the same, and clears it if the application has no applier. A resisted application leaves ownership as it was. Independent stacks each carry their own applier.
- Add optional typed status attribution to the existing `damaged` and `healed` events, with the status ID and applier ID/def when known. Emit each resulting HP change once, using actual loss after shields and fall interception or actual healing after the maximum-HP cap. Mark the damage event that reduces HP to zero so combat has the exact lethal tick even if competing statuses are active or the instance has expired. Pass the events of the current step from the combat turn hooks to `reapDead`. Match the lethal event for that victim within the relevant action or trigger, including when reporting `fell`. Keep unrelated direct damage on its existing path. A death without a matching status tick cannot inherit credit from a status the victim happens to carry.
- Settle a lethal status tick through the normal combat death path once. Resolve its applier by ID and matching def, and credit a resolved hostile actor regardless of floor or whether the actor has fallen. A missing, unknown, self or friendly source gives no party kill. Include the status cause on `died` and on any credited `killed` event. Keep the cause visible in the monster death log and the party member's fall and summary text, with the applier named where available under the existing visibility rules.
- Feed the existing XP, Trophies, Codex, live kill counter and run summary from the single credited kill. Use normal XP sharing on the victim's floor, including a living killer on that floor and living allies within six tiles of the victim or a same-floor killer. An off-floor or fallen killer gets no XP. Run normal on-kill triggers and cooldown cuts once for eligible living killers, including across floors, and preserve each ability's ordinary requirements. A fallen killer retains kill credit, Trophies and Codex progress.
- Reuse the optional serialized `ActiveStatus.by` field. Older saves without it load with unknown ownership. Attribution on emitted events is additive, so the plan needs no save migration. ETH-261's investigation target and wake outcome are independent of the zone owner. A zone pulse uses its own source and a status applied by that pulse uses the owner as applier when available. A later status tick carries its own status attribution. ETH-270 can use those event fields to count individual damage-over-time and healing-over-time contributions and kills while keeping the zone pulse separate.

### Verification

- Reproduce Kindle against a 1 HP Gloam Rat through normal combat on a fixed-seed map. Compare with a direct kill of the same foe for XP, Trophies, Codex and live and summary kill totals. Check the exact lethal event, death text and one death and kill event each. Save after application and compare the lethal step, events and rewards after loading. Include an older status record without `by`.
- Exercise competing status types, two independently owned stacks, a successful refresh by a different applier, an unattributed refresh, a resisted refresh and an absent applier. Check that a ward, an intercepted lethal tick and an unrelated lethal effect while a damaging status is present award no status kill. Check nonlethal tick ownership, effective healing and an attributed status fall.
- Exercise living same-floor, living off-floor and fallen killers with eligible and ineligible XP recipients. Assert one eligible on-kill trigger and cooldown cut, and none for the fallen killer. Check attribution from a zone with the owner on another floor alongside normal wake and pursuit behavior. Run `npm run check` and the applicable short seeded simulation checks.

## Linked follow-ups
- [ETH-269](../sim-core/ETH-269-party-stairs-experiment.md) compares group travel with separate stair use as a possible Omen. Cross-floor credit still applies when parties split.
- [ETH-270](../ui-shell/ETH-270-damage-breakdown.md) keeps compact totals on the cards and shows the detailed breakdown in tooltips. Preserve enough attribution for nonlethal ticks as well as kills when designing the event data.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 1 (ETH-261 and ETH-262).
- 2026-12-12: Nate chose A, A, A, B for Q1–Q4. Q5 remains open between B and C. No implementation started.
- 2026-12-12: Nate chose C with B's compact presentation for Q5. Filed ETH-270 for the statistics work and ETH-269 for the separate stairs experiment. All five design questions are resolved.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 1 on `m541`. Nate will review the item spec before implementation.
- 2026-12-12: Nate requested parallel work on M5.4.1 Wave 1 (ETH-261 and ETH-262). Codex claimed ETH-262 on `m541-eth-262` in `.claude/worktrees/m541-eth-262`, targeting `m541`. GPT-6.2 Sol will draft the spec for Nate before implementation.
- 2026-12-12: At `9235b53`, seed 11 with a Mistcaller who learned Kindle and a 1 HP Gloam Rat reproduced the bug. Ember Bolt awarded one kill, one XP, one Trophy and one Codex kill. Burning retained the caster in `by` but emitted `died` with a null killer and no `killed` event, both immediately and after loading the pre-tick save. All three invariant checks passed. Spec awaiting approval from Nate.
- 2026-12-12: Nate approved the implementation spec at `c14e240`.
- 2026-12-13: [PR #241](https://github.com/nk3668/ethuathia/pull/241) targets `m541` after #240. On `da4008a` the full check passed (3,178 tests, 17 new). Edge showed one credited kill and a death line naming Burning and Mira without console errors or overflow. No save migration. Pending independent review.
- 2026-12-13: Compared `da4008a` to `ce9c58f` over 20 seeds. Eight hashes changed (6, 7, 9, 12, 13, 14, 17, 20). Each first diverged in kill, death or XP events on a newly credited Burning or Bleeding kill. Victories held at 18, mean depth at 10.4 and stuck detections at five across four runs. Mean at-risk Trophies rose from 1,146.8 to 1,242.4. With Mistcaller and Kindle, all 20 hashes changed, victories rose from 2 to 4 and mean at-risk Trophies from 441.1 to 601.1, with no stalls, stuck detections or caps. Revisit rewards at ETH-166. Extended 200-seed runs remain on hold.
- 2026-12-13: Nate requested Codex review, approval and merge of [PR #241](https://github.com/nk3668/ethuathia/pull/241) in place of separate independent review. No external review comments were present. At `611c19c`, editing a returned tick could alter future ownership, and filtering by the caster omitted credited deaths and ticks. Fixed both at `1b19ae4` by copying the applier and indexing the log lines by the actors involved.
- 2026-12-13: Codex signed off after 55 focused tests, the full check (3,180 tests), 20 matching simulation hashes against `611c19c` and a two-member Edge check with no console errors. Mira's filter included the Burning tick and credited death, Bram's excluded both. This closes M5.4.1 Wave 1 (ETH-261 and ETH-262) on `m541` at merge. After the context reset, Wave 2 is ETH-263 and ETH-264.
