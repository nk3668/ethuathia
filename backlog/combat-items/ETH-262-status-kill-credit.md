---
id: ETH-262
title: Credit kills from damage over time
type: bug
status: idea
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
- [ ] Cover competing statuses, a refreshed status, an absent source and unattributed damage. Never award a spurious party kill.
- [ ] Save before the lethal tick and verify identical attribution and rewards after loading.

## Notes
The review covered PRs #157, #161, #184, #195 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/combat/death.ts](../../src/sim/combat/death.ts).

Who gets credit if another actor refreshes the status or the original caster dies before the lethal tick?

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 1 (ETH-261 and ETH-262).
