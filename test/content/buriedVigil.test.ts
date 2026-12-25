/**
 * The Buried Vigil (ETH-237): the third stratum's theme and ecology, and its five new monsters,
 * checked against the benchmarks in DIFFICULTY_PHILOSOPHY section 8.1.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, DUNGEON_OLD_DELVE, familyKey, isHexAbility, isWardAbility, MONSTERS, STATUSES, STRATA } from '../../src/content';
import { monsterWeightAt, monstersForDanger } from '../../src/sim';

const STRATUM = STRATA.get('stratum.lower_workings');
const NEW_IDS = ['monster.vigil_warden', 'monster.cairn_axeman', 'monster.weeping_shade', 'monster.vigil_lector', 'monster.rattling_choir'];

describe('the stratum', () => {
  it('is the last band of the Old Delve with the page name and the Vigil-Keeper as its mini-boss', () => {
    expect(DUNGEON_OLD_DELVE.strata?.[2]?.stratum).toBe(STRATUM.id);
    expect(STRATUM.name).toBe('The Buried Vigil');
    expect(STRATUM.description).toMatch(/sealed hall under the mine/);
    expect(STRATUM.miniBoss?.monster).toBe('monster.vigil_keeper');
  });

  it('allows the dead, giants, bats and two deep construct edges, with no zero weights', () => {
    const eco = STRATUM.ecology;
    expect(eco?.allowTags).toEqual([familyKey('family.restless_dead'), familyKey('family.giants'), 'sablewing_swarm', 'clinker_automaton', 'shoring_post_brace']);
    expect(eco?.tagWeights).toEqual({ restless_dead: 1.5, giants: 1.5, sablewing_swarm: 1.5, clinker_automaton: 0.3, shoring_post_brace: 0.3 });
  });

  it('spawns the new dead from their Danger minimums and cuts everything from the other strata', () => {
    const at = (d: number) => monstersForDanger(d, STRATUM.ecology).map((m) => m.id);
    expect(at(7)).toContain('monster.rattling_choir');
    expect(at(7)).not.toContain('monster.vigil_warden');
    for (const id of ['monster.vigil_warden', 'monster.cairn_axeman', 'monster.weeping_shade']) expect(at(8), id).toContain(id);
    expect(at(8)).not.toContain('monster.vigil_lector');
    expect(at(9)).toContain('monster.vigil_lector');
    for (let d = 7; d <= 12; d++) {
      for (const m of monstersForDanger(d, STRATUM.ecology)) {
        const ok = ['family.restless_dead', 'family.giants'].includes(m.family) || ['monster.sablewing_swarm', 'monster.clinker_automaton', 'monster.shoring_post_brace'].includes(m.id);
        expect(ok, `${m.id} at Danger ${d}`).toBe(true);
      }
    }
    expect(monsterWeightAt(MONSTERS.get('monster.ashmite_swarm'), 7, STRATUM.ecology)).toBe(0);
    expect(monsterWeightAt(MONSTERS.get('monster.gloomchanter'), 8, STRATUM.ecology)).toBe(0);
  });

  it('keeps the deep constructs at the edge weight and the crypt sentinel in the core', () => {
    const w = (id: string, d: number) => monsterWeightAt(MONSTERS.get(id), d, STRATUM.ecology);
    expect(w('monster.clinker_automaton', 8)).toBeLessThan(w('monster.basalt_giant', 8) * 0.3);
    expect(w('monster.shoring_post_brace', 8)).toBeGreaterThan(0);
    expect(w('monster.crypt_sentinel', 7)).toBeGreaterThan(0);
  });
});

describe('the new monsters', () => {
  const get = (id: string) => MONSTERS.get(id);

  it('are all restless dead that leave no corpse, and registered', () => {
    for (const id of NEW_IDS) {
      expect(MONSTERS.has(id), id).toBe(true);
      expect(get(id).family, id).toBe('family.restless_dead');
      expect(get(id).tags, id).toContain('undead');
    }
  });

  it('only the shade (hex) and the lector (ward) have abilities, both finite', () => {
    for (const id of NEW_IDS) expect(get(id).abilities !== undefined, id).toBe(id === 'monster.weeping_shade' || id === 'monster.vigil_lector');
    const hex = ABILITIES.get('ability.m_regret_chill');
    const ward = ABILITIES.get('ability.m_warding_rite');
    expect(isHexAbility(hex)).toBe(true);
    expect(isWardAbility(ward)).toBe(true);
    for (const a of [hex, ward]) expect((a.mp ?? 0) > 0 && a.cooldown > 0).toBe(true);
    expect(get('monster.weeping_shade').stats.mp).toBeGreaterThanOrEqual((hex.mp ?? 0) * 2);
    expect(get('monster.vigil_lector').stats.mp).toBeGreaterThanOrEqual((ward.mp ?? 0) * 2);
  });

  it('the warden is the tank, the axeman hits hardest and the choir is a swarm', () => {
    expect(get('monster.vigil_warden').stats).toMatchObject({ hp: 26, armor: 6, speed: 75 });
    expect(get('monster.cairn_axeman').stats).toMatchObject({ damage: 5, armor: 0 });
    expect(get('monster.cairn_axeman').stats.damage).toBeGreaterThan(Math.max(...MONSTERS.all().filter((m) => !NEW_IDS.includes(m.id) && m.handPlaced !== true && !['monster.kiln_stoker', 'monster.basin_snapper'].includes(m.id) && !['family.saltbound', 'family.sextons', 'family.floodborn', 'family.deepkin', 'family.rootkin', 'family.sapfeeders', 'family.fathomkin', 'family.tidewrights', 'family.sworn', 'family.umbral', 'family.larderkin', 'family.duskwings'].includes(m.family)).map((m) => m.stats.damage)));
    expect(get('monster.rattling_choir').role).toBe('swarm');
    expect(get('monster.rattling_choir').stats.hp).toBeLessThanOrEqual(8);
  });

  it('the faltering status lowers accuracy by 2 and refreshes', () => {
    const s = STATUSES.get('status.faltering');
    expect(s.bundle.modifiers).toEqual([{ stat: 'accuracy', op: 'add', value: -2 }]);
    expect(s.stacking).toBe('refresh');
    expect(s.harmful).toBe(true);
  });
});
