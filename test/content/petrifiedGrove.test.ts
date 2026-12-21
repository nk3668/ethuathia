/**
 * The Petrified Grove (ETH-251): the fifth Underfold stratum's theme, ecology, mini-boss and its four new
 * monsters, checked against DIFFICULTY_PHILOSOPHY section 8.1 and the page (docs/design/m55-deep.html).
 */
import { describe, expect, it } from 'vitest';
import { bundleRefs, bundleSchema } from '../../src/content/bundles';
import { ABILITIES, DUNGEON_UNDERFOLD, FLOOR_TYPES, isHexAbility, isZoneAbility, MONSTERS, STRATA, familyKey, monsterLeavesCorpse } from '../../src/content';
import { monsterWeightAt, monstersForDanger } from '../../src/sim';

const STRATUM = STRATA.get('stratum.petrified_grove');
const CATACOMBS = STRATA.get('stratum.salt_catacombs');
const NEW_IDS = ['monster.heartwood_sentry', 'monster.barkreaver', 'monster.thornsower', 'monster.pollen_mites'];

describe('the stratum', () => {
  it('is the fifth band of the Underfold on vast caves, with Old Ironbole and its guard, and no Danger cap', () => {
    expect(DUNGEON_UNDERFOLD.strata?.[4]?.stratum).toBe(STRATUM.id);
    expect(STRATUM.floorType).toBe('floor.caves_vast');
    expect(FLOOR_TYPES.get('floor.caves_vast').size).toEqual({ w: 100, h: 50 });
    expect(STRATUM.dangerCap).toBeUndefined();
    expect(STRATUM.encounters?.budgetMul).toBe(1.48);
    expect(STRATUM.miniBoss?.monster).toBe('monster.old_ironbole');
    expect(STRATUM.miniBoss?.guards).toEqual([
      { monster: 'monster.barkreaver', count: { min: 2, max: 2 } },
      { monster: 'monster.thornsower', count: { min: 2, max: 2 } },
    ]);
  });

  it('allows the two families, the grave-sexton and the Deepkin at the edge, with no zero weights', () => {
    const eco = STRATUM.ecology;
    expect(eco?.allowTags).toEqual([familyKey('family.rootkin'), familyKey('family.sapfeeders'), 'grave_sexton', 'anvil_crab', 'deepkin']);
    expect(eco?.tagWeights).toEqual({ rootkin: 1.5, sapfeeders: 1.5, grave_sexton: 0.3, anvil_crab: 0.3, deepkin: 0.3 });
  });

  it('never has an empty pool at Danger 15 to 20, brings each monster from its minimum, and holds only its own plus the Deepkin edge (ETH-315)', () => {
    const at = (d: number) => monstersForDanger(d, STRATUM.ecology).map((m) => m.id);
    for (let d = 15; d <= 20; d++) {
      expect(at(d).length, `Danger ${d}`).toBeGreaterThan(0);
      for (const m of monstersForDanger(d, STRATUM.ecology)) {
        const ok = ['family.rootkin', 'family.sapfeeders', 'family.deepkin'].includes(m.family) || m.id === 'monster.grave_sexton' || m.id === 'monster.anvil_crab';
        expect(ok, `${m.id} at Danger ${d}`).toBe(true);
      }
    }
    for (const id of ['monster.heartwood_sentry', 'monster.barkreaver', 'monster.pollen_mites']) expect(at(15)).toContain(id);
    expect(at(15)).not.toContain('monster.thornsower');
    expect(at(16)).toContain('monster.thornsower');
    expect(at(15)).toContain('monster.grave_sexton');
    expect(monsterWeightAt(MONSTERS.get('monster.crypt_sentinel'), 15, STRATUM.ecology)).toBe(0);
  });

  it('lets the barkreaver edge into the Salt Catacombs at 0.3 from Danger 15', () => {
    expect(CATACOMBS.ecology?.tagWeights?.barkreaver).toBe(0.3);
    const at = (d: number) => monstersForDanger(d, CATACOMBS.ecology).map((m) => m.id);
    expect(at(14)).not.toContain('monster.barkreaver');
    expect(at(15)).toContain('monster.barkreaver');
  });
});

describe('the monsters', () => {
  const get = (id: string) => MONSTERS.get(id);

  it('are registered, in the two families, with the tuned glyphs and stats', () => {
    for (const id of NEW_IDS) expect(MONSTERS.has(id), id).toBe(true);
    expect(get('monster.heartwood_sentry')).toMatchObject({ family: 'family.rootkin', glyph: { ch: 'Y' }, stats: { hp: 62, damage: 10, armor: 6, speed: 70 } });
    expect(get('monster.barkreaver')).toMatchObject({ family: 'family.rootkin', glyph: { ch: 'R' }, danger: { min: 15, peak: 19, max: 24 }, stats: { hp: 48, damage: 11, armor: 2, speed: 95 } });
    expect(get('monster.thornsower')).toMatchObject({ family: 'family.rootkin', glyph: { ch: 'j' }, role: 'caster', stats: { hp: 40, damage: 5, armor: 2, speed: 90, mp: 6 } });
    expect(get('monster.pollen_mites')).toMatchObject({ family: 'family.sapfeeders', glyph: { ch: 'μ' }, role: 'swarm', stats: { hp: 22, damage: 5, evasion: 3, speed: 110 } });
  });

  it('give only the thornsower an ability; the rootkin leave no corpse', () => {
    for (const id of ['monster.heartwood_sentry', 'monster.barkreaver', 'monster.pollen_mites']) expect(get(id).abilities, id).toBeUndefined();
    expect(get('monster.thornsower').abilities).toEqual(['ability.m_sow_thornseed']);
    for (const id of [...NEW_IDS, 'monster.old_ironbole']) expect(monsterLeavesCorpse(get(id)), id).toBe(false);
  });

  it('lay thornseed as a damaging zone that costs MP and recovers, and the thornsower lays it before its caster rules', () => {
    const sow = ABILITIES.get('ability.m_sow_thornseed');
    expect(isZoneAbility(sow)).toBe(true);
    expect(isHexAbility(sow)).toBe(false);
    expect(sow.cooldown).toBe(6);
    expect(sow.mp).toBeGreaterThan(0);
    const zone = sow.effects[0]?.effect;
    expect(zone).toMatchObject({ kind: 'createZone', affects: 'foes', radius: 1, turns: 6, effects: [{ kind: 'damage', amount: 3 }] });
    expect(get('monster.thornsower').rules?.[0]?.action.id).toBe('act.lay_zone');
    expect(get('monster.thornsower').rules?.map((r) => r.action.id)).toContain('act.keep_distance');
  });

  it('the pollen-mites bleed on a hit as a passive, with no ability', () => {
    const trigger = get('monster.pollen_mites').bundle?.triggers?.[0];
    expect(trigger).toMatchObject({ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', to: 'other' }] });
  });

  it('Old Ironbole is the stratum boss: a unique with the boss flag, no ability, and a regrowth that burning stops', () => {
    const boss = get('monster.old_ironbole');
    expect(boss).toMatchObject({ unique: true, boss: true, handPlaced: true, family: 'family.rootkin', role: 'brute', glyph: { ch: 'Y' } });
    expect(boss.abilities).toBeUndefined();
    expect(boss.bundle?.triggers).toEqual([{ on: 'trigger.turn_start', unlessStatus: ['status.burning'], effects: [{ kind: 'heal', amount: 6 }] }]);
    expect(boss.stats.hp).toBeGreaterThan(Math.max(...NEW_IDS.map((id) => get(id).stats.hp)));
  });
});

describe('Trigger.unlessStatus', () => {
  const bundle = { triggers: [{ on: 'trigger.turn_start', unlessStatus: ['status.burning'], effects: [{ kind: 'heal' as const, amount: 4 }] }] };

  it('is accepted by the schema, refused when empty, and its status is a checked reference', () => {
    expect(bundleSchema.safeParse(bundle).success).toBe(true);
    expect(bundleSchema.safeParse({ triggers: [{ ...bundle.triggers[0], unlessStatus: [] }] }).success).toBe(false);
    expect(bundleRefs('bundle', bundle)).toContainEqual({ path: 'bundle.triggers[0].unlessStatus[0]', kind: 'status', id: 'status.burning' });
  });
});
