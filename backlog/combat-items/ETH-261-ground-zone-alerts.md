---
id: ETH-261
title: Keep ground-zone alerts on the correct floor and report wakes
type: bug
status: idea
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
- [ ] Verify ordinary same-floor alerts and the agreed behavior for an absent caster.
- [ ] Emit one wake event for a sighted sleeping group. Repeated pulses on awake monsters produce no duplicate, and unseen sleepers stay hidden.

## Notes
The review covered PRs #174, #184, #220 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/combat/zones.ts](../../src/sim/combat/zones.ts).

When the caster leaves or dies, should monsters investigate the rune, remember the last local sighting or receive no new pursuit target?

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 1 (ETH-261 and ETH-262).
