import { describe, expect, it } from 'vitest';
import { BOUNTIES, bountyType, DUNGEONS, MONSTER_TEMPLATES, STRATA } from '../../src/content';
import { bountyBoard, bountyRefusal, metBounty, newProfile, runRecord } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { rematchBounties } from '../../src/meta/prepare/bounties';
import { emptyRunResult } from '../../src/sim';

const met = (profile: Profile, id: string, mark: 'seen' | 'killed'): Profile => ({
  ...profile, codex: { ...profile.codex, entries: { ...profile.codex.entries, [id]: [mark] } },
});

describe('new board bounty discovery', () => {
  it.each(['delve', 'fold'])('requires the right discoveries for %s', (key) => {
    const boss = BOUNTIES.get(`bounty.${key}_warden`);
    const elite = BOUNTIES.get(`bounty.${key}_elite`);
    const gold = BOUNTIES.get(`bounty.${key}_gold`);
    const fresh = newProfile();
    expect([boss, elite, gold].map((d) => metBounty(fresh, d))).toEqual([false, false, false]);
    const stratum = DUNGEONS.get(boss.dungeon).strata?.[0]?.stratum;
    if (!stratum) throw new Error('Missing first stratum');
    const monster = STRATA.get(stratum).miniBoss?.monster;
    if (!monster) throw new Error('Missing mini-boss');
    expect(metBounty(met(fresh, monster, 'seen'), boss)).toBe(true);
    expect(metBounty(met(fresh, monster, 'killed'), boss)).toBe(true);
    expect(metBounty(met(fresh, 'monster.gloam_rat', 'seen'), boss)).toBe(false);
    expect(metBounty(met(fresh, 'item.gold', 'seen'), gold)).toBe(true);
    expect(metBounty(met(fresh, 'template.frenzied', 'seen'), elite)).toBe(true);
    const omen = MONSTER_TEMPLATES.all().find((t) => t.tags.includes('omen'));
    if (!omen) throw new Error('Missing Omen template');
    expect(metBounty(met(fresh, omen.id, 'seen'), elite)).toBe(false);
    for (const def of [boss, elite, gold]) expect(bountyRefusal(def, [{ id: 'omen.dry_wells', rank: 2 }])).toBeNull();
    expect(bountyType(boss)).toBe('kill');
    expect(bountyType(elite)).toBe('kill');
  });

  it('keeps one kill at most as the board rotates, including the new hunts', () => {
    let profile = met(met(newProfile(), 'template.frenzied', 'seen'), 'item.gold', 'seen');
    for (const stratum of STRATA.all()) if (stratum.miniBoss !== undefined) profile = met(profile, stratum.miniBoss.monster, 'seen');
    const ids = new Set<string>();
    for (let runs = 0; runs < 80; runs++) {
      const p = { ...profile, history: { ...profile.history, totals: { ...profile.history.totals, runs } } };
      const board = bountyBoard(p, 'dungeon.old_delve');
      expect(board).toEqual(bountyBoard(p, 'dungeon.old_delve'));
      expect(board).toHaveLength(3);
      expect(board.filter((b) => bountyType(b) === 'kill').length).toBeLessThanOrEqual(1);
      board.forEach((b) => ids.add(b.id));
    }
    for (const id of ['bounty.delve_warden', 'bounty.delve_elite', 'bounty.delve_gold']) expect(ids.has(id)).toBe(true);
  });

  it('keeps new board picks in a rematch and new results in history', () => {
    const profile = newProfile();
    const config = { party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], dungeonId: 'dungeon.old_delve', bounties: ['bounty.delve_elite'] };
    expect(rematchBounties(profile, config, config)).toEqual(['bounty.delve_elite']);
    expect(rematchBounties(profile, { ...config, bounties: ['bounty.found_delve_elite'] }, config)).toEqual([]);
    const result = { ...emptyRunResult('wipe'), extras: { 'track.bounties': [
      { bounty: 'bounty.delve_elite', reward: { trophies: 15 }, complete: true },
      { bounty: 'bounty.found_delve_gold', reward: { renown: 15 }, complete: false },
    ] } };
    const record = runRecord(1, result);
    expect(record.bounties).toMatchObject([
      { id: 'bounty.delve_elite', complete: true },
      { id: 'bounty.found_delve_gold', complete: false },
    ]);
    expect(JSON.stringify(record.bounties)).not.toMatch(/floor|depth/i);
  });
});
