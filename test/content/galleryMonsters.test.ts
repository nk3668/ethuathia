import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  MONSTERS,
  STATUSES,
  STRATUM_MIDDLE_WORKINGS,
  isBlastAbility,
  isHexAbility,
} from '../../src/content';
import { monsterWeightAt } from '../../src/sim';

const NEW_IDS = [
  'monster.delver_sapper',
  'monster.delver_pickman',
  'monster.shoring_post_brace',
  'monster.seam_crawler',
  'monster.lamp_eater_moth',
];

describe('The Lampless Galleries (ETH-236)', () => {
  it('registers the five new monsters', () => {
    for (const id of NEW_IDS) expect(MONSTERS.has(id), id).toBe(true);
  });

  it('gives abilities only to the sapper (blast) and the moth (hex), both finite', () => {
    for (const id of NEW_IDS) {
      const def = MONSTERS.get(id);
      const hasAbility = id === 'monster.delver_sapper' || id === 'monster.lamp_eater_moth';
      expect(def.abilities !== undefined, id).toBe(hasAbility);
    }
    const blast = ABILITIES.get('ability.m_satchel_charge');
    const hex = ABILITIES.get('ability.m_snuff_light');
    expect(isBlastAbility(blast)).toBe(true);
    expect(isHexAbility(hex)).toBe(true);
    for (const a of [blast, hex]) expect((a.mp ?? 0) > 0 && a.cooldown > 0).toBe(true);
    expect(MONSTERS.get('monster.delver_sapper').stats.mp).toBeGreaterThanOrEqual(blast.mp ?? 0);
  });

  it('snuffs sight by 5 and bleeds on the Seam-crawler hit', () => {
    expect(STATUSES.get('status.snuffed').bundle.modifiers).toEqual([{ stat: 'sight', op: 'add', value: -5 }]);
    const bite = MONSTERS.get('monster.seam_crawler').bundle?.triggers?.[0];
    expect(bite?.on).toBe('trigger.hit');
    expect(JSON.stringify(bite?.effects)).toContain('status.bleeding');
  });

  it('boosts the core families, keeps edge monsters at 0.3 and cuts the rest', () => {
    const eco = STRATUM_MIDDLE_WORKINGS.ecology;
    const at = (id: string, danger: number): number => monsterWeightAt(MONSTERS.get(id), danger, eco);
    expect(STRATUM_MIDDLE_WORKINGS.name).toBe('The Lampless Galleries');
    for (const id of NEW_IDS) expect(at(id, 7), id).toBeGreaterThan(0);
    expect(at('monster.slate_hound', 5)).toBeGreaterThan(0);
    expect(at('monster.moss_tender', 4)).toBeGreaterThan(0);
    expect(at('monster.gloam_rat', 4)).toBe(0);
    expect(at('monster.mossling', 4)).toBe(0);
    expect(at('monster.moss_tender', 4)).toBeLessThan(at('monster.slate_hound', 4) * 0.3);
  });
});
