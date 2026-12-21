/**
 * The Salt Catacombs (ETH-140): the fourth Underfold stratum's theme, ecology, mini-boss, and its four
 * new monsters, checked against DIFFICULTY_PHILOSOPHY section 8.1 and the page (docs/design/m55-deep.html).
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, DUNGEON_UNDERFOLD, FLOOR_TYPES, isHexAbility, isZoneAbility, MONSTERS, familyKey, STATUSES, STRATA } from '../../src/content';
import { monsterWeightAt, monstersForDanger } from '../../src/sim';

const STRATUM = STRATA.get('stratum.salt_catacombs');
const NEW_IDS = ['monster.cured_husk', 'monster.brineveil', 'monster.grave_sexton', 'monster.thurifer'];

describe('the stratum', () => {
  it('is the fourth band of the Underfold on wide halls, with the Reliquarian and its guard', () => {
    expect(DUNGEON_UNDERFOLD.strata?.[3]?.stratum).toBe(STRATUM.id);
    expect(STRATUM.floorType).toBe('floor.halls_wide');
    expect(FLOOR_TYPES.get('floor.halls_wide').size).toEqual({ w: 96, h: 48 });
    expect(STRATUM.miniBoss?.monster).toBe('monster.reliquarian');
    expect(STRATUM.miniBoss?.guards).toEqual([
      { monster: 'monster.cured_husk', count: { min: 2, max: 2 } },
      { monster: 'monster.thurifer', count: { min: 2, max: 2 } },
      { monster: 'monster.grave_sexton', count: { min: 1, max: 1 } },
    ]);
  });

  it('keeps the tuned Underfold encounter profile', () => {
    expect(STRATUM.encounters?.budgetMul).toBe(1.55);
  });

  it('allows the two families and five edge monsters, with no zero weights', () => {
    const eco = STRATUM.ecology;
    expect(eco?.allowTags).toEqual([familyKey('family.saltbound'), familyKey('family.sextons'), 'basalt_giant', 'kiln_stoker', 'barkreaver', 'weeping_shade', 'grave_cantor']);
    expect(eco?.tagWeights).toEqual({ saltbound: 1.5, sextons: 1.5, basalt_giant: 0.3, kiln_stoker: 0.3, barkreaver: 0.3, weeping_shade: 0.3, grave_cantor: 0.3 });
  });

  it('spawns each new monster from its Danger minimum and nothing from outside the stratum', () => {
    const at = (d: number) => monstersForDanger(d, STRATUM.ecology).map((m) => m.id);
    expect(at(11)).toContain('monster.cured_husk');
    expect(at(11)).not.toContain('monster.brineveil');
    expect(at(12)).toContain('monster.brineveil');
    expect(at(12)).toContain('monster.grave_sexton');
    expect(at(12)).not.toContain('monster.thurifer');
    expect(at(13)).toContain('monster.thurifer');
    for (let d = 11; d <= 16; d++) {
      for (const m of monstersForDanger(d, STRATUM.ecology)) {
        const ok = ['family.saltbound', 'family.sextons'].includes(m.family) || m.id === 'monster.basalt_giant' || m.id === 'monster.kiln_stoker' || m.id === 'monster.barkreaver' || m.id === 'monster.weeping_shade' || m.id === 'monster.grave_cantor';
        expect(ok, `${m.id} at Danger ${d}`).toBe(true);
      }
    }
    expect(monsterWeightAt(MONSTERS.get('monster.crypt_sentinel'), 10, STRATUM.ecology)).toBe(0);
  });
});

describe('the monsters', () => {
  const get = (id: string) => MONSTERS.get(id);

  it('are registered, in the two families, with the tuned glyphs and stats', () => {
    for (const id of NEW_IDS) expect(MONSTERS.has(id), id).toBe(true);
    expect(get('monster.cured_husk')).toMatchObject({ family: 'family.saltbound', glyph: { ch: 'Z' }, stats: { hp: 48, damage: 8, armor: 4, speed: 80 } });
    expect(get('monster.brineveil')).toMatchObject({ family: 'family.saltbound', glyph: { ch: 'v' }, stats: { hp: 34, damage: 6, armor: 2, speed: 90 } });
    expect(get('monster.grave_sexton')).toMatchObject({ family: 'family.sextons', glyph: { ch: 'Σ' }, stats: { hp: 42, damage: 10, armor: 2, speed: 95 } });
    expect(get('monster.thurifer')).toMatchObject({ family: 'family.sextons', glyph: { ch: 'a' }, stats: { hp: 34, damage: 6, armor: 2, speed: 90 } });
  });

  it('give only the brineveil and the thurifer an ability, and the husk and the preserved dead leave no corpse', () => {
    expect(get('monster.cured_husk').abilities).toBeUndefined();
    expect(get('monster.grave_sexton').abilities).toBeUndefined();
    expect(get('monster.brineveil').abilities).toEqual(['ability.m_salting']);
    expect(get('monster.thurifer').abilities).toEqual(['ability.m_smothering_censer']);
    expect(get('monster.cured_husk').tags).toContain('undead');
    expect(get('monster.brineveil').tags).toContain('undead');
  });

  it('use abilities of the right kind that cost MP and recover', () => {
    const salting = ABILITIES.get('ability.m_salting');
    const censer = ABILITIES.get('ability.m_smothering_censer');
    expect(isHexAbility(salting)).toBe(true);
    expect(isZoneAbility(salting)).toBe(false);
    expect(isZoneAbility(censer)).toBe(true);
    expect(isHexAbility(censer)).toBe(false);
    for (const a of [salting, censer]) {
      expect(a.mp, a.id).toBeGreaterThan(0);
      expect(a.cooldown, a.id).toBeGreaterThan(0);
    }
  });

  it('the Reliquarian is the stratum boss: a unique with the boss flag and the Salting ability', () => {
    const boss = get('monster.reliquarian');
    expect(boss).toMatchObject({ unique: true, boss: true, handPlaced: true, family: 'family.sextons', role: 'caster', glyph: { ch: 'Z' } });
    expect(boss.abilities).toEqual(['ability.m_salting']);
  });
});

describe('status.salted', () => {
  it('is a harmful debuff that halves healing taken', () => {
    const salted = STATUSES.get('status.salted');
    expect(salted.harmful).toBe(true);
    expect(salted.bundle?.modifiers).toEqual([{ stat: 'healingPercent', op: 'mul', value: 0.5 }]);
  });
});
