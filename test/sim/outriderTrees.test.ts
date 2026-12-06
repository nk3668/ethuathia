/**
 * ETH-201: the Outrider talent trees (Marksman, Pathfinder and Skirmisher). Structure and point totals,
 * each ability's use-when true and false on a hand-built hall with fixed seeds, the node numbers, the
 * three stat hooks (Long Draw, Trailwise, Lay of the Land and its explore bias) and the Trailblazer role.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  ABILITY_OUTRIDER_DISENGAGE,
  ABILITY_OUTRIDER_ESCAPE_ROUTE,
  ABILITY_OUTRIDER_FLARE,
  ABILITY_OUTRIDER_FLEET_FOOT,
  ABILITY_OUTRIDER_HAMSTRING,
  ABILITY_OUTRIDER_LOW_BLOW,
  ABILITY_OUTRIDER_MARK_PREY,
  ABILITY_OUTRIDER_PINNING_SHOT,
  ABILITY_OUTRIDER_RAIN_OF_ARROWS,
  ABILITY_OUTRIDER_WHIRLING_BLADES,
  abilityProblems,
  classTalentTrees,
  fullTreeBuild,
  ROLE_TRAILBLAZER,
  effectSchema,
  TACTICS,
  tacticFitProblem,
  TALENTS,
  talentSchema,
  talentBuildProblems,
  TALENT_OUTRIDER_LAY_OF_THE_LAND,
  TREE_OUTRIDER_MARKSMAN,
  TREE_OUTRIDER_PATHFINDER,
  TREE_OUTRIDER_SKIRMISHER,
  treeTalents,
  talentMaxRank,
} from '../../src/content';
import { Rng } from '../../src/core';
import {
  applyStatus,
  checkInvariants,
  createRun,
  equippedIn,
  getEntity,
  getFloor,
  getMemory,
  knownStairs,
  moveEntity,
  perceiveParty,
  RULE_ACTIONS,
  spawnMonster,
  STAT_INFO,
  statValue,
  step,
  TRIGGERS,
  waitDecide,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, AdventurerConfig, AiActor, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { revealStairsDown } from '../../src/sim/floors/revealStairs';
import { aiPathGrid } from '../../src/sim/ai/navigate';
import { hintedGoals } from '../../src/sim/ai/stairsHint';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { conditionalFor } from '../../src/sim/combat/conditional';
import { shotRange } from '../../src/sim/combat/shoot';
import { attributeValue } from '../../src/sim/stats/attributes';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const RAT = 'monster.gloam_rat';
const BACK = { range: 'tactic.back_line' };
const FRONT = { range: 'tactic.front_line' };

const OUTRIDER_TREES = [TREE_OUTRIDER_MARKSMAN, TREE_OUTRIDER_PATHFINDER, TREE_OUTRIDER_SKIRMISHER];
const ids = (tree: { id: string }) => treeTalents(tree.id);
const points = (tree: { id: string }) => ids(tree).reduce((n, t) => n + talentMaxRank(t), 0);

/** A legal build per tree with every talent the tests need (rows 1 and 2 full, so the gates hold). */
const MARKSMAN_BASE = { 'talent.outrider_pinning_shot': 1, 'talent.outrider_steady_hands': 3, 'talent.outrider_hunters_stamina': 3 };
const PATHFINDER_BASE = {
  'talent.outrider_fleet_foot': 1,
  'talent.outrider_light_step': 3,
  'talent.outrider_far_sight': 2,
  'talent.outrider_trailwise': 3,
  'talent.outrider_fleet_recovery': 2,
  'talent.outrider_hardy_traveler': 5,
};
const SKIRMISHER_BASE = {
  'talent.outrider_hamstring': 1,
  'talent.outrider_knife_work': 3,
  'talent.outrider_field_medic': 2,
  'talent.outrider_disengage': 1,
  'talent.outrider_deep_cuts': 2,
  'talent.outrider_long_reach': 2,
};

const rider = (name: string, tactics: AdventurerConfig['tactics'], talents?: Record<string, number>, abilities?: string[]): AdventurerConfig => ({
  name,
  classId: 'class.outrider',
  raceId: 'race.human',
  tactics,
  ...(talents === undefined ? {} : { talents }),
  ...(abilities === undefined ? {} : { abilities }),
});
const buddy = (name = 'Bram'): AdventurerConfig => ({ name, classId: 'class.vanguard', raceId: 'race.human', abilities: ['ability.second_wind'] });

function party(seed: number, ...members: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party: members, floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    moveEntity(state, h.id, 'd1', { x: 1 + i, y: 1 });
    return h;
  });
  return { state, heroes };
}
const foe = (state: RunState, x: number, y = 1): AiActor => spawnMonster(state, RAT, 'd1', { x, y }) as AiActor;
/** The Outrider talent abilities (not the class's starting ones) that would be cast now. */
const can = (state: RunState, actor: AiActor): string[] => candidatesOf({ state, actor }).map((c) => c.def.id).filter((id) => id.startsWith('ability.outrider_'));
/** A foe with plenty of HP, so a blow cannot kill it before the status lands. */
const tough = <T extends ActorEntity>(e: T): T => {
  if (e.stats !== undefined) e.stats.base.hp = (e.stats.base.hp ?? 0) + 80;
  e.actor.hp += 80;
  return e;
};
const hasStatus = (e: ActorEntity, status: string) => e.stats?.statuses.some((s) => s.status === status) === true;
const turnsOf = (e: ActorEntity, status: string) => e.stats?.statuses.find((s) => s.status === status)?.remaining;
const hurt = (state: RunState, e: ActorEntity, percent: number) => {
  e.actor.hp = Math.max(1, Math.floor((statValue(state, e, 'hp') * percent) / 100));
};
const quiet = () => undefined;

describe('the three trees', () => {
  it('hold 25, 27 and 26 points, each with one capstone, one pick-one row and 3 or 4 abilities', () => {
    expect(classTalentTrees('class.outrider').map((t) => t.id)).toEqual(OUTRIDER_TREES.map((t) => t.id));
    // Every node at max rank counts both pick-one choices, so one point comes off for the pair.
    expect(OUTRIDER_TREES.map((t) => points(t) - 1)).toEqual([25, 27, 26]);
    for (const tree of OUTRIDER_TREES) {
      const nodes = ids(tree);
      expect(nodes.filter((t) => t.kind === 'capstone')).toHaveLength(1);
      expect(nodes.filter((t) => t.kind === 'ability').length).toBeGreaterThanOrEqual(2);
      expect(nodes.filter((t) => t.exclusiveGroup !== undefined)).toHaveLength(2);
      expect(nodes.filter((t) => t.exclusiveGroup !== undefined).every((t) => t.row === 3)).toBe(true);
      // Points: the pick-one pair counts once.
      const spendable = points(tree) - 1;
      expect(spendable).toBe(tree === TREE_OUTRIDER_MARKSMAN ? 25 : tree === TREE_OUTRIDER_PATHFINDER ? 27 : 26);
    }
  });

  it('gives each ability a use-when and ability tags, and passes the ability checks', () => {
    const outriderAbilities = ABILITIES.all().filter((a) => a.id.startsWith('ability.outrider_'));
    expect(outriderAbilities).toHaveLength(10);
    for (const a of outriderAbilities) {
      expect(a.useWhen, a.id).toBeDefined();
      expect(a.abilityTags.length, a.id).toBeGreaterThan(0);
      expect(abilityProblems(a), a.id).toEqual([]);
      expect(a.mp ?? 0, a.id).toBe(0);
    }
  });

  it('gives a legal full build for every tree, and no more than 40 points', () => {
    for (const tree of OUTRIDER_TREES) {
      const build = fullTreeBuild('class.outrider', Rng.seeded(7, 'outrider-test'), tree.id);
      expect(talentBuildProblems('class.outrider', build), tree.id).toEqual([]);
      expect(Object.values(build).reduce((n, r) => n + r, 0)).toBeLessThanOrEqual(40);
    }
  });
});

describe('Marksman abilities', () => {
  it('Pinning Shot: a foe in range with none adjacent that can be Rooted; Rooted for 3 turns on a hit', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, MARKSMAN_BASE));
    const [rid] = heroes as [AiActor];
    expect(equippedIn(rid, 'mainHand')?.def).toBe('item.shortbow');
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);
    const rat = foe(state, 6);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);
    // Not when it is already Rooted or Sure-footed.
    applyStatus(state, rat, 'status.rooted', 3, quiet);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);
    const other = party(3, rider('Rid', BACK, MARKSMAN_BASE));
    const near = foe(other.state, 2);
    expect(near.pos.x).toBe(2);
    expect(can(other.state, other.heroes[0] as AiActor)).not.toContain(ABILITY_OUTRIDER_PINNING_SHOT.id);

    const fresh = party(3, rider('Rid', BACK, MARKSMAN_BASE));
    const target = tough(foe(fresh.state, 6));
    const events: SimEvent[] = [];
    runCast(fresh.state, fresh.heroes[0] as AiActor, ABILITY_OUTRIDER_PINNING_SHOT, target, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    const hit = events.some((e) => e.type === 'attacked');
    expect(hasStatus(target, 'status.rooted')).toBe(hit);
    if (hit) expect(turnsOf(target, 'status.rooted')).toBe(3);
    expect((fresh.heroes[0] as AiActor).actor.cooldowns?.[ABILITY_OUTRIDER_PINNING_SHOT.id]).toBe(10);
    expect(checkInvariants(fresh.state)).toEqual([]);
  });

  it('Mark Prey: a foe hitting an ally that is not Exposed; Exposed (-2 armor) for 8 turns', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_MARK_PREY.id]), buddy());
    const [rid, bram] = heroes as [AiActor, AiActor];
    moveEntity(state, bram.id, 'd1', { x: 4, y: 1 });
    const rat = foe(state, 6);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_MARK_PREY.id);
    moveEntity(state, rat.id, 'd1', { x: 5, y: 1 });
    perceiveParty(state);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_MARK_PREY.id);
    const armor = statValue(state, rat, 'armor');
    runCast(state, rid, ABILITY_OUTRIDER_MARK_PREY, rat, quiet);
    expect(statValue(state, rat, 'armor')).toBe(armor - 2 < 0 ? 0 : armor - 2);
    expect(turnsOf(rat, 'status.exposed')).toBe(8);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_MARK_PREY.id]).toBe(15);
    perceiveParty(state);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_MARK_PREY.id);
  });

  it('Rain of Arrows: 3 or more foes in the splash, ignoring armor, with no bow needed', () => {
    const { state, heroes } = party(3, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_RAIN_OF_ARROWS.id]));
    const [rid] = heroes as [AiActor];
    expect(equippedIn(rid, 'mainHand')?.def).not.toBe('item.shortbow');
    const a = foe(state, 6, 1);
    const b = foe(state, 6, 2);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_RAIN_OF_ARROWS.id);
    const c = foe(state, 7, 1);
    perceiveParty(state);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_RAIN_OF_ARROWS.id);
    for (const f of [a, b, c]) f.actor.hp = f.actor.hp + 20;
    const before = [a, b, c].map((f) => f.actor.hp);
    runCast(state, rid, ABILITY_OUTRIDER_RAIN_OF_ARROWS, a, quiet);
    const lost = [a, b, c].map((f, i) => (before[i] as number) - f.actor.hp);
    // 4 + a third of Finesse each, whatever the foe's armor.
    expect(lost).toEqual([0, 1, 2].map(() => 4 + Math.floor(attributeValue(rid, 'finesse') / 3)));
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_RAIN_OF_ARROWS.id]).toBe(40);
  });
});

describe('Pathfinder abilities', () => {
  it('Fleet Foot: below 40% HP with a foe within 2, and not already Hasted; Hasted for 4 turns', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_FLEET_FOOT.id]));
    const [rid] = heroes as [AiActor];
    foe(state, 3);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([]);
    hurt(state, rid, 50);
    expect(can(state, rid)).toEqual([]);
    hurt(state, rid, 30);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_FLEET_FOOT.id]);
    runCast(state, rid, ABILITY_OUTRIDER_FLEET_FOOT, undefined, quiet);
    expect(turnsOf(rid, 'status.hasted')).toBe(4);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_FLEET_FOOT.id]).toBe(20);
    const far = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_FLEET_FOOT.id]));
    foe(far.state, 9);
    hurt(far.state, far.heroes[0] as AiActor, 30);
    expect(can(far.state, far.heroes[0] as AiActor)).toEqual([]);
  });

  it('Flare: 2 or more foes in the splash; Dazzled for 4 turns, sight 3 less', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_FLARE.id]));
    const [rid] = heroes as [AiActor];
    const a = foe(state, 6, 1);
    expect(can(state, rid)).not.toContain(ABILITY_OUTRIDER_FLARE.id);
    const b = foe(state, 7, 1);
    perceiveParty(state);
    expect(can(state, rid)).toContain(ABILITY_OUTRIDER_FLARE.id);
    const sight = statValue(state, a, 'sight');
    runCast(state, rid, ABILITY_OUTRIDER_FLARE, a, quiet);
    for (const f of [a, b]) expect(turnsOf(f, 'status.dazzled')).toBe(4);
    expect(statValue(state, a, 'sight')).toBe(sight - 3);
  });

  it('Escape Route: 2 allies below 40% with 3 foes in sight; frees Rooted, Hobbled and Chilled, keeps other statuses, Hastes for 3', () => {
    const { state, heroes } = party(3, rider('Rid', BACK, undefined, [ABILITY_OUTRIDER_ESCAPE_ROUTE.id]), buddy('Bram'), buddy('Cal'));
    const [rid, bram, cal] = heroes as [AiActor, AiActor, AiActor];
    for (let i = 0; i < 3; i++) foe(state, 6 + i, 3);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([]);
    hurt(state, bram, 30);
    expect(can(state, rid)).toEqual([]);
    hurt(state, cal, 30);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_ESCAPE_ROUTE.id]);
    applyStatus(state, bram, 'status.rooted', 5, quiet);
    applyStatus(state, bram, 'status.hobbled', 5, quiet);
    applyStatus(state, cal, 'status.chilled', 5, quiet);
    applyStatus(state, cal, 'status.weakened', 5, quiet);
    runCast(state, rid, ABILITY_OUTRIDER_ESCAPE_ROUTE, undefined, quiet);
    for (const h of [bram, cal]) {
      for (const s of ['status.rooted', 'status.hobbled', 'status.chilled']) expect(hasStatus(h, s), s).toBe(false);
      expect(turnsOf(h, 'status.hasted')).toBe(3);
    }
    expect(hasStatus(cal, 'status.weakened')).toBe(true);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_ESCAPE_ROUTE.id]).toBe(60);
  });
});

describe('Skirmisher abilities', () => {
  it('Hamstring: an adjacent foe that is not Chilled; Chilled for 4 turns on a hit', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_HAMSTRING.id]));
    const [rid] = heroes as [AiActor];
    expect(can(state, rid)).toEqual([]);
    const far = foe(state, 5);
    expect(can(state, rid)).toEqual([]);
    far.actor.hp = 0;
    const rat = tough(foe(state, 2));
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_HAMSTRING.id]);
    const events: SimEvent[] = [];
    runCast(state, rid, ABILITY_OUTRIDER_HAMSTRING, rat, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    const hit = events.some((e) => e.type === 'attacked');
    expect(hasStatus(rat, 'status.chilled')).toBe(hit);
    if (hit) expect(turnsOf(rat, 'status.chilled')).toBe(4);
    applyStatus(state, rat, 'status.chilled', 4, quiet);
    rid.actor.cooldowns = {};
    expect(can(state, rid)).toEqual([]);
  });

  it('Disengage: below 60% HP with a foe adjacent; springs back 2 tiles', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_DISENGAGE.id]));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 10, y: 2 });
    const rat = foe(state, 11, 2);
    expect(can(state, rid)).toEqual([]);
    hurt(state, rid, 50);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_DISENGAGE.id]);
    runCast(state, rid, ABILITY_OUTRIDER_DISENGAGE, rat, quiet);
    expect(rid.pos).toEqual({ x: 8, y: 2 });
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_DISENGAGE.id]).toBe(15);
  });

  it('Disengage stops at a wall', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_DISENGAGE.id]));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 2, y: 2 });
    const rat = foe(state, 3, 2);
    runCast(state, rid, ABILITY_OUTRIDER_DISENGAGE, rat, quiet);
    expect(rid.pos).toEqual({ x: 1, y: 2 });
  });

  it('Low Blow: an adjacent foe hitting an ally that is not Weakened', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_LOW_BLOW.id]), buddy());
    const [rid, bram] = heroes as [AiActor, AiActor];
    moveEntity(state, rid.id, 'd1', { x: 5, y: 1 });
    moveEntity(state, bram.id, 'd1', { x: 6, y: 2 });
    const rat = foe(state, 6, 1);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_LOW_BLOW.id]);
    applyStatus(state, rat, 'status.weakened', 5, quiet);
    expect(can(state, rid)).toEqual([]);
  });

  it('Whirling Blades: 2 or more adjacent foes; damage that ignores armor, and Chilled for 2 turns', () => {
    const { state, heroes } = party(5, rider('Rid', FRONT, undefined, [ABILITY_OUTRIDER_WHIRLING_BLADES.id]));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 5, y: 2 });
    const a = foe(state, 6, 2);
    expect(can(state, rid)).toEqual([]);
    const b = foe(state, 4, 2);
    perceiveParty(state);
    expect(can(state, rid)).toEqual([ABILITY_OUTRIDER_WHIRLING_BLADES.id]);
    for (const f of [a, b]) f.actor.hp += 20;
    const before = a.actor.hp;
    runCast(state, rid, ABILITY_OUTRIDER_WHIRLING_BLADES, undefined, quiet);
    expect(before - a.actor.hp).toBeGreaterThanOrEqual(3);
    for (const f of [a, b]) expect(turnsOf(f, 'status.chilled')).toBe(2);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_WHIRLING_BLADES.id]).toBe(40);
  });
});

describe('node numbers', () => {
  const MARKSMAN_ROW2 = { ...MARKSMAN_BASE, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2, 'talent.outrider_long_draw': 2 };

  it('Dead Aim: +1 damage per rank, and the -2 cooldown only at rank 3', () => {
    const cooldownAt = (rank: number) => {
      const { state, heroes } = party(1, rider('Rid', BACK, { ...MARKSMAN_ROW2, 'talent.outrider_dead_aim': rank }));
      const res = resolveAbility(state, heroes[0] as AiActor, ABILITIES.get('ability.aimed_shot'));
      return { cooldown: res.cooldown, damage: res.strikeDamageAdd };
    };
    expect(cooldownAt(1)).toEqual({ cooldown: 6, damage: 1 });
    expect(cooldownAt(2)).toEqual({ cooldown: 6, damage: 2 });
    expect(cooldownAt(3)).toEqual({ cooldown: 4, damage: 3 });
  });

  it('Overdraw and Quick Release exclude each other, and move Aimed Shot as written', () => {
    const base = { ...MARKSMAN_ROW2, 'talent.outrider_mark_prey': 1, 'talent.outrider_sharpened_focus': 3 };
    const over = { ...base, 'talent.outrider_overdraw': 1 };
    const quick = { ...base, 'talent.outrider_quick_release': 1 };
    expect(talentBuildProblems('class.outrider', over)).toEqual([]);
    expect(talentBuildProblems('class.outrider', { ...over, 'talent.outrider_quick_release': 1 }).join(' ')).not.toBe('');
    const res = (talents: Record<string, number>) => {
      const { state, heroes } = party(1, rider('Rid', BACK, talents));
      return resolveAbility(state, heroes[0] as AiActor, ABILITIES.get('ability.aimed_shot'));
    };
    expect(res(over)).toMatchObject({ cooldown: 9, strikeDamageAdd: 4 });
    expect(res(quick)).toMatchObject({ cooldown: 3, strikeDamageAdd: 1 });
  });

  it('Pinning Volley: -3 cooldown per rank, and rank 2 roots the neighbors of the target', () => {
    const build = (rank: number) => ({ ...MARKSMAN_ROW2, 'talent.outrider_mark_prey': 1, 'talent.outrider_sharpened_focus': 3, 'talent.outrider_quick_release': 1, 'talent.outrider_pinning_volley': rank });
    const a1 = party(3, rider('Rid', BACK, build(1)));
    const r1 = resolveAbility(a1.state, a1.heroes[0] as AiActor, ABILITY_OUTRIDER_PINNING_SHOT);
    expect(r1).toMatchObject({ cooldown: 7, radius: 0 });
    const a2 = party(3, rider('Rid', BACK, build(2)));
    const rid = a2.heroes[0] as AiActor;
    expect(resolveAbility(a2.state, rid, ABILITY_OUTRIDER_PINNING_SHOT)).toMatchObject({ cooldown: 4, radius: 1 });
    const main = tough(foe(a2.state, 6, 1));
    const next = tough(foe(a2.state, 7, 1));
    const events: SimEvent[] = [];
    runCast(a2.state, rid, ABILITY_OUTRIDER_PINNING_SHOT, main, (e) => events.push({ ...e, turn: 0 } as SimEvent));
    if (events.some((e) => e.type === 'attacked')) {
      expect(hasStatus(main, 'status.rooted')).toBe(true);
      expect(hasStatus(next, 'status.rooted')).toBe(true);
      expect(turnsOf(main, 'status.rooted')).toBe(5);
    }
  });

  it('Sharpened Focus, Knife Work and Opportunist add their damage only under their condition, for plain blows and listed abilities', () => {
    const marks = { ...MARKSMAN_BASE, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2, 'talent.outrider_long_draw': 2, 'talent.outrider_mark_prey': 1, 'talent.outrider_sharpened_focus': 3 };
    const m = party(1, rider('Rid', BACK, marks));
    const rid = m.heroes[0] as AiActor;
    const rat = foe(m.state, 6);
    const dmg = (ability?: string) => conditionalFor(m.state, rid, rat, 'damage', ability).add;
    expect(dmg()).toBe(0);
    applyStatus(m.state, rat, 'status.exposed', 5, quiet);
    expect(dmg()).toBe(3);
    expect(dmg('ability.aimed_shot')).toBe(3);
    expect(dmg('ability.outrider_pinning_shot')).toBe(3);
    expect(dmg('ability.mend')).toBe(0);

    const skirm = { ...SKIRMISHER_BASE, 'talent.outrider_low_blow': 1, 'talent.outrider_wiry': 5, 'talent.outrider_opportunist': 1 };
    const s = party(1, rider('Rid', FRONT, skirm));
    const sr = s.heroes[0] as AiActor;
    const srat = foe(s.state, 2);
    expect(equippedIn(sr, 'mainHand')?.def).toBe('item.skinning_knife');
    expect(conditionalFor(s.state, sr, srat, 'damage').add).toBe(3);
    applyStatus(s.state, srat, 'status.chilled', 5, quiet);
    expect(conditionalFor(s.state, sr, srat, 'damage').add).toBe(5);
    expect(conditionalFor(s.state, sr, srat, 'damage', ABILITY_OUTRIDER_HAMSTRING.id).add).toBe(5);
    // Knife Work needs a blade: with the bow in hand it is gone.
    const bow = party(1, rider('Rid', BACK, skirm));
    const brat = foe(bow.state, 6);
    expect(conditionalFor(bow.state, bow.heroes[0] as AiActor, brat, 'damage').add).toBe(0);
  });

  it('Field Bandage upgrades: Field Medic, Long Reach, Quick Hands and Thick Bandage', () => {
    const fieldBandage = (talents: Record<string, number>) => {
      const { state, heroes } = party(1, rider('Rid', FRONT, talents));
      return resolveAbility(state, heroes[0] as AiActor, ABILITIES.get('ability.field_bandage'));
    };
    expect(fieldBandage(SKIRMISHER_BASE)).toMatchObject({ range: 3, effectAmountAdd: 4, cooldown: 20 });
    const pathfinder = { ...PATHFINDER_BASE, 'talent.outrider_flare': 1, 'talent.outrider_trail_hardened': 3 };
    expect(fieldBandage({ ...pathfinder, 'talent.outrider_quick_hands': 1 })).toMatchObject({ cooldown: 12, effectAmountAdd: 0 });
    expect(fieldBandage({ ...pathfinder, 'talent.outrider_thick_bandage': 1 })).toMatchObject({ cooldown: 20, effectAmountAdd: 4 });
  });

  it('plain stat nodes: Steady Hands, Hunter’s Stamina, Light Step, Far Sight, Hardy Traveler', () => {
    const plain = party(1, rider('Rid', FRONT));
    const grown = party(1, rider('Rid', FRONT, { ...PATHFINDER_BASE }));
    const [p, g] = [plain.heroes[0] as AiActor, grown.heroes[0] as AiActor];
    expect(statValue(grown.state, g, 'evasion') - statValue(plain.state, p, 'evasion')).toBe(3);
    expect(statValue(grown.state, g, 'sight') - statValue(plain.state, p, 'sight')).toBe(2);
    expect(statValue(grown.state, g, 'hp') - statValue(plain.state, p, 'hp')).toBe(10);
    const marks = party(1, rider('Rid', FRONT, MARKSMAN_BASE));
    const m = marks.heroes[0] as AiActor;
    expect(statValue(marks.state, m, 'accuracy') - statValue(plain.state, p, 'accuracy')).toBe(3);
    expect(statValue(marks.state, m, 'hp') - statValue(plain.state, p, 'hp')).toBe(9);
    expect(checkInvariants(marks.state)).toEqual([]);
  });
});

describe('stat hooks', () => {
  it('Long Draw adds range to the wielded bow, and to nothing else', () => {
    const base = party(1, rider('Rid', BACK));
    const drawn = party(1, rider('Rid', BACK, { ...MARKSMAN_BASE, 'talent.outrider_long_draw': 2, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2 }));
    const knife = party(1, rider('Rid', FRONT, { ...MARKSMAN_BASE, 'talent.outrider_long_draw': 2, 'talent.outrider_dead_aim': 1, 'talent.outrider_barbed_pins': 2 }));
    const before = shotRange(base.state, base.heroes[0] as AiActor);
    expect(before).toBe(6);
    expect(shotRange(drawn.state, drawn.heroes[0] as AiActor)).toBe(8);
    expect(shotRange(knife.state, knife.heroes[0] as AiActor)).toBe(0);
    // Aimed Shot and Pinning Shot read it too.
    expect(resolveAbility(drawn.state, drawn.heroes[0] as AiActor, ABILITIES.get('ability.aimed_shot')).range).toBe(8);
    expect(resolveAbility(drawn.state, drawn.heroes[0] as AiActor, ABILITY_OUTRIDER_PINNING_SHOT).range).toBe(8);
  });

  it('Trailwise adds 10% speed per rank only while no foe is in sight', () => {
    for (const rank of [1, 2, 3]) {
      const { state, heroes } = party(1, rider('Rid', BACK, { ...PATHFINDER_BASE, 'talent.outrider_trailwise': rank }));
      const rid = heroes[0] as AiActor;
      const plain = statValue(state, rid, 'speed');
      expect(plain).toBeCloseTo(100 * (1 + 0.1 * rank), 5);
      const rat = foe(state, 6);
      perceiveParty(state);
      expect(statValue(state, rid, 'speed')).toBe(100);
      // Gone from sight (dead): the speed comes back.
      rat.actor.hp = 0;
      expect(statValue(state, rid, 'speed')).toBeCloseTo(100 * (1 + 0.1 * rank), 5);
    }
    const none = party(1, rider('Rid', BACK));
    expect(statValue(none.state, none.heroes[0] as AiActor, 'speed')).toBe(100);
  });
});

describe('Lay of the Land', () => {
  const LAY = { ...PATHFINDER_BASE, [TALENT_OUTRIDER_LAY_OF_THE_LAND.id]: 1 };
  const D1 = ['#########', '#@.....>#', '#########'];
  const D2 = ['#########', '#<..+..>#', '#########'];
  const D3 = ['#####', '#<.>#', '#####'];

  function descend(talents: Record<string, number> | undefined): { state: RunState; hero: AiActor } {
    const config: RunConfig = { party: [rider('Rid', FRONT, talents)], depth: 3, floorTexts: [D1, D2, D3] };
    const state = createRun(config, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    moveEntity(state, hero.id, 'd1', { x: 7, y: 1 });
    const action: ActionRequest = { id: 'stairs', dir: 'down' };
    step(state, [{ type: 'playerAction', actor: hero.id, action }], { decide: waitDecide });
    return { state, hero };
  }
  const remembered = (state: RunState, floor: string) => {
    const memory = getMemory(state, floor);
    return { terrain: [...memory.terrain.cells].map((c, i) => (c === 0 ? -1 : i)).filter((i) => i >= 0), features: Object.keys(memory.features).map(Number) };
  };

  it('shows exactly the stairs down on arrival, and a party without it learns nothing extra', () => {
    const without = descend(undefined);
    const withLay = descend(LAY);
    expect(withLay.hero.floor).toBe('d2');
    expect(knownStairs(without.state, 'd2', 'down')).toBeNull();
    expect(knownStairs(withLay.state, 'd2', 'down')).toEqual({ x: 7, y: 1 });
    const a = remembered(without.state, 'd2');
    const b = remembered(withLay.state, 'd2');
    const stairsTile = 1 * 9 + 7;
    expect(b.terrain.filter((i) => !a.terrain.includes(i))).toEqual([stairsTile]);
    expect(b.features.filter((i) => !a.features.includes(i))).toEqual([stairsTile]);
    expect(a.terrain.every((i) => b.terrain.includes(i))).toBe(true);
    expect(checkInvariants(withLay.state)).toEqual([]);
  });

  it('does nothing on the bottom floor, and shows the same stairs only once', () => {
    const { state, hero } = descend(LAY);
    expect(revealStairsDown(state, 'd2')).toBeNull();
    moveEntity(state, hero.id, 'd2', { x: 7, y: 1 });
    const events = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'stairs', dir: 'down' } }], { decide: waitDecide });
    expect(hero.floor).toBe('d3');
    expect(events.filter((e) => e.type === 'stairsRevealed')).toHaveLength(0);
    expect(knownStairs(state, 'd3', 'down')).toBeNull();
    expect(revealStairsDown(state, 'd3')).toBeNull();
  });

  it('narrows exploration to the frontier nearest the stairs only while they are known and out of reach', () => {
    const withLay = descend(LAY);
    const ctx = { state: withLay.state, actor: withLay.hero };
    const paths = aiPathGrid(ctx);
    const near = { x: 3, y: 1 };
    const far = { x: 1, y: 1 };
    // Stairs known (x 7) but not reachable through remembered ground (the door is shut): head for the nearer goal.
    expect(hintedGoals(ctx, paths, [far, near])).toEqual([near]);
    // With no talent in the party, or no stairs known, the goals are untouched.
    const without = descend(undefined);
    const wctx = { state: without.state, actor: without.hero };
    expect(hintedGoals(wctx, aiPathGrid(wctx), [far, near])).toEqual([far, near]);
  });
});

describe('the Trailblazer role', () => {
  it('is Outrider only and needs Lay of the Land', () => {
    expect(TACTICS.has(ROLE_TRAILBLAZER.id)).toBe(true);
    expect(ROLE_TRAILBLAZER.requires?.classes).toEqual(['class.outrider']);
    expect(tacticFitProblem(ROLE_TRAILBLAZER, { classId: 'class.outrider' })?.reason).toBe('needsTalent');
    expect(tacticFitProblem(ROLE_TRAILBLAZER, { classId: 'class.outrider', talents: { [TALENT_OUTRIDER_LAY_OF_THE_LAND.id]: 1 } })).toBeNull();
    expect(tacticFitProblem(ROLE_TRAILBLAZER, { classId: 'class.vanguard' })?.reason).toBe('wrongClass');
    expect(TALENTS.get(TALENT_OUTRIDER_LAY_OF_THE_LAND.id).grants.some((g) => g.kind === 'tactic' && g.tactic === ROLE_TRAILBLAZER.id)).toBe(true);
  });

  it('is a Scout that may range 4 times the leash, and the plain Scout stays at 2', () => {
    const factor = (rows: typeof ROLE_TRAILBLAZER.rows) => (rows ?? []).find((r) => r.action.id === 'act.scout_ahead')?.action.params;
    expect(factor(ROLE_TRAILBLAZER.rows)).toEqual({ factor: 4 });
    expect(factor(TACTICS.get('tactic.scout').rows)).toBeUndefined();
  });
});

describe('engine additions', () => {
  it('act.scout_ahead takes an optional factor from 1 to 6 and rejects the rest', () => {
    const action = RULE_ACTIONS.get('act.scout_ahead');
    expect(action.describe(undefined)).toBe('keep exploring ahead of the party');
    expect(action.describe({ factor: 4 })).toContain('4 times');
    expect(action.describe({ factor: 9 })).toContain('"factor" must be');
    expect(action.describe({ speed: 1 })).toContain('Unknown parameter');
  });

  it('a talent grant may name a cooldown per rank, and the schema rejects an empty list', () => {
    const grant = TALENTS.get('talent.outrider_dead_aim').grants[0];
    expect(grant).toMatchObject({ kind: 'abilityMod', cooldownByRank: [0, 0, -2] });
    const bad = { ...TALENTS.get('talent.outrider_dead_aim'), grants: [{ kind: 'abilityMod', abilities: ['ability.aimed_shot'], cooldownByRank: [] }] };
    expect(talentSchema.safeParse(bad).success).toBe(false);
    expect(talentSchema.safeParse(TALENTS.get('talent.outrider_dead_aim')).success).toBe(true);
  });

  it('revealStairs is an effect kind with a trigger kind to fire it, and the range stat has Codex words', () => {
    expect(effectSchema.safeParse({ kind: 'revealStairs' }).success).toBe(true);
    expect(effectSchema.safeParse({ kind: 'revealStairs', extra: 1 }).success).toBe(false);
    expect(TRIGGERS.has('trigger.floor_entered')).toBe(true);
    expect(STAT_INFO.range.label).toBe('Shot range');
  });
});

describe('Slippery', () => {
  it('Hastes the Outrider for 2 turns after Disengage, and shortens its cooldown', () => {
    const slippery = { ...SKIRMISHER_BASE, 'talent.outrider_low_blow': 1, 'talent.outrider_slippery': 1 };
    const { state, heroes } = party(5, rider('Rid', FRONT, slippery));
    const [rid] = heroes as [AiActor];
    moveEntity(state, rid.id, 'd1', { x: 10, y: 2 });
    const rat = foe(state, 11, 2);
    runCast(state, rid, ABILITY_OUTRIDER_DISENGAGE, rat, quiet);
    expect(rid.pos).toEqual({ x: 8, y: 2 });
    expect(turnsOf(rid, 'status.hasted')).toBe(2);
    expect(hasStatus(rat, 'status.hasted')).toBe(false);
    expect(rid.actor.cooldowns?.[ABILITY_OUTRIDER_DISENGAGE.id]).toBe(10);
  });
});
