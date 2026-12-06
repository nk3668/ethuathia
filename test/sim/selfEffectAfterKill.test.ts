/**
 * A `to: 'self'` effect lands on the caster even when the ability's own damage killed the only foe
 * (ETH-203 review). It used to be skipped because the stand-in target was dead. Also covers an
 * `addEffects` self rider on the same ability. Test-only ability and talent.
 */
import { describe, expect, it } from 'vitest';
import { defineAbility, defineTalent, defineTalentTree } from '../../src/content';
import { checkInvariants, createRun, getEntity, getFloor, getMemory, spawnMonster } from '../../src/sim';
import type { AiActor, EntityId, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const base = { tags: [] as string[], hint: 'Test.', description: 'Test.' };
const SMITE_WARD = defineAbility({
  ...base,
  id: 'ability.t203_smite_ward',
  name: 'Smite and Ward',
  abilityTags: ['damage'],
  target: 'enemiesAround',
  radius: 2,
  cooldown: 5,
  effects: [{ effect: { kind: 'damage', amount: 500, to: 'other' } }, { effect: { kind: 'ward', amount: 6, turns: 5, to: 'self' } }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
});
const SMITE = defineAbility({
  ...base,
  id: 'ability.t203_smite_only',
  name: 'Smite',
  abilityTags: ['damage'],
  target: 'enemiesAround',
  radius: 2,
  cooldown: 5,
  effects: [{ effect: { kind: 'damage', amount: 500, to: 'other' } }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
});
const TREE = defineTalentTree({ id: 'talent_tree.t203_selfkill', name: 'Selfkill', description: 'Test.', tags: [], classId: 'class.lorekeeper', order: 0 });
const RIDER = defineTalent({
  ...base,
  id: 'talent.t203_ward_rider',
  name: 'Ward Rider',
  tree: TREE.id,
  kind: 'passive',
  row: 1,
  column: 0,
  maxRank: 1,
  grants: [{ kind: 'abilityMod', abilities: [SMITE.id], addEffects: [{ effect: { kind: 'ward', amount: 6, turns: 5, to: 'self' } }] }],
});

const W = 12;
const wall = '#'.repeat(W);
const ROWS = [wall, `#@${'.'.repeat(W - 3)}#`, wall];

function scene(talents: Record<string, number> = {}) {
  const state = createRun(
    { party: [{ name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human', abilities: [SMITE_WARD.id, SMITE.id], talents }], floorText: ROWS, depth: 1, monsters: false },
    3,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  hero.pos = { x: 1, y: 1 };
  const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }) as AiActor;
  const events: SimEvent[] = [];
  return { state, hero, rat, emit: (e: Omit<SimEvent, 'turn'>) => events.push({ ...e, turn: 0 } as SimEvent), events };
}
const warded = (e: AiActor) => e.stats?.statuses.some((s) => s.status === 'status.warded') === true;

describe('a self effect after the only foe dies', () => {
  it('still wards the caster', () => {
    const { state, hero, rat, emit } = scene();
    runCast(state, hero, SMITE_WARD, undefined, emit);
    expect(state.entities[rat.id]).toBeUndefined();
    expect(warded(hero)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('lands an addEffects self rider after a killing blow too', () => {
    const { state, hero, rat, emit } = scene({ [RIDER.id]: 1 });
    runCast(state, hero, SMITE, undefined, emit);
    expect(state.entities[rat.id]).toBeUndefined();
    expect(warded(hero)).toBe(true);
  });

  it('does not ward a caster that is itself dead', () => {
    const { state, hero, emit } = scene();
    hero.actor.hp = 0;
    runCast(state, hero, SMITE_WARD, undefined, emit);
    expect(warded(hero)).toBe(false);
  });
});
