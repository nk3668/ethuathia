/**
 * An adventurer stuck behind a fighting ally in a corridor (ETH-214): a ranged hero never swaps places with an
 * ally who is shooting, casting or striking (two slingers would trade places forever), it holds behind them
 * (an action, with the fight named in the trace), and holding behind a fight is not stuck. A melee hero still
 * comes through to the front past a shooter, who fires on from behind it. Hand-built one-tile corridor, fixed seed.
 */
import { describe, expect, it } from 'vitest';
import { chooseRule, createRun, equippedIn, getEntity, getFloor, getMemory, moveEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { willingToSwap } from '../../src/sim/ai/navigate';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const W = 40;
const wall = '#'.repeat(W);
// A one-tile corridor; the east end (x >= 24) is unexplored, so exploring means going east, past the fight.
const HALL = [wall, `#@${'.'.repeat(W - 3)}#`, wall];
const LORE = 'class.lorekeeper';
const VAN = 'class.vanguard';
// The damage role, so a Lorekeeper does not throw what it carries at the foe instead of going on its errand.
// Back line makes a Lorekeeper wield its sling.
const member = (name: string, classId: string) => ({
  name,
  classId,
  raceId: 'race.human',
  tactics: classId === LORE ? { role: 'tactic.damage', range: 'tactic.back_line' } : { role: 'tactic.damage' },
});

/** `front` stands next to a badger that soaks blows; `back` is behind it and wants to explore east. */
function corridor(frontClass: string, backClass: string): { state: RunState; front: AiActor; back: AiActor; foe: ActorEntity } {
  const state = createRun({ party: [member('Alpha', frontClass), member('Beta', backClass)], floorText: HALL, depth: 1, monsters: false }, 1);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  for (let y = 0; y < 3; y++) for (let x = 24; x < W; x++) memory[y * W + x] = 0;
  const front = getEntity(state, state.party[0] as EntityId) as AiActor;
  const back = getEntity(state, state.party[1] as EntityId) as AiActor;
  // Against the west wall, so a Back line hero has nowhere to back off to and goes on with its errand.
  moveEntity(state, front.id, 'd1', { x: 2, y: 1 });
  moveEntity(state, back.id, 'd1', { x: 1, y: 1 });
  const foe = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 3, y: 1 }) as AiActor;
  foe.ai.rules = [];
  foe.actor.hp = 9999;
  return { state, front, back, foe };
}

const intent = (action: string) => ({ rule: { set: 'baseline' as const, index: 0 }, action, detail: '' });

describe('behind a fighting ally in a corridor (ETH-214)', () => {
  it('a ranged hero never swaps with an ally who is shooting, casting or striking, but still with one who is idle', () => {
    const { state, front, back } = corridor(LORE, LORE);
    expect(equippedIn(back, 'mainHand')?.def).toBe('item.sling');
    for (const action of ['act.attack_adjacent', 'act.shoot', 'act.cast_ability', 'act.tend_ally']) {
      front.ai.memory.intent = intent(action);
      expect(willingToSwap({ state, actor: back }, front), action).toBe(false);
    }
    front.ai.memory.intent = intent('act.wait');
    expect(willingToSwap({ state, actor: back }, front)).toBe(true);
  });

  it('a melee hero may come through past a shooter or caster, but not past a melee fighter', () => {
    const { state, front, back } = corridor(LORE, VAN);
    expect(equippedIn(back, 'mainHand')?.def).not.toBe('item.sling');
    // Shooting, casting and striking stand still (idle rules), so a melee hero trades places with them; tending is busy.
    for (const action of ['act.shoot', 'act.cast_ability']) {
      front.ai.memory.intent = intent(action);
      expect(willingToSwap({ state, actor: back }, front), action).toBe(true);
    }
    front.ai.memory.intent = intent('act.tend_ally');
    expect(willingToSwap({ state, actor: back }, front)).toBe(false);
    // Two melee fighters: the one in front holds the front.
    const melee = corridor(VAN, VAN);
    melee.front.ai.memory.intent = intent('act.attack_adjacent');
    expect(willingToSwap({ state: melee.state, actor: melee.back }, melee.front)).toBe(false);

    // A melee hero may also come through past a staff-wielding (Front-line, non-ranged) caster whose intent is act.cast_ability.
    const staffCaster = corridor(LORE, VAN);
    step(staffCaster.state, [{ type: 'setTactics', actor: staffCaster.front.id, range: 'tactic.front_line' }]);
    expect(equippedIn(staffCaster.front, 'mainHand')?.def).not.toBe('item.sling');
    staffCaster.front.ai.memory.intent = intent('act.cast_ability');
    expect(willingToSwap({ state: staffCaster.state, actor: staffCaster.back }, staffCaster.front)).toBe(true);
  });

  it('holds behind a fighter it may not pass, naming the fight, instead of swapping past it', () => {
    const { state, front, back } = corridor(VAN, VAN);
    front.ai.memory.intent = { ...intent('act.attack_adjacent'), goal: { x: 3, y: 1 } };
    const choice = chooseRule({ state, actor: back });
    expect(choice?.request.id).toBe('wait');
    expect(choice?.detail).toMatch(/holding behind Alpha, who is fighting the pit badger/);
    expect(choice?.waitingFor).toBe(front.id);
  });

  it('a Vanguard behind a shooter swaps to the front', () => {
    const { state, front, back } = corridor(LORE, VAN);
    front.ai.memory.intent = { ...intent('act.shoot'), goal: { x: 3, y: 1 } };
    const choice = chooseRule({ state, actor: back });
    expect(choice?.request.id).toBe('swap');
    expect(choice?.detail).toContain('squeezing past Alpha');
  });

  it('holding behind a fight for a long time is not stuck, and nobody swaps places', () => {
    const { state, front, back } = corridor(VAN, VAN);
    const stuck: SimEvent[] = [];
    const swaps: SimEvent[] = [];
    for (let i = 0; i < 60; i++) {
      for (const e of step(state, [])) {
        if (e.type === 'stuck' && e.actor === back.id) stuck.push(e);
        if (e.type === 'ruleFired' && e.actor === back.id && e.detail.includes('squeezing past')) swaps.push(e);
      }
    }
    expect(front.pos.x).toBe(2);
    expect(back.pos.x).toBe(1);
    expect(swaps).toHaveLength(0);
    expect(stuck).toHaveLength(0);
  });
});
