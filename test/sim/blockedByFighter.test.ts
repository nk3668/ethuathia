/**
 * An adventurer stuck behind a fighting ally in a corridor (ETH-214): it never swaps places with an ally
 * who is shooting, casting or striking, it holds behind them (an action, with the fight named in the trace),
 * and holding behind a fight is not stuck. Hand-built one-tile corridor, fixed seed.
 */
import { describe, expect, it } from 'vitest';
import { chooseRule, createRun, getEntity, getFloor, getMemory, moveEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { willingToSwap } from '../../src/sim/ai/navigate';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const W = 40;
const wall = '#'.repeat(W);
// A one-tile corridor; the east end (x >= 24) is unexplored, so exploring means going east, past the fight.
const HALL = [wall, `#@${'.'.repeat(W - 3)}#`, wall];
const member = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });

function corridor(): { state: RunState; front: AiActor; back: AiActor; foe: ActorEntity } {
  const state = createRun({ party: [member('Alpha'), member('Beta')], floorText: HALL, depth: 1, monsters: false }, 1);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  for (let y = 0; y < 3; y++) for (let x = 24; x < W; x++) memory[y * W + x] = 0;
  const front = getEntity(state, state.party[0] as EntityId) as AiActor;
  const back = getEntity(state, state.party[1] as EntityId) as AiActor;
  moveEntity(state, front.id, 'd1', { x: 11, y: 1 });
  moveEntity(state, back.id, 'd1', { x: 10, y: 1 });
  // A badger that stands still and soaks blows, so the fight goes on.
  const foe = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 12, y: 1 }) as AiActor;
  foe.ai.rules = [];
  foe.actor.hp = 9999;
  return { state, front, back, foe };
}

describe('behind a fighting ally in a corridor (ETH-214)', () => {
  it('never swaps with an ally who is shooting, casting or striking, but still with one who is idle', () => {
    const { state, front, back } = corridor();
    const intent = (action: string) => ({ rule: { set: 'baseline' as const, index: 0 }, action, detail: '' });
    for (const action of ['act.attack_adjacent', 'act.shoot', 'act.cast_ability', 'act.tend_ally']) {
      front.ai.memory.intent = intent(action);
      expect(willingToSwap({ state, actor: back }, front), action).toBe(false);
    }
    front.ai.memory.intent = intent('act.wait');
    expect(willingToSwap({ state, actor: back }, front)).toBe(true);
  });

  it('holds behind the fighter, naming the fight, instead of swapping past it', () => {
    const { state, front, back } = corridor();
    step(state, []);
    expect(front.ai.memory.intent?.action).toBe('act.attack_adjacent');
    const choice = chooseRule({ state, actor: back });
    expect(choice?.request.id).toBe('wait');
    expect(choice?.detail).toMatch(/holding behind Alpha, who is fighting the pit badger/);
    expect(choice?.waitingFor).toBe(front.id);
  });

  it('holding behind a fight for a long time is not stuck, and nobody swaps places', () => {
    const { state, front, back } = corridor();
    const stuck: SimEvent[] = [];
    const swaps: SimEvent[] = [];
    for (let i = 0; i < 60; i++) {
      for (const e of step(state, [])) {
        if (e.type === 'stuck' && e.actor === back.id) stuck.push(e);
        if (e.type === 'ruleFired' && e.actor === back.id && e.detail.includes('squeezing past')) swaps.push(e);
      }
    }
    expect(front.pos.x).toBe(11);
    expect(back.pos.x).toBe(10);
    expect(swaps).toHaveLength(0);
    expect(stuck).toHaveLength(0);
  });
});
