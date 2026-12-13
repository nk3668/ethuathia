---
id: ETH-262
title: Credit kills from damage over time
type: bug
status: in-progress
assignee: codex
priority: P1
milestone: M5.4.1
epic: combat-items
size: M
depends_on: [ETH-037, ETH-199, ETH-204]
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Attribute lethal status damage to the responsible actor and account for the kill once.

## Why
Cast Kindle on a Gloam Rat with 1 HP. Burning kills it on the next turn. The sim emits `died` with `killer: null` and no `killed` event, bypassing party kill rewards and Codex kill progress.

## Acceptance criteria
- [ ] Verify a lethal Kindle tick records Burning as the cause and credits the responsible party member once.
- [ ] Check XP, Trophies, kill totals and Codex progress against a direct kill of the same foe.
- [ ] Apply normal on-kill triggers and cooldown cuts exactly once for an eligible living killer, including one who changed floors. A fallen killer retains historical credit without triggering abilities.
- [ ] Cover competing statuses, a refreshed status, an absent source and unattributed damage. Never award a spurious party kill.
- [ ] Save before the lethal tick and verify identical attribution and rewards after loading.

## Notes
The review covered PRs #157, #161, #184, #195 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/combat/death.ts](../../src/sim/combat/death.ts).

## Review decisions
1. Credit the lethal stack for independent effects. For refreshing effects, credit the most recent successful application. Keep current damage and stacking rules. See [ETH-266](ETH-266-dot-stacking.md).
2. Preserve posthumous kill credit, Trophies and Codex progress. Only eligible living adventurers share XP.
3. Preserve credit across floors. Use existing XP sharing on the victim's floor, including the living killer if present and allies within six tiles of the victim or a same-floor killer. See [ETH-267](../sim-core/ETH-267-fallen-floor-scheduling.md) and [ETH-268](../sim-core/ETH-268-monster-stairs.md).
4. Apply full on-kill benefits to eligible living killers. This supersedes the delayed-kill exclusion for cooldown cuts in [ETH-218](../characters/ETH-218-talent-mechanics.md). Retain normal trigger requirements.

Keep the actual lethal status visible in the death log, even when the killer is known. Check that the run summary and live kill counts agree.

## Linked follow-ups
- [ETH-269](../sim-core/ETH-269-party-stairs-experiment.md) compares group travel with separate stair use as a possible Omen. Cross-floor credit still applies when parties split.
- [ETH-270](../ui-shell/ETH-270-damage-breakdown.md) keeps compact totals on the cards and shows the detailed breakdown in tooltips. Preserve enough attribution for nonlethal ticks as well as kills when designing the event data.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 1 (ETH-261 and ETH-262).
- 2026-12-12: Nate chose A, A, A, B for Q1–Q4. Q5 remains open between B and C. No implementation started.
- 2026-12-12: Nate chose C with B's compact presentation for Q5. Filed ETH-270 for the statistics work and ETH-269 for the separate stairs experiment. All five design questions are resolved.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 1 on `m541`. Nate will review the item spec before implementation.
- 2026-12-12: Nate requested parallel work on M5.4.1 Wave 1 (ETH-261 and ETH-262). Codex claimed ETH-262 on `m541-eth-262` in `.claude/worktrees/m541-eth-262`, targeting `m541`. GPT-6.2 Sol will draft the spec for Nate before implementation.
