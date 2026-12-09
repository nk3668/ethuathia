/**
 * The Weeping Outworks (ETH-235): the first stratum's theme and ecology, and its three new monsters
 * (Shelf beetle, Tuskback boar, Dustcap), checked against the benchmarks in DIFFICULTY_PHILOSOPHY §8.1.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, DUNGEON_OLD_DELVE, familyKey, MONSTERS, STATUSES, STRATA } from '../../src/content';
import { monsterWeightAt, monstersForDanger } from '../../src/sim';

const STRATUM = STRATA.get('stratum.upper_workings');
const CORE = ['family.vermin', 'family.mossfolk', 'family.fungi', 'family.bogkin'];

describe('the stratum', () => {
  it('is the first band of the Old Delve with the page name and no mini-boss yet', () => {
    expect(DUNGEON_OLD_DELVE.strata?.[0]?.stratum).toBe(STRATUM.id);
    expect(STRATUM.name).toBe('The Weeping Outworks');
    expect(STRATUM.description).toMatch(/Water drips from every beam/);
    expect(STRATUM.miniBoss).toBeUndefined();
  });

  it('boosts its four core families and cuts every other family', () => {
    const weights = STRATUM.ecology?.tagWeights ?? {};
    for (const f of CORE) expect(weights[familyKey(f)], f).toBe(1.5);
    const others = ['family.delvers', 'family.constructs', 'family.tunnel_beasts', 'family.restless_dead', 'family.giants'];
    for (const f of others) expect(weights[familyKey(f)], f).toBe(0);
    expect(STRATUM.ecology?.allowTags).toBeUndefined();
  });

  it('spawns only core families on floors 1 to 4, and cuts the Crypt sentinel and Slate hound', () => {
    for (let d = 1; d <= 4; d++) {
      const pool = monstersForDanger(d, STRATUM.ecology);
      expect(pool.length, `Danger ${d}`).toBeGreaterThanOrEqual(4);
      for (const m of pool) expect(CORE, `${m.id} at Danger ${d}`).toContain(m.family);
    }
    expect(monsterWeightAt(MONSTERS.get('monster.crypt_sentinel'), 4, STRATUM.ecology)).toBe(0);
    expect(monsterWeightAt(MONSTERS.get('monster.slate_hound'), 4, STRATUM.ecology)).toBe(0);
  });

  it('brings in the new monsters at their Danger floors', () => {
    const at = (d: number) => monstersForDanger(d, STRATUM.ecology).map((m) => m.id);
    expect(at(1)).not.toContain('monster.shelf_beetle');
    expect(at(2)).toContain('monster.shelf_beetle');
    expect(at(2)).not.toContain('monster.tuskback_boar');
    expect(at(3)).toContain('monster.tuskback_boar');
    expect(at(3)).toContain('monster.dustcap');
  });
});

describe('the new monsters', () => {
  const beetle = MONSTERS.get('monster.shelf_beetle');
  const boar = MONSTERS.get('monster.tuskback_boar');
  const dustcap = MONSTERS.get('monster.dustcap');

  it('the beetle is the tanky specialist: armor 3, slow, feeble blows, no ability', () => {
    expect(beetle.stats).toMatchObject({ armor: 3, damage: 0, speed: 80 });
    expect(beetle.role).toBe('brute');
    expect(beetle.abilities).toBeUndefined();
    expect(beetle.family).toBe('family.vermin');
  });

  it('the boar hits hard for its HP: top damage of the band, low HP, no armor, no ability', () => {
    expect(boar.stats).toMatchObject({ damage: 3, armor: 0 });
    expect(boar.stats.hp).toBeLessThanOrEqual(8);
    expect(boar.abilities).toBeUndefined();
    expect(boar.family).toBe('family.vermin');
  });

  it('only the Dustcap has an ability, a hex of the drowsy slow with no damage', () => {
    expect(beetle.abilities ?? []).toEqual([]);
    expect(boar.abilities ?? []).toEqual([]);
    expect(dustcap.abilities).toEqual(['ability.m_drowsing_spores']);
    expect(dustcap.role).toBe('caster');
    const spores = ABILITIES.get('ability.m_drowsing_spores');
    expect(spores.effects).toEqual([{ effect: { kind: 'applyStatus', status: 'status.drowsy', turns: 4, to: 'other' } }]);
    const drowsy = STATUSES.get('status.drowsy');
    expect(drowsy.harmful).toBe(true);
    expect(drowsy.bundle?.modifiers).toEqual([{ stat: 'speed', op: 'mul', value: 0.75 }]);
  });

  it('each has its own glyph letter, so color never carries the meaning alone', () => {
    const letters = MONSTERS.all().map((m) => m.glyph.ch);
    for (const m of [beetle, boar, dustcap]) expect(letters.filter((c) => c === m.glyph.ch), m.id).toHaveLength(1);
  });
});
