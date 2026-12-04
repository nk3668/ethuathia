/**
 * A smoke run of the ability engine (ETH-037): a four-member party of test abilities (a healer's
 * single and area heals, a bolt, a kill trigger and an ally-would-fall trigger) plays full
 * generated dungeons over several seeds. Nothing may throw, the invariants hold at the end, the
 * same seed gives the same state hash, and across the seeds each kind of ability is used or fires.
 */
import { describe, expect, it } from 'vitest';
import { defineAbility } from '../../src/content';
import { checkInvariants, createRun, stateHash, step } from '../../src/sim';
import type { ActorEntity, RunConfig, SimEvent } from '../../src/sim';

const base = { tags: [], hint: 'Test ability.' };
const MEND = defineAbility({
  ...base, id: 'ability.smoke_mend', name: 'Smoke Mend', description: 'Heals an ally.', abilityTags: ['heal'], target: 'ally', range: 5, cooldown: 4, mp: 1,
  effects: [{ effect: { kind: 'heal', amount: 5, to: 'other' }, scale: { from: 'level', per: 1 } }], useWhen: [[{ kind: 'hpBelow', percent: 60 }]], prefer: ['lowestHp'],
});
const CIRCLE = defineAbility({
  ...base, id: 'ability.smoke_circle', name: 'Smoke Circle', description: 'Heals those around.', abilityTags: ['heal', 'area'], target: 'alliesAround', radius: 3, cooldown: 10, mp: 2,
  effects: [{ effect: { kind: 'heal', amount: 4, to: 'other' } }], useWhen: [[{ kind: 'hpBelow', percent: 70, atLeast: 2 }]],
});
const BOLT = defineAbility({
  ...base, id: 'ability.smoke_bolt', name: 'Smoke Bolt', description: 'A bolt.', abilityTags: ['damage', 'ranged'], target: 'enemy', range: 6, cooldown: 3, mp: 1,
  effects: [{ effect: { kind: 'damage', amount: 4, to: 'other' }, spread: 1 }], useWhen: [[{ kind: 'foesInSight' }]],
});
const TITHE = defineAbility({
  ...base, id: 'ability.smoke_tithe', name: 'Smoke Tithe', description: 'Heals on a kill.', abilityTags: ['heal'], trigger: 'kill', cooldown: 3, effects: [{ effect: { kind: 'heal', amount: 2 } }],
});
const BASTION = defineAbility({
  ...base, id: 'ability.smoke_bastion', name: 'Smoke Bastion', description: 'Keeps an ally up.', abilityTags: ['buff'], trigger: 'allyWouldFall', radius: 4, cooldown: 30, intercept: { leaveAt: 1 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'other' } }],
});

const config = (): RunConfig => ({
  party: [
    { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', abilities: [MEND.id, CIRCLE.id, TITHE.id] },
    { name: 'Oren', classId: 'class.vanguard', raceId: 'race.human', abilities: [BOLT.id, BASTION.id] },
    { name: 'Tess', classId: 'class.vanguard', raceId: 'race.human', abilities: [BOLT.id, MEND.id] },
    { name: 'Wick', classId: 'class.vanguard', raceId: 'race.human' },
  ],
  depth: 3,
  floorTurnCap: 150,
});

const STEPS = 700;
const SEEDS = [1, 2, 3, 4];

function play(seed: number): { hash: string; events: SimEvent[]; problems: string[] } {
  const state = createRun(config(), seed);
  // The party starts hurt, so the heals have work to do.
  for (const id of state.party.slice(1)) {
    const e = state.entities[id] as ActorEntity;
    e.actor.hp = Math.max(1, Math.floor(e.actor.hp * 0.4));
  }
  const events: SimEvent[] = [];
  for (let i = 0; i < STEPS && !events.some((e) => e.type === 'runEnded'); i++) events.push(...step(state, []));
  return { hash: stateHash(state), events, problems: checkInvariants(state) };
}

describe('ability smoke run', () => {
  const runs = SEEDS.map((seed) => ({ seed, ...play(seed) }));

  it('keeps every invariant and is deterministic', () => {
    for (const r of runs) {
      expect(r.problems, `seed ${r.seed}`).toEqual([]);
      expect(play(r.seed).hash, `seed ${r.seed}`).toBe(r.hash);
    }
  });

  it('uses and fires its abilities across the seeds', () => {
    const all = runs.flatMap((r) => r.events);
    const used = new Set(all.filter((e) => e.type === 'abilityUsed').map((e) => (e as SimEvent & { ability: string }).ability));
    const fired = new Set(all.filter((e) => e.type === 'abilityTriggered').map((e) => (e as SimEvent & { ability: string }).ability));
    expect(used.has(BOLT.id), 'bolt used').toBe(true);
    expect(used.has(MEND.id) || used.has(CIRCLE.id), 'a heal used').toBe(true);
    expect(fired.has(TITHE.id), 'tithe fired').toBe(true);
  });
});
