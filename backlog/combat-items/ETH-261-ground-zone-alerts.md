---
id: ETH-261
title: Keep ground-zone alerts on the correct floor and report wakes
type: bug
status: in-progress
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
- [ ] Reproduce the split party on two different-sized floors. No alert uses coordinates from another floor, and group invariants hold after each pulse.
- [ ] Pursue a living same-floor caster as before. When the caster leaves, dies or disappears, investigate the zone origin. Keep the zone active for its normal duration after the caster dies.
- [ ] Damage always wakes sleepers. A fully resisted debuff alone leaves them asleep. A debuff that lands, even with reduced duration, wakes them. Test a mixed pulse where only one debuff lands.
- [ ] Emit one cause-specific wake message naming the zone for a sighted sleeping group. Repeated pulses on awake monsters produce no duplicate, and unseen sleepers stay hidden.

## Notes
The review covered PRs #174, #184, #220 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/combat/zones.ts](../../src/sim/combat/zones.ts).

## Review decisions
1. **A.** Use the zone origin when the caster is unavailable on that floor. Keep pursuit separate from ownership and kill credit.
2. **A.** Persistent zones survive the caster's death until normal expiration.
3. **C.** Damage always wakes. For debuffs, check whether any harmful status landed. A fully resisted debuff must not alert a sleeping group on its own. Independent cast noise still follows ETH-258.
4. **B.** Name the cause in the wake message, for example “Mire Rune wakes the Gloam Rat and its packmates!” Preserve existing visibility rules.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 1 (ETH-261 and ETH-262).
- 2026-12-12: Nate selected A, A, C, B in the individual design review. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 1 on `m541`. Nate will review the item spec before implementation.
- 2026-12-12: Codex claimed M5.4.1 Wave 1 (ETH-261 and ETH-262) on `m541-eth-261` in `.claude/worktrees/m541-eth-261`, targeting `m541`. Nate selected GPT-6.2 Sol for complex items and GPT-6.1 Terra for straightforward items. Sol handles ETH-261. Awaiting spec approval before implementation.
