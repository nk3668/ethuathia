/**
 * Smarter escape direction (ETH-154): a fleeing adventurer breaks ties between equal escapes
 * toward a living ally, then toward the stairs up; and a wounded adventurer with no healing whose
 * every way forward is near a remembered threat rests instead of walking past it.
 */
import { describe, expect, it } from 'vitest';
import { addToInventory, checkInvariants, chooseRule, createRun, FLEE_RELEASE_PERCENT, getEntity, getFloor, getMemory, isWounded, newItem, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { BOXED_STUCK_TURNS } from '../../src/sim/ai/engine';
import { RECOVERY_INTERVAL } from '../../src/sim/combat';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ALLY = { name: 'Isolde', classId: 'class.vanguard', raceId: 'race.human' };

const still = (state: RunState, def: string, x: number, y: number): ActorEntity => {
  const m = spawnMonster(state, def, 'd1', { x, y }) as AiActor;
  m.ai.rules = [];
  return m;
};

/** The party knows all the floor's terrain and features. */
function know(state: RunState): void {
  const floor = getFloor(state, 'd1');
  const memory = getMemory(state, 'd1');
  for (let i = 0; i < floor.terrain.cells.length; i++) memory.terrain.cells[i] = (floor.terrain.cells[i] as number) + 1;
  const { width } = floor.terrain;
  for (const id of floor.entities) {
    const e = getEntity(state, id);
    if (e.feature !== undefined) memory.features[e.pos.y * width + e.pos.x] = { def: e.def, feature: structuredClone(e.feature) };
  }
}

const hpTo = (a: ActorEntity, percent: number): void => {
  a.actor.hp = Math.max(1, Math.round((a.actor.hp * percent) / 100));
};

// An open room, the hero in the middle and a badger to its east: west, north-west and south-west are equal escapes.
const ROOM = [
  '#'.repeat(15),
  ...Array.from({ length: 9 }, (_, y) => (y === 4 ? `#${'.'.repeat(6)}@${'.'.repeat(6)}#` : `#${'.'.repeat(13)}#`)),
  '#'.repeat(15),
];

function room(allies: boolean): { state: RunState; hero: AiActor; ally: AiActor | null } {
  const state = createRun({ party: allies ? [HERO, ALLY] : [HERO], floorText: ROOM, depth: 1, monsters: false }, 1);
  know(state);
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  const ally = allies ? (getEntity(state, state.party[1] as EntityId) as AiActor) : null;
  still(state, 'monster.pit_badger', hero.pos.x + 3, hero.pos.y);
  hpTo(hero, 20);
  return { state, hero, ally };
}

describe('escape direction', () => {
  it('flees toward an ally when two escapes are otherwise equal', () => {
    for (const side of [-1, 1]) {
      const { state, hero, ally } = room(true);
      (ally as AiActor).pos = { x: 5, y: hero.pos.y + side * 4 };
      const choice = chooseRule({ state, actor: hero });
      expect(choice?.action).toBe('act.flee');
      expect(choice?.request).toMatchObject({ id: 'flee' });
      const dir = (choice?.request as { dir: { x: number; y: number } }).dir;
      expect(Math.sign(dir.y)).toBe(side);
      expect(choice?.detail).toContain('fleeing toward Isolde');
    }
  });

  it('flees toward the stairs up when there is no ally to go to', () => {
    for (const side of [-1, 1]) {
      const rows = [...ROOM];
      const sy = 5 + side * 3;
      rows[sy] = `${rows[sy]?.slice(0, 5)}<${rows[sy]?.slice(6)}`;
      const state = createRun({ party: [HERO], floorText: rows, depth: 1, monsters: false }, 1);
      know(state);
      const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
      still(state, 'monster.pit_badger', 10, 5);
      hpTo(hero, 20);
      const choice = chooseRule({ state, actor: hero });
      expect(choice?.action).toBe('act.flee');
      const dir = (choice?.request as { dir: { x: number; y: number } }).dir;
      expect(Math.sign(dir.y)).toBe(side);
      expect(choice?.detail).toContain('fleeing toward the stairs up');
    }
  });

  it('never gives up a clearly better escape to reach an ally', () => {
    const { state, hero, ally } = room(true);
    // The ally stands east, behind the badger: the only good way out is west.
    (ally as AiActor).pos = { x: 12, y: hero.pos.y };
    const choice = chooseRule({ state, actor: hero });
    const dir = (choice?.request as { dir: { x: number; y: number } }).dir;
    expect(dir.x).toBeLessThan(0);
    expect(choice?.detail).not.toContain('fleeing toward');
  });
});

// A hall with the hero in the middle, stairs up at the west end and an unlit shaft to the east.
const W = 40;
const wall = '#'.repeat(W);
const shaft = `${'#'.repeat(30)}.${'#'.repeat(W - 31)}`;
const HALL = [wall, `#<${'.'.repeat(8)}@${'.'.repeat(W - 12)}#`, shaft, shaft, wall];

function hall(): { state: RunState; hero: AiActor } {
  const state = createRun({ party: [HERO], floorText: HALL, depth: 1, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  know(state);
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let y = 2; y < 4; y++) memory[y * W + 30] = 0;
  return { state, hero };
}

/** The hero remembers a badger guarding the shaft, which is the only ground left to explore. */
function guardShaft(state: RunState, hero: AiActor): void {
  const badger = still(state, 'monster.pit_badger', 29, 1);
  hero.ai.memory.threats = [{ id: badger.id, name: 'the pit badger', floor: 'd1', pos: { x: 29, y: 1 }, seen: state.turn }];
}

type Stuck = Extract<SimEvent, { type: 'stuck' }>;
const stucks = (events: SimEvent[]): Stuck[] => events.filter((e): e is Stuck => e.type === 'stuck');

describe('boxed in', () => {
  it('waits strictly longer than natural recovery interval before reporting stuck', () => {
    expect(BOXED_STUCK_TURNS).toBeGreaterThan(RECOVERY_INTERVAL);
  });

  it('a wounded adventurer with no healing and a threat on every way forward rests without false stuck while recovering, and says so once if flat', () => {
    const { state, hero } = hall();
    guardShaft(state, hero);
    hpTo(hero, FLEE_RELEASE_PERCENT - 20);
    expect(isWounded(state, hero)).toBe(true);
    const lines: Stuck[] = [];
    const rules: string[] = [];
    // Starting on turn 1 (12k + 1), natural recovery hits at turns 12 and 24 — no false-positive stuck line.
    for (let i = 0; i < 30; i++) {
      const events = step(state, []);
      lines.push(...stucks(events));
      for (const e of events) if (e.type === 'ruleFired' && e.actor === hero.id) rules.push(e.action);
    }
    expect(lines).toHaveLength(0);
    // Once HP stops rising across BOXED_STUCK_TURNS, one player-facing line fires.
    const flat = hero.actor.hp;
    for (let i = 0; i < 16; i++) {
      hero.actor.hp = flat;
      lines.push(...stucks(step(state, [])));
    }
    expect(lines).toHaveLength(1);
    expect(lines[0]?.detail).toContain('Brannoc is wounded with no healing and threats on every way forward: resting');
    expect(lines[0]?.detail).toContain('Fall back stance');
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.every((a) => a === 'act.rest')).toBe(true);
    expect(hero.pos.x).toBe(10);
    expect(state.domains.run.leaving).toBeNull();
    expect(checkInvariants(state)).toEqual([]);
    // Recovered: the rest ends and the adventurer carries on.
    expect(hero.ai.memory.boxedIn).toBeDefined();
    hero.actor.hp = Math.round(hero.actor.hp * 3);
    const after: string[] = [];
    for (let i = 0; i < 3; i++) for (const e of step(state, [])) if (e.type === 'ruleFired' && e.actor === hero.id) after.push(e.action);
    expect(hero.ai.memory.boxedIn).toBeUndefined();
    expect(after).not.toContain('act.rest');
    expect(state.domains.run.leaving).toBeNull();
  });

  it('a rest that is raising HP is not stuck (ETH-214); one that is not still says so', () => {
    const { state, hero } = hall();
    guardShaft(state, hero);
    hpTo(hero, FLEE_RELEASE_PERCENT - 20);
    const lines: Stuck[] = [];
    // Real natural recovery every RECOVERY_INTERVAL (12) turns for two full windows: no stuck line.
    for (let i = 0; i < 28; i++) {
      lines.push(...stucks(step(state, [])));
    }
    expect(hero.ai.memory.boxedIn).toBeDefined();
    expect(lines).toHaveLength(0);
    // Then HP stops rising: one line, within BOXED_STUCK_TURNS.
    const flat = hero.actor.hp;
    for (let i = 0; i < 20; i++) {
      hero.actor.hp = flat;
      lines.push(...stucks(step(state, [])));
    }
    expect(lines).toHaveLength(1);
    expect(lines[0]?.detail).toContain('HP has not risen');
  });

  it('clears boxedIn and boxedCheck when the adventurer is no longer boxed in, even while still wounded', () => {
    const { state, hero } = hall();
    guardShaft(state, hero);
    hpTo(hero, FLEE_RELEASE_PERCENT - 20);
    step(state, []);
    expect(hero.ai.memory.boxedIn).toBeDefined();
    expect(hero.ai.memory.boxedCheck).toBeDefined();
    // Open safe unexplored ground far west of the threat.
    const memory = getMemory(state, 'd1').terrain.cells;
    memory[1 * W + 1] = 0;
    memory[1 * W + 2] = 0;
    step(state, []);
    expect(hero.ai.memory.boxedIn).toBeUndefined();
    expect(hero.ai.memory.boxedCheck).toBeUndefined();
  });

  it('a healthy adventurer in the same spot goes on exploring', () => {
    const { state, hero } = hall();
    guardShaft(state, hero);
    const lines: Stuck[] = [];
    for (let i = 0; i < 5; i++) lines.push(...stucks(step(state, [])));
    expect(lines).toHaveLength(0);
    expect(hero.ai.memory.boxedIn).toBeUndefined();
  });

  it('a wounded adventurer with a safe way forward does not rest for it', () => {
    const { state, hero } = hall();
    guardShaft(state, hero);
    // Unexplored ground in the far west too, well away from the badger.
    const memory = getMemory(state, 'd1').terrain.cells;
    memory[1 * W + 1] = 0;
    memory[1 * W + 2] = 0;
    hpTo(hero, FLEE_RELEASE_PERCENT - 20);
    for (let i = 0; i < 1; i++) step(state, []);
    expect(hero.ai.memory.boxedIn).toBeUndefined();
  });
});

const flee = (choice: ReturnType<typeof chooseRule>): { x: number; y: number } => (choice?.request as { dir: { x: number; y: number } }).dir;

describe('escape direction, edge cases', () => {
  it('ignores an ally on another floor', () => {
    const state = createRun({ party: [HERO, ALLY], floorTexts: [ROOM, ROOM], depth: 2, monsters: false }, 1);
    know(state);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    const ally = getEntity(state, state.party[1] as EntityId) as AiActor;
    ally.floor = 'd2';
    still(state, 'monster.pit_badger', 10, 5);
    hpTo(hero, 20);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.detail).not.toContain('fleeing toward');
  });

  it("ignores a dead ally, and with no ally or stairs just takes the flee map's step", () => {
    const { state, hero, ally } = room(true);
    (ally as AiActor).actor.hp = 0;
    (ally as AiActor).pos = { x: 5, y: hero.pos.y + 4 };
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.detail).not.toContain('fleeing toward');
  });

  it('prefers an ally over the stairs up when both are on offer', () => {
    const rows = [...ROOM];
    rows[2] = `${rows[2]?.slice(0, 5)}<${rows[2]?.slice(6)}`;
    const state = createRun({ party: [HERO, ALLY], floorText: rows, depth: 1, monsters: false }, 1);
    know(state);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    const ally = getEntity(state, state.party[1] as EntityId) as AiActor;
    ally.pos = { x: 5, y: 9 };
    still(state, 'monster.pit_badger', 10, 5);
    hpTo(hero, 20);
    const choice = chooseRule({ state, actor: hero });
    expect(Math.sign(flee(choice).y)).toBe(1);
    expect(choice?.detail).toContain('fleeing toward Isolde');
  });

  it("does not claim a preference when the flee map's own step was taken", () => {
    const { state, hero, ally } = room(true);
    // The ally is straight west: the best step already heads there.
    (ally as AiActor).pos = { x: 2, y: hero.pos.y };
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.detail).not.toContain('fleeing toward');
  });

  it('falls back to a free step when the best one is occupied', () => {
    const { state, hero } = room(false);
    still(state, 'monster.moss_tender', hero.pos.x - 1, hero.pos.y);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.flee');
    const dir = flee(choice);
    expect(dir.x).toBeLessThan(0);
    expect(dir.y).not.toBe(0);
  });
});

describe('boxed in, edge cases', () => {
  it('a member carrying a field ration is not wounded, so it never latches boxed in', () => {
    const { state, hero } = hall();
    guardShaft(state, hero);
    hpTo(hero, FLEE_RELEASE_PERCENT - 20);
    expect(isWounded(state, hero)).toBe(true);
    addToInventory(hero, newItem('item.field_ration', 2));
    expect(isWounded(state, hero)).toBe(false);
    for (let i = 0; i < 3; i++) step(state, []);
    expect(hero.ai.memory.boxedIn).toBeUndefined();
  });

  it('is boxed in when the only way forward is the stairs down, and it is guarded', () => {
    // A closed hall: no unexplored ground, stairs down at the east end with a badger beside them.
    const rows = [wall, `#<${'.'.repeat(8)}@${'.'.repeat(W - 13)}>#`, wall];
    const below = [wall, `#<${'.'.repeat(W - 5)}>#`, wall];
    const state = createRun({ party: [HERO], floorTexts: [rows, below], depth: 2, monsters: false }, 1);
    know(state);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    const badger = still(state, 'monster.pit_badger', W - 4, 1);
    hero.ai.memory.threats = [{ id: badger.id, name: 'the pit badger', floor: 'd1', pos: { x: W - 4, y: 1 }, seen: state.turn }];
    hpTo(hero, FLEE_RELEASE_PERCENT - 20);
    const lines: Stuck[] = [];
    const flat = hero.actor.hp;
    for (let i = 0; i < 16; i++) {
      hero.actor.hp = flat;
      lines.push(...stucks(step(state, [])));
    }
    expect(lines).toHaveLength(1);
    expect(hero.ai.memory.boxedIn).toBeDefined();
    expect(state.domains.run.leaving).toBeNull();
  });
});

