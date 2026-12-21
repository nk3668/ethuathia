/**
 * The Hollow Court (ETH-253): the seventh Underfold stratum's theme, ecology, mini-boss and its four new monsters,
 * checked against DIFFICULTY_PHILOSOPHY section 8 and the page (docs/design/m55-deep.html).
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, DUNGEON_UNDERFOLD, familyKey, isCleanseAbility, isSpurAbility, isWardAbility, MONSTERS, monsterCostProblems, STATUSES, STRATA } from '../../src/content';
import { monstersForDanger } from '../../src/sim';

const STRATUM = STRATA.get('stratum.hollow_court');
const FATHOMS = STRATA.get('stratum.black_fathoms');
const IDS = ['monster.oathshield', 'monster.oathblade', 'monster.vow_keeper', 'monster.dusk_stalker'];
const get = (id: string) => MONSTERS.get(id);

describe('the stratum', () => {
  it('is the last band of the Underfold on the vast fortress, with the Castellan and its guard', () => {
    expect(DUNGEON_UNDERFOLD.strata?.[6]?.stratum).toBe(STRATUM.id);
    expect(STRATUM.floorType).toBe('floor.fortress_vast');
    expect(STRATUM.dangerCap).toBeUndefined();
    expect(STRATUM.encounters?.budgetMul).toBe(2.05);
    expect(STRATUM.miniBoss?.monster).toBe('monster.unsworn_castellan');
    expect(STRATUM.miniBoss?.guards).toEqual([
      { monster: 'monster.oathshield', count: { min: 2, max: 2 } },
      { monster: 'monster.vow_keeper', count: { min: 2, max: 2 } },
      { monster: 'monster.oathblade', count: { min: 1, max: 1 } },
    ]);
  });

  it('allows the two families, the harpooner and the Deepkin as 0.3 edges, with no placeholders', () => {
    expect(STRATUM.ecology?.allowTags).toEqual([familyKey('family.sworn'), familyKey('family.umbral'), 'harpooner', 'deepkin']);
    expect(STRATUM.ecology?.tagWeights).toEqual({ sworn: 1.5, umbral: 1.5, harpooner: 0.3, deepkin: 0.3 });
  });

  it('has at least four drawable monsters at every Danger from 19 to 25, and every new one is drawable', () => {
    for (let d = 19; d <= 25; d++) expect(monstersForDanger(d, STRATUM.ecology).length, `Danger ${d}`).toBeGreaterThanOrEqual(4);
    const drawable = new Set<string>();
    for (let d = 19; d <= 29; d++) for (const m of monstersForDanger(d, STRATUM.ecology)) drawable.add(m.id);
    for (const id of IDS) expect(drawable.has(id), id).toBe(true);
    expect(drawable.has('monster.unsworn_castellan')).toBe(false);
  });

  it('lets the Oathshield edge into the Fathoms from Danger 21 and no other Sworn', () => {
    expect(FATHOMS.ecology?.tagWeights?.oathshield).toBe(0.3);
    const at = (d: number) => monstersForDanger(d, FATHOMS.ecology).map((m) => m.id);
    expect(at(20)).not.toContain('monster.oathshield');
    expect(at(21)).toContain('monster.oathshield');
    for (const id of ['monster.oathblade', 'monster.vow_keeper', 'monster.dusk_stalker']) expect(at(22), id).not.toContain(id);
  });
});

describe('the monsters', () => {
  it('are two families, none a swimmer, each with Codex text and the default tiers', () => {
    for (const id of IDS) {
      const m = get(id);
      expect(m.family, id).toBe(id === 'monster.dusk_stalker' ? 'family.umbral' : 'family.sworn');
      expect(m.tags, id).not.toContain('swimmer');
      expect(m.hint?.length ?? 0, id).toBeGreaterThan(10);
      expect(m.description.length, id).toBeGreaterThan(40);
      expect(m.codexTiers, id).toEqual({ basics: 1, stats: 3, lore: 10 });
      expect(m.danger.min, id).toBeGreaterThanOrEqual(19);
    }
  });

  it('keeps the tuned stats where they hold: shield tankiest, blade hardest, stalker fastest', () => {
    const [shield, blade, keeper, stalker] = IDS.map((id) => get(id).stats);
    expect(shield).toMatchObject({ hp: 112, damage: 16, armor: 9, speed: 75, evasion: 0 });
    expect(blade).toMatchObject({ hp: 90, damage: 22, armor: 4, speed: 95 });
    expect(keeper).toMatchObject({ hp: 78, damage: 10, speed: 90, mp: 10 });
    expect(stalker).toMatchObject({ hp: 78, damage: 18, evasion: 5, speed: 125 });
    expect(Math.max(shield?.hp ?? 0, blade?.hp ?? 0, keeper?.hp ?? 0, stalker?.hp ?? 0)).toBe(shield?.hp);
    expect(Math.max(shield?.damage ?? 0, blade?.damage ?? 0, keeper?.damage ?? 0, stalker?.damage ?? 0)).toBe(blade?.damage);
    expect(get('monster.dusk_stalker').role).toBe('skirmisher');
  });

  it('differs from the Deepkin look-alikes: armor beyond the Vault-shell, and a snuff the Wickhound lacks', () => {
    expect(get('monster.oathshield').stats.armor).toBeGreaterThan(get('monster.vault_shell').stats.armor);
    expect(get('monster.oathshield').bundle?.triggers?.[0]?.effects).toEqual([{ kind: 'applyStatus', status: 'status.stunned', turns: 1, to: 'other' }]);
    expect(get('monster.wickhound').bundle).toBeUndefined();
    expect(get('monster.dusk_stalker').bundle?.triggers?.[0]?.effects).toEqual([{ kind: 'applyStatus', status: 'status.snuffed', turns: 3, to: 'other' }]);
    expect(STATUSES.get('status.stunned').blockedBy).toContain('status.steadied');
  });

  it('only the Vow-keeper has an ability: a finite cleanse that is not a ward or a spur', () => {
    for (const id of IDS) expect(get(id).abilities !== undefined, id).toBe(id === 'monster.vow_keeper');
    const rite = ABILITIES.get('ability.m_rite_of_absolution');
    expect(isCleanseAbility(rite)).toBe(true);
    expect(isWardAbility(rite) || isSpurAbility(rite)).toBe(false);
    expect(rite.mp).toBe(2);
    expect(rite.cooldown).toBe(5);
    expect(monsterCostProblems(get('monster.vow_keeper'))).toEqual([]);
    expect(get('monster.vow_keeper').rules?.[0]?.action.id).toBe('act.absolve_ally');
  });

  it('use unique glyphs that no other monster takes', () => {
    for (const id of IDS) {
      const ch = get(id).glyph.ch;
      const same = MONSTERS.all().filter((m) => m.glyph.ch === ch).map((m) => m.id);
      expect(same.filter((x) => x !== 'monster.unsworn_castellan'), ch).toEqual([id]);
    }
    expect(get('monster.unsworn_castellan').glyph.ch).toBe(get('monster.oathshield').glyph.ch);
  });
});

describe('The Unsworn Castellan', () => {
  it('is a hand-placed boss unique, tanky and hard-hitting, and not in any stratum pool', () => {
    const c = get('monster.unsworn_castellan');
    expect(c).toMatchObject({ handPlaced: true, unique: true, boss: true, family: 'family.sworn' });
    expect(c.stats).toMatchObject({ hp: 340, damage: 36, armor: 11, speed: 105 });
    expect(c.abilities).toBeUndefined();
    expect(c.stats.hp).toBeGreaterThan(get('monster.oathshield').stats.hp * 2);
  });
});

describe('Rite of absolution coverage', () => {
  it('is used on an ally with any harmful status, so its list holds every harmful status in content', () => {
    const rite = ABILITIES.get('ability.m_rite_of_absolution');
    const clause = rite.useWhen?.[0]?.find((c) => c.kind === 'hasStatus');
    const listed = clause?.kind === 'hasStatus' ? clause.statuses : [];
    const harmful = STATUSES.all().filter((s) => s.harmful).map((s) => s.id);
    expect(harmful.length).toBeGreaterThan(10);
    expect(harmful.filter((id) => !listed.includes(id)), 'harmful statuses the Rite would never cleanse').toEqual([]);
    for (const id of listed) expect(STATUSES.get(id).harmful, id).toBe(true);
  });
});
