/**
 * The Ash Kilns (ETH-139): the third Underfold stratum's theme, ecology, mini-boss and its two new monsters,
 * checked against DIFFICULTY_PHILOSOPHY section 8 and the page (docs/design/m55-deep.html).
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, bundleRefs, bundleSchema, DUNGEON_UNDERFOLD, familyKey, isZoneAbility, MONSTERS, monsterCostProblems, STATUSES, STRATA } from '../../src/content';
import { monstersForDanger } from '../../src/sim';

const KILNS = STRATA.get('stratum.ash_kilns');
const SALT = STRATA.get('stratum.salt_catacombs');
const MIDDLE = STRATA.get('stratum.middle_workings');
const LOWER = STRATA.get('stratum.lower_workings');
const NEW = ['monster.kiln_stoker', 'monster.cinder_flue'];
const get = (id: string) => MONSTERS.get(id);
const idsAt = (danger: number, eco = KILNS.ecology) => monstersForDanger(danger, eco).map((m) => m.id);

describe('the stratum', () => {
  it('is the third band of the Underfold on the cellblock fortress, with Orsolt and his guard', () => {
    expect(DUNGEON_UNDERFOLD.strata?.[2]?.stratum).toBe(KILNS.id);
    expect(KILNS.floorType).toBe('floor.fortress');
    expect(KILNS.dangerCap).toBeUndefined();
    expect(KILNS.miniBoss?.monster).toBe('monster.kilnmaster_orsolt');
    expect(KILNS.miniBoss?.guards).toEqual([
      { monster: 'monster.cinder_flue', count: { min: 2, max: 2 } },
      { monster: 'monster.kiln_stoker', count: { min: 1, max: 2 } },
      { monster: 'monster.clinker_automaton', count: { min: 1, max: 1 } },
    ]);
  });

  it('draws on the Old Delve families by key, with deep edge spawns from the Salt Catacombs', () => {
    expect(KILNS.ecology?.allowTags).toEqual([familyKey('family.delvers'), familyKey('family.constructs'), familyKey('family.giants'), 'cured_husk', 'grave_sexton']);
    expect(KILNS.ecology?.tagWeights).toEqual({ delvers: 1.5, constructs: 1.5, giants: 1.5, cured_husk: 0.3, grave_sexton: 0.3 });
  });

  it('has at least four drawable monsters at every Danger from 7 to 11 and both new ones are drawable', () => {
    for (let d = 7; d <= 11; d++) expect(idsAt(d).length, `Danger ${d}`).toBeGreaterThanOrEqual(4);
    expect(idsAt(7)).toContain('monster.kiln_stoker');
    expect(idsAt(7)).not.toContain('monster.cinder_flue');
    expect(idsAt(8)).toContain('monster.cinder_flue');
    expect(idsAt(11)).toEqual(expect.arrayContaining(NEW));
    for (const d of [7, 8, 9, 10, 11]) expect(idsAt(d), `Danger ${d}`).not.toContain('monster.kilnmaster_orsolt');
  });

  it('gives the Salt Catacombs the stoker as a 0.3 edge from above, and keeps it out of the Old Delve', () => {
    expect(SALT.ecology?.allowTags).toContain('kiln_stoker');
    expect(SALT.ecology?.tagWeights?.kiln_stoker).toBe(0.3);
    expect(idsAt(7, SALT.ecology)).toContain('monster.kiln_stoker');
    expect(idsAt(10, SALT.ecology)).toContain('monster.kiln_stoker');
    expect(idsAt(10, SALT.ecology)).not.toContain('monster.cinder_flue');
    for (const d of [7, 8, 9, 10, 11]) {
      for (const eco of [MIDDLE.ecology, LOWER.ecology]) for (const id of NEW) expect(idsAt(d, eco), `${id} at ${d}`).not.toContain(id);
    }
    expect(MIDDLE.ecology?.denyTags).toEqual(expect.arrayContaining(['kiln_stoker', 'cinder_flue']));
  });
});

describe('the monsters', () => {
  it('are the page stats on the right families and roles, with Codex text and the default tiers', () => {
    const stoker = get('monster.kiln_stoker');
    expect(stoker).toMatchObject({ family: 'family.delvers', role: 'brute', glyph: { ch: 'N' }, danger: { min: 7, peak: 11, max: 15 } });
    expect(stoker.stats).toMatchObject({ hp: 28, damage: 5, armor: 3, speed: 85 });
    expect(stoker.abilities ?? []).toEqual([]);
    expect(stoker.bundle).toBeUndefined();
    const flue = get('monster.cinder_flue');
    expect(flue).toMatchObject({ family: 'family.constructs', role: 'caster', glyph: { ch: 'O' }, danger: { min: 8, peak: 11, max: 15 } });
    expect(flue.stats).toMatchObject({ hp: 22, damage: 3, armor: 2, speed: 80, mp: 6 });
    for (const id of NEW) {
      const m = get(id);
      expect(m.hint?.length ?? 0, id).toBeGreaterThan(10);
      expect(m.description.length, id).toBeGreaterThan(40);
    }
  });

  it('gives the flue one zone ability that burns, costs MP and recovers, and makes the stoker tankier than a pickman', () => {
    const flue = get('monster.cinder_flue');
    expect(flue.abilities).toEqual(['ability.m_gout_of_cinders']);
    const gout = ABILITIES.get('ability.m_gout_of_cinders');
    expect(isZoneAbility(gout)).toBe(true);
    expect(gout.mp).toBeGreaterThan(0);
    expect(gout.cooldown).toBe(5);
    expect(JSON.stringify(gout.effects)).toContain('status.burning');
    expect(monsterCostProblems(flue)).toEqual([]);
    expect(flue.rules?.[0]?.action.id).toBe('act.lay_zone');
    expect(get('monster.kiln_stoker').stats.armor).toBeGreaterThan(get('monster.delver_pickman').stats.armor);
  });

  it('uses glyphs that no other monster takes, except the boss sharing Dunmarrow letter', () => {
    const owners = (ch: string) => MONSTERS.all().filter((m) => m.glyph.ch === ch).map((m) => m.id);
    expect(owners('N')).toEqual(['monster.kiln_stoker']);
    expect(owners('O')).toEqual(['monster.cinder_flue']);
    expect(owners('D').sort()).toEqual(['monster.foreman_dunmarrow', 'monster.kilnmaster_orsolt']);
  });
});

describe('Kilnmaster Orsolt', () => {
  const orsolt = get('monster.kilnmaster_orsolt');

  it('is a hand-placed boss with no spell and the agreed numbers', () => {
    expect(orsolt).toMatchObject({ unique: true, boss: true, handPlaced: true, family: 'family.delvers', role: 'brute', glyph: { ch: 'D' }, danger: { min: 12, peak: 13, max: 14 } });
    expect(orsolt.stats).toMatchObject({ hp: 92, damage: 8, armor: 4, speed: 85 });
    expect(orsolt.abilities ?? []).toEqual([]);
    expect(orsolt.codexTiers).toBeDefined();
  });

  it('is fed by Stoked while a flue of his group lives', () => {
    expect(orsolt.bundle?.triggers).toEqual([
      { on: 'trigger.turn_start', whileGroupAlive: ['monster.cinder_flue'], effects: [{ kind: 'applyStatus', status: 'status.stoked', turns: 2, to: 'self' }] },
    ]);
    const stoked = STATUSES.get('status.stoked');
    expect(stoked.harmful).toBe(false);
    expect(stoked.bundle.modifiers).toEqual([
      { stat: 'damage', op: 'add', value: 3 },
      { stat: 'speed', op: 'mul', value: 1.2 },
    ]);
  });
});

describe('Trigger.whileGroupAlive', () => {
  const trigger = { on: 'trigger.turn_start', whileGroupAlive: ['monster.cinder_flue'], effects: [{ kind: 'heal' as const, amount: 1 }] };

  it('parses, rejects an empty list and names its monsters as references', () => {
    expect(bundleSchema.safeParse({ triggers: [trigger] }).success).toBe(true);
    expect(bundleSchema.safeParse({ triggers: [{ ...trigger, whileGroupAlive: [] }] }).success).toBe(false);
    expect(bundleRefs('bundle', { triggers: [trigger] })).toContainEqual({ path: 'bundle.triggers[0].whileGroupAlive[0]', kind: 'monster', id: 'monster.cinder_flue' });
  });
});
