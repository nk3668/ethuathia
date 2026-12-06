/**
 * Idle tactic rules yield to a castable ability (ETH-213): a Back line / Keep away caster holding
 * range, a Healer hanging back, a Scout backing away or ranging ahead, a Tank stepping up. Hand-built
 * hall, fixed seed.
 */
import { describe, expect, it } from 'vitest';
import { chooseRule, createRun, getEntity, getFloor, getMemory, moveEntity, spawnMonster } from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { RULE_ACTIONS } from '../../src/sim/registries';
import { statValue } from '../../src/sim/stats/getStat';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat';

const member = (name: string, classId: string, tactics: AdventurerConfig['tactics'] = {}): AdventurerConfig => ({ name, classId, raceId: 'race.human', tactics });

function party(seed: number, ...members: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party: members, floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    h.pos = { x: 1 + i, y: 1 };
    return h;
  });
  return { state, heroes };
}
const foe = (state: RunState, x: number, y = 1): AiActor => spawnMonster(state, RAT, 'd1', { x, y }) as AiActor;
const hurt = (state: RunState, e: ActorEntity, percent: number) => {
  e.actor.hp = Math.floor((statValue(state, e, 'hp') * percent) / 100);
};

/** Lorekeeper behind a Vanguard who holds a rat, with the Vanguard hurt enough for a Mend. */
function mendScene(tactics: AdventurerConfig['tactics'], loreX: number) {
  const { state, heroes } = party(1, member('Lore', 'class.lorekeeper', tactics), member('Van', 'class.vanguard'));
  const [lore, van] = heroes as [AiActor, AiActor];
  lore.actor.mp = 10;
  moveEntity(state, van.id, 'd1', { x: 5, y: 1 });
  moveEntity(state, lore.id, 'd1', { x: loreX, y: 1 });
  foe(state, 6, 1);
  hurt(state, van, 40);
  return { state, lore };
}

const holdRange = (state: RunState, actor: AiActor) => RULE_ACTIONS.get('act.hold_range').resolve({ state, actor }, undefined);

describe('a Back line / Keep away caster holding range still casts (ETH-213)', () => {
  it.each([
    ['Back line', { role: 'tactic.damage', range: 'tactic.back_line' }],
    ['Keep away', { role: 'tactic.damage', range: 'tactic.keep_away' }],
  ])('%s: Mend on the hurt front-liner, not a step back or a wait', (_name, tactics) => {
    // Too close to the rat (steps back otherwise) and far enough to hold (waits otherwise).
    for (const loreX of [3, 2, 1]) {
      const { state, lore } = mendScene(tactics, loreX);
      const choice = chooseRule({ state, actor: lore });
      expect(choice?.request.id, `at x=${loreX}`).toBe('cast');
      expect(choice?.action).toBe('act.cast_ability');
      // The rule alone, as when it runs ahead of the baseline's casting: it yields.
      expect(holdRange(state, lore), `hold_range at x=${loreX}`).toBeNull();
    }
  });

  it('holds range again once the ability is on cooldown (cast it, then it steps back or waits)', () => {
    const { state, lore } = mendScene({ role: 'tactic.damage', range: 'tactic.keep_away' }, 3);
    lore.actor.cooldowns = { 'ability.mend': 5, 'ability.mending_circle': 5 };
    expect(holdRange(state, lore)).not.toBeNull();
  });

  it('a Scout with a Mend ready casts it rather than backing away from the rat', () => {
    const { state, lore } = mendScene({ role: 'tactic.scout', range: 'tactic.front_line' }, 3);
    expect(chooseRule({ state, actor: lore })?.action).toBe('act.cast_ability');
    lore.actor.cooldowns = { 'ability.mend': 5, 'ability.mending_circle': 5 };
    expect(chooseRule({ state, actor: lore })?.action).toBe('act.avoid_fight');
  });

  it('still steps back or holds when there is nothing to cast', () => {
    const { state, heroes } = party(1, member('Lore', 'class.lorekeeper', { role: 'tactic.damage', range: 'tactic.keep_away' }), member('Van', 'class.vanguard'));
    const [lore, van] = heroes as [AiActor, AiActor];
    moveEntity(state, van.id, 'd1', { x: 5, y: 1 });
    moveEntity(state, lore.id, 'd1', { x: 3, y: 1 });
    foe(state, 6, 1);
    expect(chooseRule({ state, actor: lore })?.action).toBe('act.hold_range');
  });
});
