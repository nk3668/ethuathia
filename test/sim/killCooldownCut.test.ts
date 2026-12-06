/**
 * ETH-218: the kill hook that cuts cooldowns. A talent's `abilityMod` grant with `cutOnKill` takes
 * that many turns per rank off the named abilities' running cooldowns whenever the holder kills,
 * never below 0, read through the one ability resolver. Test-only talent and abilities.
 */
import { describe, expect, it } from 'vitest';
import { abilityProblems, checkTalentNodes, defineAbility, defineTalent, defineTalentTree, talentSchema } from '../../src/content';
import { checkInvariants, createRun, getEntity, getFloor, getMemory, spawnMonster } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { killActor } from '../../src/sim/combat/death';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const base = { tags: [] as string[], hint: 'Test.', description: 'Test.' };
const mk = (id: string, cooldown: number) =>
  defineAbility({
    ...base,
    id: `ability.t218_cut_${id}`,
    name: `Cut ${id}`,
    abilityTags: ['damage'],
    target: 'enemy',
    range: 5,
    cooldown,
    effects: [{ effect: { kind: 'damage', amount: 50, to: 'other' } }],
    useWhen: [[{ kind: 'foesInSight' }]],
  });
const A = mk('a', 10);
const B = mk('b', 4);
const C = mk('c', 7);

const TREE = defineTalentTree({ id: 'talent_tree.t218_cut', name: 'Cut Test', description: 'Test.', tags: [], classId: 'class.outrider', order: 0 });
const RHYTHM = defineTalent({
  id: 'talent.t218_rhythm',
  name: 'T218 Rhythm',
  description: 'Each kill cuts A and B.',
  hint: 'Test.',
  tags: [],
  tree: TREE.id,
  kind: 'passive',
  row: 1,
  column: 0,
  maxRank: 2,
  grants: [{ kind: 'abilityMod', abilities: [A.id, B.id], cutOnKill: 3 }],
});

const W = 20;
const wall = '#'.repeat(W);
const ROWS = [wall, `#@${'.'.repeat(W - 3)}#`, `#${'.'.repeat(W - 2)}#`, wall];

function build(rank = 2): { state: RunState; hero: AiActor; foe: AiActor; out: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const state = createRun(
    {
      party: [{ name: 'Bram', classId: 'class.outrider', raceId: 'race.human', abilities: [A.id, B.id, C.id], talents: rank === 0 ? {} : { [RHYTHM.id]: rank } }],
      floorText: ROWS,
      depth: 1,
      monsters: false,
    },
    2,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  hero.pos = { x: 1, y: 1 };
  const foe = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }) as AiActor;
  const out: SimEvent[] = [];
  return { state, hero, foe, out, emit: (e) => out.push({ ...e, turn: 0 } as SimEvent) };
}

const cuts = (out: SimEvent[]) => out.filter((e) => e.type === 'cooldownCut');

describe('kill hook that cuts cooldowns', () => {
  it('the resolver sums cutOnKill per rank, and only for the named abilities', () => {
    const { state, hero } = build(2);
    expect(resolveAbility(state, hero, A).cutOnKill).toBe(6);
    expect(resolveAbility(state, hero, B).cutOnKill).toBe(6);
    expect(resolveAbility(state, hero, C).cutOnKill).toBe(0);
    expect(resolveAbility(build(0).state, build(0).hero, A).cutOnKill).toBe(0);
  });

  it('a kill cuts the named running cooldowns by the ranked amount, and deletes one that reaches 0', () => {
    const { state, hero, foe, out, emit } = build(2);
    hero.actor.cooldowns = { [A.id]: 10, [B.id]: 4, [C.id]: 7 };
    killActor(state, foe, emit, { cause: hero.def, killer: hero });
    expect(hero.actor.cooldowns).toEqual({ [A.id]: 4, [C.id]: 7 });
    expect(cuts(out)).toMatchObject([
      { ability: A.id, turns: 6, left: 4 },
      { ability: B.id, turns: 4, left: 0 },
    ]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('deletes actor.cooldowns when the last cooldown is cut to 0 so state hashes match expired cooldowns', () => {
    const { state, hero, foe, emit } = build(2);
    hero.actor.cooldowns = { [B.id]: 4 };
    killActor(state, foe, emit, { cause: hero.def, killer: hero });
    expect(hero.actor.cooldowns).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('one rank cuts 3', () => {
    const { state, hero, foe, emit } = build(1);
    hero.actor.cooldowns = { [A.id]: 10 };
    killActor(state, foe, emit, { cause: hero.def, killer: hero });
    expect(hero.actor.cooldowns).toEqual({ [A.id]: 7 });
  });

  it('cuts the killing ability’s own fresh cooldown', () => {
    const { state, hero, foe, emit } = build(2);
    runCast(state, hero, A, foe, emit);
    expect(foe.actor.hp).toBeLessThanOrEqual(0);
    expect(hero.actor.cooldowns?.[A.id]).toBe(10 - 6);
  });

  it('does nothing without a killer (a burning death) or without the talent', () => {
    const none = build(2);
    none.hero.actor.cooldowns = { [A.id]: 10 };
    killActor(none.state, none.foe, none.emit, { cause: 'status.burning', killer: null });
    expect(none.hero.actor.cooldowns).toEqual({ [A.id]: 10 });
    expect(cuts(none.out)).toEqual([]);

    const plain = build(0);
    plain.hero.actor.cooldowns = { [A.id]: 10 };
    killActor(plain.state, plain.foe, plain.emit, { cause: plain.hero.def, killer: plain.hero });
    expect(plain.hero.actor.cooldowns).toEqual({ [A.id]: 10 });
    expect(cuts(plain.out)).toEqual([]);
  });

  it('a cooldown that is not running is left alone and logs nothing', () => {
    const { state, hero, foe, out, emit } = build(2);
    killActor(state, foe, emit, { cause: hero.def, killer: hero });
    expect(hero.actor.cooldowns).toBeUndefined();
    expect(cuts(out)).toEqual([]);
  });
});

describe('cutOnKill content', () => {
  it('passes the talent schema and the tree checks, and must be a whole positive number', () => {
    expect(talentSchema.safeParse(RHYTHM).success).toBe(true);
    expect(talentSchema.safeParse({ ...RHYTHM, grants: [{ kind: 'abilityMod', abilities: [A.id], cutOnKill: 0 }] }).success).toBe(false);
    expect(talentSchema.safeParse({ ...RHYTHM, grants: [{ kind: 'abilityMod', abilities: [A.id], cutOnKill: 1.5 }] }).success).toBe(false);
    expect(checkTalentNodes([RHYTHM]).filter((p) => p.includes('cutOnKill'))).toEqual([]);
    for (const def of [A, B, C]) expect(abilityProblems(def)).toEqual([]);
  });
});
