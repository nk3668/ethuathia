/**
 * The stat caches (ETH-352: compiled talents, worn gear bundles, training, good fit): every stat and
 * its parts read the same from a warm cache as from a `structuredClone` of the state, whose objects
 * have new identities, so nothing in it has been cached yet.
 */
import { describe, expect, it } from 'vitest';
import { fullTreeBuild } from '../../src/content';
import { Rng } from '../../src/core';
import { createRun, step } from '../../src/sim';
import type { AiActor, EntityId, RunState } from '../../src/sim';
import { newItem } from '../../src/sim/items/instance';
import { getStats } from '../../src/sim/stats/getStat';
import { grantXp } from '../../src/sim/stats/leveling';

const CLASSES_FIELDED = ['class.vanguard', 'class.runeward', 'class.lorekeeper', 'class.reaver'];

function party(seed: number): RunState {
  const rng = Rng.seeded(seed);
  return createRun(
    {
      party: CLASSES_FIELDED.map((classId, i) => ({ name: `Hero ${i}`, classId, raceId: 'race.human', talents: fullTreeBuild(classId, rng) })),
    },
    seed,
  );
}

/** Reads every actor's stats from `state` (warm) and from a clone of it (cold), and compares them. */
function expectFresh(state: RunState, when: string): void {
  const cold = structuredClone(state);
  for (const entity of Object.values(state.entities)) {
    if (entity.actor === undefined) continue;
    const twin = cold.entities[entity.id];
    if (twin === undefined) throw new Error(`No twin for ${entity.id}`);
    expect(getStats(state, entity), `${when}: entity ${entity.id}`).toEqual(getStats(cold, twin));
  }
}

const member = (state: RunState, i: number) => state.entities[state.party[i] as EntityId] as AiActor;

describe('stat caches (ETH-352)', () => {
  it('match a fresh computation through a seeded run', () => {
    const state = party(3);
    expectFresh(state, 'start');
    for (let i = 1; i <= 800; i++) {
      step(state, []);
      if (i % 40 === 0) expectFresh(state, `step ${i}`);
    }
  }, 60_000);

  it('follow changes to gear, level, tactics and who is alive', () => {
    const state = party(1);
    const hero = member(state, 0);
    const sword = newItem('item.arming_sword');
    const inventory = hero.inventory ?? (hero.inventory = { items: [] });
    const damage = () => getStats(state, hero).damage.value;
    expectFresh(state, 'start');

    inventory.equipped = { ...inventory.equipped, mainHand: sword };
    expectFresh(state, 'equip');
    const plain = damage();

    // The same item object, changed: the cache has to see it.
    sword.enchant = 3;
    expectFresh(state, 'enchant');
    expect(damage()).toBeGreaterThan(plain);

    sword.identified = false;
    sword.blessing = 'cursed';
    expectFresh(state, 'curse');
    delete sword.identified;
    expectFresh(state, 'identify');
    delete sword.blessing;
    delete sword.enchant;
    expectFresh(state, 'disenchant');
    expect(damage()).toBe(plain);

    grantXp(state, hero, 1_000_000, 'kill', 'monster.gloam_rat', () => undefined);
    expectFresh(state, 'level up');

    const picks = hero.ai.tactics;
    if (picks === undefined) throw new Error('The hero has no tactics');
    hero.ai.tactics = { ...picks, role: 'tactic.damage', range: 'tactic.back_line', habits: [...picks.habits] };
    expectFresh(state, 'tactics swap');
    Object.assign(hero.ai.tactics, { range: 'tactic.front_line', role: picks.role });
    expectFresh(state, 'tactics changed in place');

    // A party-wide talent aura goes with its holder.
    const warder = member(state, 1);
    const hp = warder.actor.hp;
    warder.actor.hp = 0;
    expectFresh(state, 'ally death');
    warder.actor.hp = hp;
    expectFresh(state, 'revival');
  });
});
