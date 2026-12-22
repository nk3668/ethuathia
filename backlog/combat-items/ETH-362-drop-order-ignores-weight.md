---
id: ETH-362
title: Account for weight when an overloaded adventurer drops items
type: bug
status: done
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-337]
created: 2026-12-21
updated: 2026-12-22
---

## Summary
An overloaded adventurer drops cheap light items first, then the heavy one that actually had to go, then picks the light ones back up.

## Why
`lowestValueIndex` (`src/sim/items/inventory.ts`) drops by unit value and ignores weight, and `wantsItem` simulates the same order. In the ETH-337 trace, 26 of 38 solo sorts took back something they had just dropped. It ends, but it wastes turns, and it makes the `wantsItem` comment ("never drops something it would pick up again") untrue. Design: `CLAUDE.md` §5.3.

## Acceptance criteria
- [x] An overloaded adventurer does not pick back up what it just dropped to get within its carry limit.
- [x] The drop rule, the salvage rule and `wantsItem` agree on what goes.
- [x] Relics, reagents, spare kit weapons and items the player pinned keep their current protection.
- [x] Checked with the 20-seed runs for an AI change.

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

## Spec (approved by Nate, 2026-12-22)
**Rule**
1. Go through droppable units by lowest value per weight, the latest entry first on a tie, until the pack is within Carry. Items marked `keep` come after everything else.
2. Go back through that set from the highest value per weight to the lowest (`keep` items first of all) and keep any unit that would still fit.
3. Drop what is left, one stack per turn, lowest value per weight first. Re-planning after each drop gives the same remaining set, so nothing is saved.

**Code:** one planner in `src/sim/items/inventory.ts` replaces `lowestValueIndex`. The drop, salvage, stash (rule and stairs pass) and hand-over rules and `wantsItem` all use it. Rule ids, protections, the never-split-a-mixed-stack rule and known-information-only valuing stay. No save change.

**Text:** "least valuable" becomes "worth least for its weight" wherever the player or a doc sees it.

**Edge case:** `wantsItem` always wants a clear upgrade, but the overloaded equip rule skips a change of weapon kind. Check whether such an item can be dropped and picked up in a loop. If it can, Nate chooses the fix.

**Checks:** the reproduction above, a seeded property test over random packs, and 20 seeds each before and after on the Old Delve (solo, and a progressed party of four) and the Underfold (`uf_ready`). No tuning here. Peer review: High (AI decisions, changed test expectations).

**Decision (edge case, 2026-12-22):** it does loop, on `main` too: an overloaded adventurer picks up a weapon of the kind their Range pick wants, drops it before equipping it, and picks it up again. Nate chose to judge a change of weapon kind by the drop planner at pickup, so it is taken only if it would survive. Rejected: equipping it while overloaded, and protecting it from being dropped.

**Decision:** Nate chose lowest value per weight over "cheapest first, minus the needless" and "fewest items dropped".

## Log
- 2026-12-21: Filed at Nate's request from the ETH-337 trace (M5.6 Wave 2). Not placed in a wave.
- 2026-12-22: Started in M5.6 Wave 7 (with ETH-359) on `eth-362-drop-order`, from `m56-wave-7`; worktree `.claude/worktrees/eth-362`. Claude (Sonnet builder, Opus orchestrator). Nate approved the spec and authorized merging this wave's item PRs into the wave branch.
- 2026-12-22: Done in PR [#331](https://github.com/nk3668/ethuathia/pull/331) into `m56-wave-7`. Self-review of the published diff found no issues. 4,032 tests, typecheck, lint and content validation pass after merging the wave branch; pack tooltip checked in the dev app. 20 seeds each, before and after, no turn caps. Old Delve solo: wins 9 to 10, stuck 14 to 10, Trophies 845.5 to 945.5, dropped then retaken 57 to 11. Old Delve party of four: wins 20 to 20, stuck 9 to 14, Trophies 1753.4 to 1711.6, retaken 51 to 5. Underfold `uf_ready`: wins 12 to 16, stuck 24 to 52, Trophies 13,192.8 to 16,209.0, retaken 1,000 to 157. The retakes traced (51, in 6 seeds) each followed something new, such as a scroll read or a level gained. The Underfold rise is for the balance items (ETH-360, ETH-299) to judge; nothing was tuned. Noticed, not changed: 23 of the 52 Underfold stuck events are one seed, where the party waits at the stairs for a member who keeps resting after fleeing; a light item can be retaken once after a change of weapon kind, never in a loop. Peer review: High, recommended on the wave PR; Nate authorized merging this wave's item PRs into the wave branch.
