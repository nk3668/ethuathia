/**
 * Who a healer's legendary is worth something to (ETH-461): anyone with a cast ability that directly heals an ally.
 * With each class's own abilities.
 */
import { describe, expect, it } from 'vitest';
import { ARTIFACTS } from '../../src/content';
import { createRun, evaluateUpgrade, gearVerdict, getEntity, makeArtifact } from '../../src/sim';
import type { ActorEntity, EntityId, ItemInstance } from '../../src/sim';
import { legendaryPoints } from '../../src/sim/items/legendaryPoints';

const HEALER_ITEMS = [['artifact.candlemother', 6], ['artifact.menders_thimble', 7]] as const;

function hero(classId: string, abilities?: string[]) {
  const state = createRun(
    { party: [{ name: 'Bram', classId, raceId: 'race.human', ...(abilities === undefined ? {} : { abilities }) }], floorText: ['#####', '#@..#', '#####'], monsters: false, legendaries: true },
    4,
  );
  return { state, bram: getEntity(state, state.party[0] as EntityId) as ActorEntity };
}

function art(id: string): ItemInstance {
  const item = makeArtifact(ARTIFACTS.get(id));
  delete item.identified;
  return item;
}

const HEALERS = [
  ['a Lorekeeper', 'class.lorekeeper', undefined],
  ['an Outrider', 'class.outrider', undefined],
  ['a Mistcaller who has learned Purify', 'class.mistcaller', ['ability.spring_rain', 'ability.ember_bolt', 'ability.purify']],
] as const;

const OTHERS = [
  ['a Vanguard', 'class.vanguard'],
  ['a Reaver', 'class.reaver'],
  ['a starting Mistcaller', 'class.mistcaller'],
  ['a Runeward', 'class.runeward'],
] as const;

describe.each(HEALER_ITEMS)('%s', (id, points) => {
  it.each(HEALERS)('counts for %s', (_who, classId, abilities) => {
    const { state, bram } = hero(classId, abilities === undefined ? undefined : [...abilities]);
    expect(legendaryPoints(state, bram, art(id))).toBe(points);
  });

  it.each(OTHERS)('counts nothing for %s', (_who, classId) => {
    const { state, bram } = hero(classId);
    expect(legendaryPoints(state, bram, art(id))).toBe(0);
    expect(legendaryPoints(state, undefined, art(id))).toBe(0);
  });

  it('is preferred to better plain gear by a healer and not by a Vanguard, and never swaps back', () => {
    // The same amulet two points of evasion better than the artifact's plain stats.
    const plain: ItemInstance = { def: 'item.knotwork_pendant', qty: 1, enchant: 9 };
    for (const [classId, wants] of [['class.lorekeeper', true], ['class.vanguard', false]] as const) {
      const { state, bram } = hero(classId);
      (bram.inventory ??= { items: [] }).equipped = { neck: plain };
      expect(gearVerdict(state, bram, art(id), plain).beats, classId).toBe(wants);
      expect(gearVerdict(state, bram, plain, art(id)).beats, classId).toBe(!wants);
      const verdict = evaluateUpgrade(state, bram, art(id));
      expect(verdict.slot, classId).toBe(wants ? 'neck' : null);
      if (wants) expect(verdict.weighing).toContain(`${ARTIFACTS.get(id).name}’s effect (+${points})`);
    }
  });

  it('is told to everyone', () => {
    expect(ARTIFACTS.get(id).legendary?.text).toBeTruthy();
  });
});
