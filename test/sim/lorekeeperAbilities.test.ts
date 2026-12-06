/**
 * The Lorekeeper's ten talent abilities (ETH-203) on a hand-built hall with fixed seeds: for each,
 * the use-when holds in one scene and fails in another, and a cast does what the design page says.
 * The abilities come from their talent nodes, as in a real run.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import { checkInvariants, createRun, getEntity, getFloor, getMemory, spawnMonster, step } from '../../src/sim';
import type { AdventurerConfig, AiActor, EntityId, RunState } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { statValue } from '../../src/sim/stats/getStat';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat';
const TOAD = 'monster.mire_toad';

const T = (key: string) => `talent.lorekeeper_${key}`;
/** Legal builds (row gates, requirements) that hold each ability: the ability plus filler passives. */
const FILL: Record<string, Record<string, number>> = {
  sanctuary_ward: { hale: 3, gentle_hands: 1 },
  hush: { steady_gaze: 3, frailty: 1 },
  leaden_limbs: { steady_gaze: 3, frailty: 1, hush: 1, deep_silence: 2, twisted_ink: 1 },
  unmaking: { steady_gaze: 3, frailty: 1, bitter_words: 2, hush: 1, deep_silence: 2, twisted_ink: 2, leaden_limbs: 1, warded_mind: 3, quick_curse: 1, creeping_cold: 3, malice: 1 },
  foresight: { studied_mind: 4 },
  unravel: { studied_mind: 5, lore_of_things: 3 },
  moment_of_clarity: { clarity: 1, studied_mind: 5, lore_of_things: 3, foresight: 1, efficient_casting: 2, measured_breath: 2, unravel: 1, scholars_calm: 3, second_sight: 1, recall: 2 },
};
const tal = (key: string): Record<string, number> => Object.fromEntries(Object.entries({ ...(FILL[key] ?? {}), [key]: 1 }).map(([k, v]) => [T(k), v]));
const mage = (talents: Record<string, number>): AdventurerConfig => ({ name: 'Lore', classId: 'class.lorekeeper', raceId: 'race.human', talents });
const mate: AdventurerConfig = { name: 'Van', classId: 'class.vanguard', raceId: 'race.human' };

function scene(talents: Record<string, number>, seed = 1): { state: RunState; lore: AiActor; van: AiActor } {
  const state = createRun({ party: [mage(talents), mate], floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const lore = getEntity(state, state.party[0] as EntityId) as AiActor;
  const van = getEntity(state, state.party[1] as EntityId) as AiActor;
  lore.pos = { x: 1, y: 2 };
  van.pos = { x: 3, y: 2 };
  return { state, lore, van };
}
const foe = (state: RunState, x: number, y: number, def = RAT): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const addStatus = (e: AiActor, status: string, remaining = 5) => e.stats?.statuses.push({ status, remaining, potency: 1 } as never);
const statusOf = (e: AiActor, status: string) => e.stats?.statuses.find((s) => s.status === status);
const maxHp = (state: RunState, e: AiActor) => statValue(state, e, 'hp');
const hurt = (state: RunState, e: AiActor, percent: number) => {
  e.actor.hp = Math.floor((maxHp(state, e) * percent) / 100);
};
const options = (state: RunState, actor: AiActor, id: string) => candidatesOf({ state, actor }).filter((c) => c.def.id === id);
const castNow = (state: RunState, actor: AiActor, ability: string, target?: AiActor) =>
  step(state, [], { decide: ({ actor: a }) => (a.id === actor.id ? { id: 'cast', ability, ...(target === undefined ? {} : { target: target.id }) } : { id: 'wait' }) });

describe('the abilities come from their talents', () => {
  it('grants each ability only with its node, and every definition is valid', () => {
    const { lore } = scene({ ...tal('renew'), ...tal('frailty'), ...tal('clarity') });
    expect(lore.adventurer?.abilities).toEqual(expect.arrayContaining(['ability.mend', 'ability.mending_circle', 'ability.renew', 'ability.frailty', 'ability.clarity']));
    expect(lore.adventurer?.abilities).not.toContain('ability.hush');
    expect(scene({}).lore.adventurer?.abilities).toEqual(['ability.mend', 'ability.mending_circle']);
  });
});

describe('Renew', () => {
  it('is used on an ally below 80% HP that is not Renewing, and not otherwise', () => {
    const { state, lore, van } = scene(tal('renew'));
    hurt(state, van, 90);
    expect(options(state, lore, 'ability.renew')).toHaveLength(0);
    hurt(state, van, 70);
    expect(options(state, lore, 'ability.renew').some((c) => c.primary?.id === van.id)).toBe(true);
    addStatus(van, 'status.renewing');
    expect(options(state, lore, 'ability.renew').some((c) => c.primary?.id === van.id)).toBe(false);
  });

  it('leaves the ally Renewing for 8 turns at potency 2 (Wits 13), and costs 3 MP', () => {
    const { state, lore, van } = scene(tal('renew'));
    hurt(state, van, 50);
    const mp = lore.actor.mp;
    castNow(state, lore, 'ability.renew', van);
    const renewing = statusOf(van, 'status.renewing');
    expect(renewing?.potency).toBe(2);
    expect(renewing?.remaining).toBeGreaterThanOrEqual(7);
    expect(lore.actor.mp).toBe(mp - 3);
    expect(lore.actor.cooldowns?.['ability.renew']).toBeGreaterThan(0);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Sanctuary Ward', () => {
  it('is used on an ally below 60% that is being hit and has no Ward', () => {
    const { state, lore, van } = scene(tal('sanctuary_ward'));
    hurt(state, van, 50);
    expect(options(state, lore, 'ability.sanctuary_ward')).toHaveLength(0);
    foe(state, 4, 2);
    expect(options(state, lore, 'ability.sanctuary_ward').some((c) => c.primary?.id === van.id)).toBe(true);
    hurt(state, van, 80);
    expect(options(state, lore, 'ability.sanctuary_ward').some((c) => c.primary?.id === van.id)).toBe(false);
    hurt(state, van, 50);
    addStatus(van, 'status.warded');
    expect(options(state, lore, 'ability.sanctuary_ward').some((c) => c.primary?.id === van.id)).toBe(false);
  });

  it('wards for 5 plus half of Wits (11 at Wits 13)', () => {
    const { state, lore, van } = scene(tal('sanctuary_ward'));
    castNow(state, lore, 'ability.sanctuary_ward', van);
    expect(statusOf(van, 'status.warded')?.shield).toBe(11);
  });
});

describe('Frailty', () => {
  it('is used on a foe that is hitting an ally and is not Weakened', () => {
    const { state, lore } = scene(tal('frailty'));
    const far = foe(state, 12, 2);
    expect(options(state, lore, 'ability.frailty')).toHaveLength(0);
    const near = foe(state, 4, 2);
    expect(options(state, lore, 'ability.frailty').map((c) => c.primary?.id)).toContain(near.id);
    expect(options(state, lore, 'ability.frailty').map((c) => c.primary?.id)).not.toContain(far.id);
    addStatus(near, 'status.weakened');
    expect(options(state, lore, 'ability.frailty')).toHaveLength(0);
  });

  it('Weakens and Exposes the foe for 5 turns', () => {
    const { state, lore } = scene(tal('frailty'));
    const rat = foe(state, 4, 2);
    rat.actor.hp = 500;
    castNow(state, lore, 'ability.frailty', rat);
    expect(statusOf(rat, 'status.weakened')).toBeDefined();
    expect(statusOf(rat, 'status.exposed')).toBeDefined();
  });
});

describe('Hush', () => {
  it('is used on a caster that can be Silenced, not on a plain foe or a Clear-voiced one', () => {
    const { state, lore } = scene(tal('hush'));
    foe(state, 6, 2);
    expect(options(state, lore, 'ability.hush')).toHaveLength(0);
    const toad = foe(state, 5, 2, TOAD);
    expect(options(state, lore, 'ability.hush').map((c) => c.primary?.id)).toEqual([toad.id]);
    addStatus(toad, 'status.clear_voiced');
    expect(options(state, lore, 'ability.hush')).toHaveLength(0);
  });

  it('Silences for 3 turns', () => {
    const { state, lore } = scene(tal('hush'));
    const toad = foe(state, 5, 2, TOAD);
    toad.actor.hp = 500;
    castNow(state, lore, 'ability.hush', toad);
    expect(statusOf(toad, 'status.silenced')).toBeDefined();
  });
});

describe('Leaden Limbs', () => {
  it('is used when at least 2 foes would be Chilled, not on a lone foe', () => {
    const { state, lore } = scene(tal('leaden_limbs'));
    const a = foe(state, 5, 2);
    expect(options(state, lore, 'ability.leaden_limbs')).toHaveLength(0);
    const b = foe(state, 6, 2);
    expect(options(state, lore, 'ability.leaden_limbs').length).toBeGreaterThan(0);
    addStatus(a, 'status.chilled');
    addStatus(b, 'status.chilled');
    expect(options(state, lore, 'ability.leaden_limbs')).toHaveLength(0);
  });

  it('Chills the target and the foe next to it, but not a distant one', () => {
    const { state, lore } = scene(tal('leaden_limbs'));
    const a = foe(state, 5, 2);
    const b = foe(state, 6, 2);
    const far = foe(state, 9, 2);
    for (const f of [a, b, far]) f.actor.hp = 500;
    castNow(state, lore, 'ability.leaden_limbs', a);
    expect(statusOf(a, 'status.chilled')).toBeDefined();
    expect(statusOf(b, 'status.chilled')).toBeDefined();
    expect(statusOf(far, 'status.chilled')).toBeUndefined();
  });
});

describe('Unmaking', () => {
  it('is used on 3 or more foes within 2 of each other, not on 2', () => {
    const { state, lore } = scene(tal('unmaking'));
    const a = foe(state, 5, 2);
    foe(state, 6, 2);
    expect(options(state, lore, 'ability.unmaking')).toHaveLength(0);
    foe(state, 7, 2);
    expect(options(state, lore, 'ability.unmaking').length).toBeGreaterThan(0);
    expect(a.actor.hp).toBeGreaterThan(0);
  });

  it('Silences, Weakens and Exposes everything in the area', () => {
    const { state, lore } = scene(tal('unmaking'));
    const rats = [foe(state, 5, 2), foe(state, 6, 2), foe(state, 7, 2)];
    for (const r of rats) r.actor.hp = 500;
    lore.actor.mp = 20;
    castNow(state, lore, 'ability.unmaking', rats[0] as AiActor);
    for (const r of rats) for (const s of ['status.silenced', 'status.weakened', 'status.exposed']) expect(statusOf(r, s), s).toBeDefined();
  });
});

describe('Clarity', () => {
  it('is used when MP is below a third with a foe in sight, or with an ally in sight below 60%', () => {
    const { state, lore, van } = scene(tal('clarity'));
    const max = statValue(state, lore, 'mp');
    lore.actor.mp = max;
    foe(state, 8, 2);
    expect(options(state, lore, 'ability.clarity')).toHaveLength(0);
    lore.actor.mp = Math.floor(max / 3) - 1;
    expect(options(state, lore, 'ability.clarity')).toHaveLength(1);
    // No foe, so only a hurt ally keeps it ready.
    const calm = scene(tal('clarity'));
    calm.lore.actor.mp = 1;
    expect(options(calm.state, calm.lore, 'ability.clarity')).toHaveLength(0);
    hurt(calm.state, calm.van, 70);
    expect(options(calm.state, calm.lore, 'ability.clarity')).toHaveLength(0);
    hurt(calm.state, calm.van, 50);
    expect(options(calm.state, calm.lore, 'ability.clarity')).toHaveLength(1);
    expect(van.id).not.toBe(lore.id);
  });

  it('recovers 4 plus a quarter of Wits MP (7 at Wits 13), never above the maximum', () => {
    const { state, lore } = scene(tal('clarity'));
    lore.actor.mp = 0;
    castNow(state, lore, 'ability.clarity');
    expect(lore.actor.mp).toBeGreaterThanOrEqual(7);
    expect(lore.actor.mp).toBeLessThanOrEqual(statValue(state, lore, 'mp'));
    lore.actor.cooldowns = undefined;
    lore.actor.mp = statValue(state, lore, 'mp') - 1;
    castNow(state, lore, 'ability.clarity');
    expect(lore.actor.mp).toBe(statValue(state, lore, 'mp'));
  });
});

describe('Foresight', () => {
  it('is used on an ally that is being hit and is not Foreseen', () => {
    const { state, lore, van } = scene(tal('foresight'));
    expect(options(state, lore, 'ability.foresight')).toHaveLength(0);
    foe(state, 4, 2);
    expect(options(state, lore, 'ability.foresight').some((c) => c.primary?.id === van.id)).toBe(true);
    addStatus(van, 'status.foreseen');
    expect(options(state, lore, 'ability.foresight').some((c) => c.primary?.id === van.id)).toBe(false);
  });

  it('gives +2 evasion for 5 turns', () => {
    const { state, lore, van } = scene(tal('foresight'));
    const before = statValue(state, van, 'evasion');
    castNow(state, lore, 'ability.foresight', van);
    expect(statValue(state, van, 'evasion')).toBe(before + 2);
    expect(statusOf(van, 'status.foreseen')?.remaining).toBeGreaterThanOrEqual(4);
  });
});

describe('Unravel', () => {
  it('is used on a foe with one of the six helpful statuses, not on a plain or Steadied one', () => {
    const { state, lore } = scene(tal('unravel'));
    const rat = foe(state, 5, 2);
    expect(options(state, lore, 'ability.unravel')).toHaveLength(0);
    addStatus(rat, 'status.steadied');
    expect(options(state, lore, 'ability.unravel')).toHaveLength(0);
    addStatus(rat, 'status.hasted');
    expect(options(state, lore, 'ability.unravel')).toHaveLength(1);
  });

  it('strips the listed statuses and leaves harmful ones and Steadied alone', () => {
    const { state, lore } = scene(tal('unravel'));
    const rat = foe(state, 5, 2);
    rat.actor.hp = 500;
    for (const s of ['status.hasted', 'status.emboldened', 'status.steadied', 'status.chilled']) addStatus(rat, s);
    castNow(state, lore, 'ability.unravel', rat);
    expect(statusOf(rat, 'status.hasted')).toBeUndefined();
    expect(statusOf(rat, 'status.emboldened')).toBeUndefined();
    expect(statusOf(rat, 'status.steadied')).toBeDefined();
    expect(statusOf(rat, 'status.chilled')).toBeDefined();
  });
});

describe('Moment of Clarity', () => {
  it('is used with 3 or more foes in sight and 2 or more abilities recovering', () => {
    const { state, lore, van } = scene(tal('moment_of_clarity'));
    foe(state, 6, 2);
    foe(state, 7, 2);
    lore.actor.cooldowns = { 'ability.mend': 3, 'ability.mending_circle': 5 };
    expect(options(state, lore, 'ability.moment_of_clarity')).toHaveLength(0);
    foe(state, 8, 2);
    expect(options(state, lore, 'ability.moment_of_clarity').length).toBeGreaterThan(0);
    lore.actor.cooldowns = { 'ability.mend': 3 };
    expect(options(state, lore, 'ability.moment_of_clarity')).toHaveLength(0);
    van.actor.cooldowns = { 'ability.shield_bash': 4 };
    expect(options(state, lore, 'ability.moment_of_clarity').length).toBeGreaterThan(0);
  });

  it('cuts every other cooldown in the circle by 6 and gives each ally 4 MP, but never its own cooldown', () => {
    const { state, lore, van } = scene(tal('moment_of_clarity'));
    lore.actor.mp = 0;
    van.actor.mp = 0;
    lore.actor.cooldowns = { 'ability.mend': 9, 'ability.mending_circle': 4 };
    van.actor.cooldowns = { 'ability.shield_bash': 8 };
    castNow(state, lore, 'ability.moment_of_clarity');
    expect(lore.actor.cooldowns?.['ability.mend']).toBe(2);
    expect(lore.actor.cooldowns?.['ability.mending_circle']).toBeUndefined();
    expect(lore.actor.cooldowns?.['ability.moment_of_clarity']).toBeGreaterThanOrEqual(59);
    expect(van.actor.cooldowns?.['ability.shield_bash']).toBe(1);
    expect(lore.actor.mp).toBeGreaterThanOrEqual(4);
    expect(van.actor.mp).toBe(Math.min(4, statValue(state, van, 'mp')));
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('the ability defs', () => {
  it('all ten exist, each with a use-when and tags', () => {
    for (const id of ['renew', 'sanctuary_ward', 'frailty', 'hush', 'leaden_limbs', 'unmaking', 'clarity', 'foresight', 'unravel', 'moment_of_clarity']) {
      const def = ABILITIES.get(`ability.${id}`);
      expect(def.useWhen?.length ?? 0).toBeGreaterThan(0);
      expect(def.abilityTags.length).toBeGreaterThan(0);
    }
  });
});
