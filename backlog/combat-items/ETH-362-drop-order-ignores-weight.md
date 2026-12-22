---
id: ETH-362
title: Account for weight when an overloaded adventurer drops items
type: bug
status: idea
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-337]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
An overloaded adventurer drops cheap light items first, then the heavy one that actually had to go, then picks the light ones back up.

## Why
`lowestValueIndex` (`src/sim/items/inventory.ts`) drops by unit value and ignores weight, and `wantsItem` simulates the same order. In the ETH-337 trace, 26 of 38 solo sorts took back something they had just dropped. It ends, but it wastes turns, and it makes the `wantsItem` comment ("never drops something it would pick up again") untrue. Design: `CLAUDE.md` §5.3.

## Acceptance criteria
- [ ] An overloaded adventurer does not pick back up what it just dropped to get within its carry limit.
- [ ] The drop rule, the salvage rule and `wantsItem` agree on what goes.
- [ ] Relics, reagents, spare kit weapons and items the player pinned keep their current protection.
- [ ] Checked with the 20-seed runs for an AI change.

## Notes
Reproduction from ETH-337: a pack over its limit with a biscuit, jerky and a quilted jerkin drops all three, then picks the jerky and biscuit back up:

```ts
/**
 * Found by ETH-337: `lowestValueIndex` drops by unit value and ignores weight, so an overloaded adventurer sheds light,
 * cheap items before the heavy one that has to go, then picks them up again. Fails on `m56-wave-2`. Goes in `test/sim/`.
 */
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content';
import { carryLimit, carryWeight, checkInvariants, clampVitals, createRun, getEntity, step } from '../../src/sim';
import type { ActorEntity, EntityId, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const CORRIDOR = ['#############', '#@..........#', '#############'];

describe('dropping the least valuable (found by ETH-337)', () => {
  it('does not drop something it picks straight back up when it lightens its pack', () => {
    const state = createRun({ party: [HERO], depth: 1, floorText: CORRIDOR, monsters: false }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    Reflect.deleteProperty(hero, 'inventory');
    clampVitals(state, hero);
    hero.inventory = { items: [{ def: 'item.trail_biscuit', qty: 1 }, { def: 'item.quilted_jerkin', qty: 1 }], equipped: { body: { def: 'item.riveted_mail', qty: 1 } } };
    // Reagents weigh something and are never dropped.
    const filler = ITEMS.get('item.calling_salt');
    const limit = carryLimit(state, hero);
    while (carryWeight(state, hero) + filler.weight <= limit) hero.inventory.items.push({ def: filler.id, qty: 1 });
    hero.inventory.items.push({ def: filler.id, qty: 1 }, { def: filler.id, qty: 1 }, { def: 'item.peppered_jerky', qty: 1 });
    expect(carryWeight(state, hero)).toBeGreaterThan(limit);

    const events: SimEvent[] = [];
    for (let i = 0; i < 12; i++) {
      events.push(...step(state, []));
      expect(checkInvariants(state)).toEqual([]);
    }
    const moved = events.flatMap((e) => (e.type === 'dropped' || e.type === 'pickedUp' ? [`${e.type} ${e.item}`] : []));
    const dropped = events.flatMap((e) => (e.type === 'dropped' ? [e.item] : []));
    const taken = events.flatMap((e) => (e.type === 'pickedUp' ? [e.item] : []));
    expect(taken.filter((id) => dropped.includes(id)), moved.join(', ')).toEqual([]);
  });
});
```

One approach: work out the whole set to drop at once, then use it in the drop rule and in `wantsItem`. Peer review: High (AI decisions).

## Log
- 2026-12-21: Filed at Nate's request from the ETH-337 trace (M5.6 Wave 2). Not placed in a wave.
