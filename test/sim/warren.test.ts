/**
 * The Mycelial Warren (ETH-138): the Mulch-wallow, the Threadlurker with its Binding thread, the Elder Brightcap and its
 * spore cloud, the stratum's pool and guard, and the Old Delve staying clear of the new Fungi.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, MONSTERS, STRATA } from '../../src/content';
import {
  floorIdAt,
  checkInvariants,
  createRun,
  ensureFloor,
  fireTrigger,
  floorEcology,
  getEntity,
  getFloor,
  monstersForDanger,
  spawnMonster,
  step,
  Terrain,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { planFloor } from '../../src/sim/floors/dungeon';
import { GREEK_PROBE } from '../../src/ui/map/theme';
import { coveredCodePoints } from '../ui/fontCmap';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const FONT_FILES = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const UNDERFOLD = 'dungeon.underfold';
const THREAD = 'ability.m_binding_thread';
const WARREN = STRATA.get('stratum.mycelial_warren');

describe('the new defs', () => {
  it('make the Mulch-wallow a slow armored heap and the Threadlurker a skirmisher with one ability', () => {
    const wallow = MONSTERS.get('monster.mulch_wallow');
    expect(wallow.family).toBe('family.fungi');
    expect(wallow.role).toBe('brute');
    expect(wallow.stats).toMatchObject({ hp: 14, damage: 2, armor: 2, speed: 80 });
    expect(wallow.abilities ?? []).toEqual([]);
    expect(wallow.bundle).toBeUndefined();
    expect(wallow.danger).toEqual({ min: 2, peak: 4, max: 7 });
    expect(wallow.glyph.ch).toBe('o');

    const lurker = MONSTERS.get('monster.threadlurker');
    expect(lurker.family).toBe('family.fungi');
    expect(lurker.role).toBe('skirmisher');
    expect(lurker.rules?.some((r) => r.action.id === 'act.hex_foe')).toBe(true);
    expect(lurker.abilities).toEqual([THREAD]);
    expect(lurker.stats.mp).toBe(4);
    expect(lurker.danger).toEqual({ min: 2, peak: 4, max: 8 });
    expect(lurker.glyph.ch).toBe('y');
  });

  it('make the Elder Brightcap a hand-placed boss with no spell and a cloud that drowses its attackers', () => {
    const boss = MONSTERS.get('monster.elder_brightcap');
    expect(boss.unique && boss.handPlaced && boss.boss).toBe(true);
    expect(boss.abilities ?? []).toEqual([]);
    expect(boss.stats).toMatchObject({ hp: 48, damage: 5, armor: 3, speed: 70 });
    expect(boss.bundle?.triggers?.[0]).toMatchObject({ on: 'trigger.struck', adjacentOnly: true });
    expect(MONSTERS.get('monster.elder_brightcap').codexTiers).toBeDefined();
  });

  it('give the boss a glyph of its own, in both bundled Greek weights and in the probe', () => {
    const letters = MONSTERS.all().filter((m) => m.glyph.ch === 'Ω').map((m) => m.id);
    expect(letters).toEqual(['monster.elder_brightcap']);
    expect(MONSTERS.get('monster.lantern_cap').glyph.ch).toBe('F');
    expect(GREEK_PROBE).toContain('Ω');
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(FONT_FILES, `jetbrains-mono-greek-${weight}-normal.woff2`));
      expect(covered.has('Ω'.codePointAt(0) as number), `Ω at ${weight}`).toBe(true);
    }
  });
});

describe('the stratum and the Old Delve', () => {
  it('uses caves, the Cisterns foreshadow at 0.3 and the page guard', () => {
    expect(WARREN.floorType).toBe('floor.caves');
    expect(WARREN.ecology?.allowTags).toEqual(['fungi', 'mossfolk', 'vermin', 'mire_toad']);
    expect(WARREN.ecology?.tagWeights?.mire_toad).toBe(0.3);
    expect(WARREN.miniBoss?.monster).toBe('monster.elder_brightcap');
    expect(WARREN.miniBoss?.guards).toEqual([
      { monster: 'monster.spore_puff', count: { min: 4, max: 6 } },
      { monster: 'monster.dustcap', count: { min: 1, max: 2 } },
    ]);
  });

  it('draws the new Fungi on the Warren floors from their Danger, and keeps other Bogkin out', () => {
    const at = (d: number) => monstersForDanger(d, WARREN.ecology).map((m) => m.id);
    expect(at(1)).not.toContain('monster.mulch_wallow');
    expect(at(2)).toContain('monster.mulch_wallow');
    expect(at(1)).not.toContain('monster.threadlurker');
    expect(at(2)).toContain('monster.threadlurker');
    for (const d of [1, 2, 3]) {
      expect(at(d)).toContain('monster.mire_toad');
      for (const m of monstersForDanger(d, WARREN.ecology)) {
        expect(['family.fungi', 'family.mossfolk', 'family.vermin', 'family.bogkin'], m.id).toContain(m.family);
        if (m.family === 'family.bogkin') expect(m.id).toBe('monster.mire_toad');
      }
    }
  });

  it('keeps the new Fungi out of every Old Delve floor', () => {
    const delve = createRun({ party: [HERO], dungeonId: DUNGEON_OLD_DELVE.id, monsters: false }, 3);
    for (let d = 1; d <= Object.keys(delve.dungeon.nodes).length; d++) {
      const pool = monstersForDanger(Math.min(d, 12), floorEcology(delve, floorIdAt(d))).map((m) => m.id);
      expect(pool, `floor ${d}`).not.toContain('monster.mulch_wallow');
      expect(pool, `floor ${d}`).not.toContain('monster.threadlurker');
    }
  });
});

describe('Binding thread', () => {
  const ROOM = ['##############', '#@...........#', '##############'];

  function setup(): { state: RunState; hero: ActorEntity } {
    const state = createRun({ party: [HERO], floorText: ROOM, monsters: false }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    delete (hero as { ai?: unknown }).ai;
    return { state, hero };
  }
  const threads = (events: SimEvent[], who: ActorEntity) => events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === THREAD);

  it('hobbles the hero in range, pays 2 MP and waits out its cooldown', () => {
    const { state, hero } = setup();
    const lurker = spawnMonster(state, 'monster.threadlurker', 'd1', { x: 5, y: 1 }) as ActorEntity;
    expect(lurker.actor.mp).toBe(4);
    const turns: number[] = [];
    let hobbled = false;
    for (let i = 0; i < 14; i++) {
      if (threads(step(state, []), lurker).length > 0) turns.push(state.turn);
      hobbled ||= hero.stats?.statuses.some((s) => s.status === 'status.hobbled') === true;
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(turns.length).toBeGreaterThanOrEqual(1);
    expect(turns.length).toBeLessThanOrEqual(2);
    expect(hobbled).toBe(true);
    expect(lurker.actor.mp).toBe(4 - 2 * turns.length);
    if (turns.length === 2) expect((turns[1] as number) - (turns[0] as number)).toBeGreaterThanOrEqual(5);
  });

  it('fights with its own blows when the thread is spent, and does not cast', () => {
    const { state, hero } = setup();
    const lurker = spawnMonster(state, 'monster.threadlurker', 'd1', { x: 2, y: 1 }) as ActorEntity;
    lurker.actor.mp = 0;
    const start = hero.actor.hp;
    let casts = 0;
    for (let i = 0; i < 12; i++) casts += threads(step(state, []), lurker).length;
    expect(casts).toBe(0);
    expect(hero.actor.hp).toBeLessThan(start);
  });

  it('is never cast with the pool empty', () => {
    const { state } = setup();
    const lurker = spawnMonster(state, 'monster.threadlurker', 'd1', { x: 5, y: 1 }) as ActorEntity;
    lurker.actor.mp = 1;
    let casts = 0;
    for (let i = 0; i < 20; i++) casts += threads(step(state, []), lurker).length;
    expect(casts).toBe(0);
  });
});

describe('the Elder Brightcap cloud', () => {
  const ROOM = ['############', '#@.......@.#', '############'];

  function setup(): { state: RunState; boss: ActorEntity; near: ActorEntity; far: ActorEntity } {
    const state = createRun({ party: [HERO, { ...HERO, name: 'Oren' }], floorText: ROOM, monsters: false }, 1);
    const [a, b] = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity);
    const boss = spawnMonster(state, 'monster.elder_brightcap', 'd1', { x: 5, y: 1 }) as ActorEntity;
    const near = a as ActorEntity;
    const far = b as ActorEntity;
    near.pos = { x: 4, y: 1 };
    far.pos = { x: 1, y: 1 };
    return { state, boss, near, far };
  }
  const drowsy = (e: ActorEntity) => e.stats?.statuses.some((s) => s.status === 'status.drowsy') === true;
  const strike = (state: RunState, boss: ActorEntity, by: ActorEntity) => fireTrigger(state, boss, 'trigger.struck', () => undefined, by.id);

  it('drowses a hero who strikes it from an adjacent tile, and not one farther away', () => {
    const { state, boss, near, far } = setup();
    // The far case pins the `adjacentOnly` gate (distance from the boss), not a real ranged attack.
    expect(strike(state, boss, far)).toBe(0);
    expect(drowsy(far)).toBe(false);
    expect(strike(state, boss, near)).toBe(1);
    expect(drowsy(near)).toBe(true);
  });

  it('drowses a point-blank shooter too: the gate is adjacency, not the weapon (the text says "from an adjacent tile")', () => {
    const { state, boss, near } = setup();
    expect(strike(state, boss, near)).toBe(1);
    expect(drowsy(near)).toBe(true);
  });

  it('refreshes on a second strike instead of stacking: at most 3 turns left', () => {
    const { state, boss, near } = setup();
    strike(state, boss, near);
    strike(state, boss, near);
    const held = (near.stats?.statuses ?? []).filter((s) => s.status === 'status.drowsy');
    expect(held).toHaveLength(1);
    expect(held[0]?.remaining).toBeLessThanOrEqual(3);
  });

  it('does not drowse a hero it merely hits', () => {
    const { state, boss, near } = setup();
    fireTrigger(state, boss, 'trigger.hit', () => undefined, near.id);
    expect(drowsy(near)).toBe(false);
  });
});

describe('generated Warren floors', () => {
  it('hold the Brightcap and a complete guard on floor 3, on floor tiles, in one group, with no shortfall', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const state = createRun({ party: [HERO], dungeonId: UNDERFOLD }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === 'stratum.mycelial_warren') as { from: number; to: number };
      expect(span.to, `seed ${seed}`).toBe(3);
      const floorId = `d${span.to}`;
      const floor = ensureFloor(state, floorId);
      const all = getFloor(state, floorId).entities.map((id) => getEntity(state, id));
      const boss = all.filter((e) => e.def === 'monster.elder_brightcap');
      expect(boss, `seed ${seed}`).toHaveLength(1);
      expect(boss[0]?.monster?.overlay?.lootTier, `seed ${seed}`).toBe(3);
      const group = all.filter((e) => e.monster?.groupId === boss[0]?.monster?.groupId);
      const count = (def: string): number => group.filter((e) => e.def === def).length;
      expect(count('monster.spore_puff'), `seed ${seed} puffs`).toBeGreaterThanOrEqual(4);
      expect(count('monster.spore_puff'), `seed ${seed} puffs`).toBeLessThanOrEqual(6);
      expect(count('monster.dustcap'), `seed ${seed} dustcaps`).toBeGreaterThanOrEqual(1);
      expect(count('monster.dustcap'), `seed ${seed} dustcaps`).toBeLessThanOrEqual(2);
      for (const e of group) {
        expect(floor.terrain.cells[e.pos.y * floor.terrain.width + e.pos.x], `seed ${seed} ${e.def}`).toBe(Terrain.Floor);
      }
      expect(planFloor(state, floorId).notes ?? [], `seed ${seed}`).toEqual([]);
    }
  });

  it('can draw the new Fungi on floor 1 once the Underfold opens at Danger 4 (ETH-166)', () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4]) {
      const state = createRun({ party: [HERO], dungeonId: UNDERFOLD }, seed);
      ensureFloor(state, 'd1');
      for (const id of getFloor(state, 'd1').entities) seen.add(getEntity(state, id).def);
    }
    expect(seen.has('monster.mulch_wallow') || seen.has('monster.threadlurker')).toBe(true);
  });
});
