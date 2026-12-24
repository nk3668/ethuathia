/**
 * The Deepkin (ETH-315) on hand-built corridors with a fixed seed: the Unraveller's Unpicking gaze, the Cinder-gnats'
 * passive burn, and the deep strata's pools on generated Underfold floors.
 */
import { describe, expect, it } from 'vitest';
import { STRATA } from '../../src/content';
import { floorIdAt, createRun, ensureFloor, floorEcology, getEntity, monstersForDanger, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, EntityId, RunState } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const DEEPKIN = ['monster.rust_tusk', 'monster.vault_shell', 'monster.cinder_gnats', 'monster.wickhound', 'monster.unraveller', 'monster.plinth_colossus'];

/** A hero who stands still, a monster that has seen them, on a dry corridor. */
function duel(def: string, gap: number, seed = 1): { state: RunState; hero: ActorEntity; mob: ActorEntity } {
  const floorText = ['###########', `#@${'.'.repeat(gap)}${'.'.repeat(8 - gap)}#`, '###########'];
  const state = createRun({ party: [HERO], floorText, monsters: false }, seed);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  delete (hero as { ai?: unknown }).ai;
  const mob = spawnMonster(state, def, 'd1', { x: 1 + gap, y: 1 }) as ActorEntity;
  mob.monster = { ...(mob.monster as NonNullable<ActorEntity['monster']>), sighted: true };
  return { state, hero, mob };
}
const statusesOf = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);

describe('the Unraveller', () => {
  it('exposes the hero from range, pays 2 MP, waits out its cooldown and never casts past its pool', () => {
    const { state, hero, mob } = duel('monster.unraveller', 3);
    expect(mob.actor?.mp).toBe(4);
    let casts = 0;
    let mp = mob.actor?.mp as number;
    const turns: number[] = [];
    for (let i = 0; i < 60; i++) {
      step(state, []);
      const now = mob.actor?.mp as number;
      if (now < mp) {
        casts++;
        expect(mp - now).toBe(2);
        turns.push(state.turn);
        if (casts === 1) expect(statusesOf(hero)).toContain('status.exposed');
      }
      mp = now;
      expect(now).toBeGreaterThanOrEqual(0);
    }
    // 4 MP is two casts at most, and the second waits out the 5-turn cooldown.
    expect(casts).toBe(2);
    expect((turns[1] as number) - (turns[0] as number)).toBeGreaterThanOrEqual(5);
  });

  it('never gazes from beyond its range of 4 tiles', () => {
    const { state, hero, mob } = duel('monster.unraveller', 7);
    let mp = mob.actor?.mp as number;
    let casts = 0;
    for (let i = 0; i < 40; i++) {
      const before = Math.max(Math.abs(mob.pos.x - hero.pos.x), Math.abs(mob.pos.y - hero.pos.y));
      step(state, []);
      const now = mob.actor?.mp as number;
      if (now < mp) {
        casts++;
        expect(before, `turn ${state.turn}`).toBeLessThanOrEqual(4);
      }
      mp = now;
    }
    expect(casts).toBeGreaterThanOrEqual(1);
  });
});

describe('the Cinder-gnats', () => {
  it('set the hero burning with a bite, with no spell involved', () => {
    const { state, hero, mob } = duel('monster.cinder_gnats', 1);
    expect(mob.actor?.mp ?? 0).toBe(0);
    for (let i = 0; i < 40 && !statusesOf(hero).includes('status.burning'); i++) step(state, []);
    expect(statusesOf(hero)).toContain('status.burning');
  });

  it('refresh the burn on a second bite instead of stacking it', () => {
    const { state, hero } = duel('monster.cinder_gnats', 1);
    if (hero.stats !== undefined && hero.actor !== undefined) { hero.stats.base.hp = 200; hero.actor.hp = 200; }
    let refreshes = 0;
    let last = 0;
    for (let i = 0; i < 60; i++) {
      step(state, []);
      const burns = (hero.stats?.statuses ?? []).filter((x) => x.status === 'status.burning');
      expect(burns.length).toBeLessThanOrEqual(1);
      const left = burns[0]?.remaining ?? 0;
      if (left > last) refreshes++;
      last = left;
    }
    // Bitten more than once in 60 turns, yet only ever one burn entry, at most its own 3 turns long.
    expect(refreshes).toBeGreaterThanOrEqual(2);
  });
});

describe('the brutes', () => {
  it('the Plinth-colossus hits for about its damage', () => {
    const { state, hero } = duel('monster.plinth_colossus', 1);
    const start = hero.actor?.hp as number;
    let drop = 0;
    for (let i = 0; i < 80 && drop === 0; i++) {
      step(state, []);
      drop = start - (hero.actor?.hp as number);
    }
    expect(drop).toBeGreaterThanOrEqual(8);
  });
});

describe('generated Underfold floors', () => {
  const underfold = (seed: number): RunState => createRun({ party: [HERO], dungeonId: 'dungeon.underfold' }, seed);
  const span = (state: RunState, id: string): { from: number; to: number } => state.dungeon.strata.find((s) => s.stratum === id) as { from: number; to: number };

  it('draw the Deepkin in strata 6 and 7 and the Grove, and never in the other four strata', () => {
    const seen = new Map<string, Set<string>>();
    for (let seed = 1; seed <= 6; seed++) {
      const state = underfold(seed);
      for (const s of state.dungeon.strata) {
        for (let depth = s.from; depth <= s.to; depth++) {
          const floor = ensureFloor(state, `d${depth}`);
          const defs = Object.values(state.entities).filter((e) => e.floor === floor.id && e.monster !== undefined).map((e) => e.def as string);
          const bucket = seen.get(s.stratum) ?? new Set<string>();
          for (const d of defs) if (DEEPKIN.includes(d)) bucket.add(d);
          seen.set(s.stratum, bucket);
        }
      }
    }
    for (const [stratum, defs] of seen) {
      if (stratum === 'stratum.black_fathoms' || stratum === 'stratum.hollow_court' || stratum === 'stratum.petrified_grove') continue;
      expect([...defs], stratum).toEqual([]);
    }
    const deep = new Set([...(seen.get('stratum.black_fathoms') ?? []), ...(seen.get('stratum.hollow_court') ?? [])]);
    expect(deep.size).toBeGreaterThanOrEqual(3);
  });

  it('read an uncapped ecology on strata 6 and 7 floors', () => {
    const state = underfold(2);
    const fathoms = span(state, 'stratum.black_fathoms');
    const court = span(state, 'stratum.hollow_court');
    expect(floorEcology(state, floorIdAt(fathoms.from))?.dangerCap).toBeUndefined();
    expect(floorEcology(state, floorIdAt(court.to))?.dangerCap).toBeUndefined();
    expect(monstersForDanger(court.to, floorEcology(state, floorIdAt(court.to))).length).toBeGreaterThanOrEqual(4);
    expect(STRATA.get('stratum.hollow_court').dangerCap).toBeUndefined();
  });
});
