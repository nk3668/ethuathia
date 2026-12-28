/**
 * How the party goes after bounties (ETH-031), on hand-built maps with fixed seeds: the short
 * detour everyone makes, the Bounty hunter habit, each limit, what the party hasn't seen (docs/
 * ARCHITECTURE.md §11.6), the trace, the fork order and the saved rule indices.
 */
import { describe, expect, it } from 'vitest';
import { CONTRACTS, DRAUGHTS, ITEMS, TACTICS, UPGRADES } from '../../src/content';
import type { RoutePreference } from '../../src/content';
import {
  BASELINE_RULES,
  baselineRuleAt,
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  placeItem,
  serialize,
  spawnMonster,
  stateHash,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, AiActor, Entity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { isHarmfulDraught } from '../../src/sim/floors/fountains';
import { plannedBranch, plannedRoute } from '../../src/sim/floors/routeChoice';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { handBuilt, MIDDLE, ofType, start } from './forkSetup';

withoutClassAbilities();

const HUNTER = 'tactic.bounty_hunter';
const WATER = 'bounty.delve_fountains';
const RATS = 'bounty.delve_gloam_rats';
const RAT = 'monster.gloam_rat';
const HOUND = 'monster.slate_hound';
const WIDTH = 60;

/** A corridor with the adventurer at x = 1 and a fountain at `fountain`. */
function corridor(fountain?: number): string[] {
  const row = `#@${'.'.repeat(WIDTH - 3)}#`.split('');
  if (fountain !== undefined) row[fountain] = '{';
  return ['#'.repeat(WIDTH), row.join(''), '#'.repeat(WIDTH)];
}

interface Setup {
  fountain?: number;
  hunter?: boolean;
  bounties?: string[];
  config?: Partial<RunConfig>;
}

function setup({ fountain, hunter = false, bounties = [WATER], config = {} }: Setup = {}) {
  const state = createRun(
    {
      party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', tactics: { habits: hunter ? [HUNTER] : [] } }],
      floorText: corridor(fountain),
      depth: 1,
      monsters: false,
      habitSlots: 1,
      contracts: [],
      bounties,
      ...config,
    },
    7,
  );
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  // The whole corridor is known, and seen from beside the fountain so that it is remembered.
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  if (fountain !== undefined) see(state, hero, fountain - 3);
  return { state, hero };
}

/** Lets the party look around from x, then puts the adventurer back at the start. */
function see(state: RunState, hero: ActorEntity, x: number): void {
  moveEntity(state, hero.id, 'd1', { x: Math.max(1, x), y: 1 });
  step(state, [], { decide: waitDecide });
  moveEntity(state, hero.id, 'd1', { x: 1, y: 1 });
}

/** A monster the party has seen at x, asleep or awake. */
function monster(state: RunState, x: number, asleep = true, def = RAT): ActorEntity {
  const m = spawnMonster(state, def, 'd1', { x, y: 1 }, undefined, asleep ? { asleep: true } : {}) as ActorEntity;
  (m.monster as NonNullable<ActorEntity['monster']>).sighted = true;
  return m;
}

const fountainOf = (state: RunState): Entity => Object.values(state.entities).find((e) => e.feature?.kind === 'encounter') as Entity;
const choose = (state: RunState, actor: AiActor) => chooseRule({ state, actor });
const seeks = (state: RunState, actor: AiActor) => choose(state, actor)?.action === 'act.seek_bounty';
const objective = (state: RunState) => state.domains.quests.objectives.find((o) => o.owner.kind === 'bounty') as RunState['domains']['quests']['objectives'][number];

describe('content', () => {
  // The game checks run over this content in the content suite (`validate-content`).
  it('sells the habit in Library Tier I, with no prerequisite and no exclusion', () => {
    expect(TACTICS.get(HUNTER)).toMatchObject({ axis: 'habit', name: 'Bounty hunter' });
    expect(TACTICS.get(HUNTER).exclusiveWith).toBeUndefined();
    expect(UPGRADES.get('upgrade.bounty_ledgers')).toMatchObject({ tier: 2, column: 3, cost: { renown: 450 }, requires: [], grants: [{ kind: 'unlock', id: HUNTER }] });
  });
});

describe('fountains', () => {
  // A fountain is used from its own tile (its reach is `on`), so the walk is x - 1 steps from x = 1.
  it.each([
    [false, 9, true],
    [false, 10, false],
    [true, 10, true],
    [true, 31, true],
    [true, 32, false],
  ] as const)('habit %s, fountain at x = %i: walks %s', (hunter, x, walks) => {
    const { state, hero } = setup({ fountain: x, hunter });
    expect(seeks(state, hero)).toBe(walks);
  });

  it('walks there, drinks, and counts it for the bounty, saying why', () => {
    const { state, hero } = setup({ fountain: 8 });
    expect(choose(state, hero)?.detail).toBe('Go after a bounty: heading for a fountain, 7 turns away (bounty: Water samples)');
    const events: SimEvent[] = [];
    for (let i = 0; i < 8 && objective(state).current === 0; i++) events.push(...step(state, []));
    expect(objective(state).current).toBe(1);
    expect(ofType(events, 'encounterUsed')).toHaveLength(1);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('credits the habit in the trace', () => {
    const { state, hero } = setup({ fountain: 20, hunter: true });
    expect(choose(state, hero)?.detail).toBe('Bounty hunter: heading for a fountain, 19 turns away (bounty: Water samples)');
  });

  it('does nothing without the bounty, or once it is done', () => {
    const none = setup({ fountain: 6, hunter: true, bounties: [] });
    expect(seeks(none.state, none.hero)).toBe(false);
    const done = setup({ fountain: 6, hunter: true });
    objective(done.state).status = 'complete';
    expect(seeks(done.state, done.hero)).toBe(false);
  });

  it('skips a fountain the bounty has already counted', () => {
    const { state, hero } = setup({ fountain: 6, hunter: true });
    objective(state).seen = [fountainOf(state).id];
    expect(seeks(state, hero)).toBe(false);
  });

  it('skips a fountain last tasted harmful', () => {
    const { state, hero } = setup({ fountain: 6, hunter: true });
    const bane = DRAUGHTS.all().find((d) => isHarmfulDraught(d.id))?.id as string;
    state.domains.floors.observedFountains[fountainOf(state).id] = bane;
    expect(seeks(state, hero)).toBe(false);
  });

  it('reads no fountain the party hasn’t seen', () => {
    const { state, hero } = setup({ hunter: true });
    const bare = choose(state, hero);
    // The same floor with a fountain on it that nobody has seen.
    const unseen = createRun({ ...state.config, floorText: corridor(30) }, 7);
    const other = getEntity(unseen, unseen.party[0] as EntityId) as AiActor;
    const memory = getMemory(unseen, 'd1').terrain.cells;
    getFloor(unseen, 'd1').terrain.cells.forEach((t, i) => (memory[i] = t + 1));
    expect(fountainOf(unseen)).toBeDefined();
    expect(choose(unseen, other)).toEqual(bare);
  });
});

describe('kill targets', () => {
  it.each([
    [31, true],
    [32, false],
  ] as const)('walks a Bounty hunter to a sleeper at x = %i: %s (30 steps)', (x, walks) => {
    const { state, hero } = setup({ bounties: [RATS], hunter: true });
    monster(state, x);
    expect(seeks(state, hero)).toBe(walks);
  });

  it.each([
    [13, 'act.ambush'],
    [14, undefined],
  ] as const)('without the habit strikes a sleeper at x = %i only within 12 tiles', (x, action) => {
    const { state, hero } = setup({ bounties: [RATS] });
    monster(state, x);
    const choice = choose(state, hero);
    expect(choice?.action === 'act.ambush' || choice?.action === 'act.seek_bounty' ? choice.action : undefined).toBe(action);
    if (action !== undefined) expect(choice?.detail).toContain('(bounty: Rats in the stores)');
  });

  it('walks a Bounty hunter, and nobody else, to an awake target in sight', () => {
    for (const hunter of [true, false]) {
      const { state, hero } = setup({ bounties: [RATS], hunter });
      monster(state, 6, false);
      expect(seeks(state, hero), `${hunter}`).toBe(hunter);
      if (hunter) expect(choose(state, hero)?.detail).toContain('(bounty: Rats in the stores)');
    }
  });

  it('leaves an awake target it saw but can’t see now', () => {
    const { state, hero } = setup({ bounties: [RATS], hunter: true });
    monster(state, 25, false);
    expect(seeks(state, hero)).toBe(false);
  });

  it('ignores a monster no bounty wants', () => {
    const { state, hero } = setup({ bounties: [RATS], hunter: true });
    monster(state, 20, true, HOUND);
    expect(seeks(state, hero)).toBe(false);
  });

  it('reads no monster the party hasn’t seen', () => {
    const { state, hero } = setup({ bounties: [RATS], hunter: true });
    const bare = choose(state, hero);
    const m = monster(state, 20);
    (m.monster as { sighted?: boolean }).sighted = false;
    for (const x of [20, 28, 40]) {
      moveEntity(state, m.id, 'd1', { x, y: 1 });
      expect(choose(state, hero)).toEqual(bare);
    }
  });

  it('with an enemy in sight makes no other detour', () => {
    const { state, hero } = setup({ fountain: 8, bounties: [WATER, RATS], hunter: true, config: { bountySlots: 2 } as Partial<RunConfig> });
    monster(state, 20);
    monster(state, 6, false, HOUND);
    expect(seeks(state, hero)).toBe(false);
  });

  // Seen in play: a moss tender at the edge of sight switched the walk off and on with every step.
  it('walks on with only a harmless monster in sight', () => {
    const { state, hero } = setup({ fountain: 8, hunter: true });
    monster(state, 6, false, 'monster.moss_tender');
    expect(seeks(state, hero)).toBe(true);
  });

  it.each([
    [5, false],
    [6, true],
  ] as const)('a threat seen %i turns ago and now out of sight: walks %s', (ago, walks) => {
    const { state, hero } = setup({ fountain: 8, hunter: true });
    state.turn += 10;
    hero.ai.memory.threats = [{ id: 999 as EntityId, name: 'the slate hound', floor: 'd1', pos: { x: 40, y: 1 }, seen: state.turn - ago }];
    expect(seeks(state, hero)).toBe(walks);
  });

  it('tries bounties in the order taken', () => {
    const names = (bounties: string[]) => {
      const { state, hero } = setup({ fountain: 8, bounties, hunter: true });
      monster(state, 20);
      return choose(state, hero)?.detail ?? '';
    };
    expect(names([WATER, RATS])).toContain('(bounty: Water samples)');
    expect(names([RATS, WATER])).toContain('(bounty: Rats in the stores)');
  });
});

/** An open hall, so allies can stand beside each other, with a fountain at (26, 1) if asked. */
function hall(fountain: boolean): string[] {
  const open = `#${'.'.repeat(WIDTH - 2)}#`;
  const top = `#@${'.'.repeat(WIDTH - 3)}#`.split('');
  if (fountain) top[26] = '{';
  return ['#'.repeat(WIDTH), top.join(''), open, open, '#'.repeat(WIDTH)];
}

interface Member {
  classId?: string;
  tactics?: Record<string, unknown>;
  abilities?: string[];
  at: { x: number; y: number };
}

/** A party of Bounty hunters (unless a member says otherwise) in the hall, which the party knows. */
function party(members: Member[], bounties: string[], fountain = false, config: Partial<RunConfig> = {}) {
  const state = createRun(
    {
      party: members.map((m, i) => ({
        name: `M${i}`,
        classId: m.classId ?? 'class.vanguard',
        raceId: 'race.human',
        tactics: { habits: [HUNTER], ...m.tactics },
      })),
      floorText: hall(fountain),
      depth: 1,
      monsters: false,
      habitSlots: 1,
      contracts: [],
      bounties,
      ...config,
    },
    7,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const actors = state.party.map((id) => getEntity(state, id) as AiActor);
  if (fountain) {
    moveEntity(state, (actors[0] as AiActor).id, 'd1', { x: 23, y: 2 });
    step(state, [], { decide: waitDecide });
  }
  members.forEach((m, i) => {
    const actor = actors[i] as AiActor;
    moveEntity(state, actor.id, 'd1', m.at);
    if (m.abilities !== undefined) (actor.adventurer as NonNullable<AiActor['adventurer']>).abilities = m.abilities;
  });
  return { state, actors };
}

/** A sturdy awake hound the party has seen. */
function hound(state: RunState, x: number, y: number): ActorEntity {
  const m = spawnMonster(state, HOUND, 'd1', { x, y }) as ActorEntity;
  (m.monster as NonNullable<ActorEntity['monster']>).sighted = true;
  m.actor.hp = 900;
  return m;
}

const HOUNDS = 'bounty.delve_slate_hounds';

describe('the habit gives way to what the adventurer is there for', () => {
  const tank: Member = { at: { x: 11, y: 2 } };
  const healer: Member = { classId: 'class.lorekeeper', tactics: { role: 'tactic.healer', range: 'tactic.back_line' }, abilities: ['ability.mend'], at: { x: 7, y: 2 } };

  it('a Healer mends a badly hurt ally instead of walking to the target', () => {
    // Front line, so only the heal holds it back and not a distance to keep.
    const { state, actors } = party([tank, { ...healer, tactics: { role: 'tactic.healer', range: 'tactic.front_line' } }], [HOUNDS]);
    hound(state, 12, 2);
    (actors[0] as AiActor).actor.hp = 5;
    expect(choose(state, actors[1] as AiActor)?.action).toBe('act.tend_ally');
  });

  it('nor leaves them for a fountain when all is calm', () => {
    const { state, actors } = party([{ at: { x: 2, y: 2 } }, { ...healer, at: { x: 4, y: 2 } }], [WATER], true);
    const full = (actors[0] as AiActor).actor.hp;
    (actors[0] as AiActor).actor.hp = 5;
    expect(choose(state, actors[1] as AiActor)?.action).toBe('act.tend_ally');
    // With nobody to mend, the same Healer does walk: an ability that wouldn't fire holds nothing up.
    (actors[0] as AiActor).actor.hp = full;
    expect(seeks(state, actors[1] as AiActor)).toBe(true);
  });

  it('an archer with the target in range shoots it instead of walking into melee', () => {
    const { state, actors } = party([{ classId: 'class.outrider', tactics: { range: 'tactic.back_line' }, at: { x: 1, y: 1 } }, { at: { x: 1, y: 3 } }], [HOUNDS]);
    hound(state, 6, 1);
    expect(choose(state, actors[0] as AiActor)?.action).toBe('act.shoot');
  });

  it.each(['tactic.keep_away', 'tactic.back_line', 'tactic.close_support'])('%s holds its distance behind the ally at the front', (range) => {
    const { state, actors } = party([tank, { tactics: { role: 'tactic.damage', range }, at: { x: 6, y: 2 } }], [HOUNDS]);
    hound(state, 12, 2);
    expect(choose(state, actors[1] as AiActor)?.action).toBe('act.hold_range');
  });

  it('a Keep away fighter never steps back toward the target it is keeping away from', () => {
    const { state, actors } = party([tank, { tactics: { range: 'tactic.keep_away' }, at: { x: 8, y: 2 } }], [HOUNDS]);
    hound(state, 12, 2);
    const fired: string[] = [];
    for (let i = 0; i < 12; i++) {
      (actors[0] as AiActor).actor.hp = 30;
      for (const e of step(state, [])) if (e.type === 'ruleFired' && e.actor === actors[1]?.id) fired.push(e.action);
    }
    expect(fired).toContain('act.hold_range');
    expect(fired).not.toContain('act.seek_bounty');
  });

  it('makes no detour while rallying', () => {
    const { state, actors } = party([{ at: { x: 1, y: 1 } }], [WATER], true, { tactics: { formation: 'tactic.rally' } });
    const hero = actors[0] as AiActor;
    expect(seeks(state, hero)).toBe(true);
    hero.ai.memory.rally = { done: [], hp: {}, boss: 999 as EntityId, since: state.turn, point: { x: 1, y: 1 } };
    expect(seeks(state, hero)).toBe(false);
  });
});

describe('whoever keeps back does not walk into the fight', () => {
  const AVOIDS = 'tactic.avoids_combat';

  /** A Tank without the habit trades blows with a slate hound while the member under test acts for 30 turns. */
  function watch(tactics: Record<string, unknown>, habits: string[], classId = 'class.vanguard') {
    const { state, actors } = party(
      [
        { tactics: { role: 'tactic.tank', habits: [] }, at: { x: 11, y: 2 } },
        { classId, tactics: { ...tactics, habits }, at: { x: 7, y: 2 } },
      ],
      [HOUNDS],
      false,
      { habitSlots: 2 },
    );
    const [front, subject] = actors as [AiActor, AiActor];
    const foe = hound(state, 12, 2);
    const full = front.actor.hp;
    const path: string[] = [];
    const fired: string[] = [];
    for (let i = 0; i < 30; i++) {
      front.actor.hp = Math.floor(full * 0.8);
      foe.actor.hp = 900;
      for (const e of step(state, [])) if (e.type === 'ruleFired' && e.actor === subject.id) fired.push(e.action);
      path.push(`${subject.pos.x},${subject.pos.y}`);
    }
    return { path, fired };
  }

  it.each([
    ['Keep away', { role: 'tactic.damage', range: 'tactic.keep_away' }, [HUNTER], 'class.vanguard'],
    ['Back line', { role: 'tactic.damage', range: 'tactic.back_line' }, [HUNTER], 'class.vanguard'],
    ['Close support', { role: 'tactic.damage', range: 'tactic.close_support' }, [HUNTER], 'class.vanguard'],
    ['Avoids combat, picked first', { role: 'tactic.damage' }, [AVOIDS, HUNTER], 'class.vanguard'],
    ['Avoids combat, picked second', { role: 'tactic.damage' }, [HUNTER, AVOIDS], 'class.vanguard'],
    ['a Healer on Front line', { role: 'tactic.healer', range: 'tactic.front_line' }, [HUNTER], 'class.lorekeeper'],
    ['a Scout', { role: 'tactic.scout', range: 'tactic.front_line' }, [HUNTER], 'class.vanguard'],
  ] as const)('%s plays as it would without the habit', (_, tactics, habits, classId) => {
    const hunting = watch(tactics, [...habits], classId);
    const without = watch(
      tactics,
      habits.filter((h) => h !== HUNTER),
      classId,
    );
    expect(hunting.fired).not.toContain('act.seek_bounty');
    expect(hunting.path).toEqual(without.path);
    // Never there, back and there again.
    const { path } = hunting;
    const flips = path.filter((p, i) => i >= 3 && p !== path[i - 1] && p === path[i - 2] && path[i - 1] === path[i - 3]);
    expect(flips).toEqual([]);
  });

  it('a Front line fighter with the habit still walks up to the awake target', () => {
    expect(watch({ role: 'tactic.damage', range: 'tactic.front_line' }, [HUNTER]).fired).toContain('act.seek_bounty');
  });

  it('with Avoids combat there is no walk to a sleeper either, and fountains still count', () => {
    const { state, hero } = setup({ bounties: [HOUNDS], config: { habitSlots: 2 }, hunter: true });
    monster(state, 20, true, HOUND);
    expect(seeks(state, hero)).toBe(true);
    const avoiding = party([{ tactics: { habits: [HUNTER, AVOIDS] }, at: { x: 1, y: 1 } }], [HOUNDS], false, { habitSlots: 2 });
    monster(avoiding.state, 20, true, HOUND);
    expect(seeks(avoiding.state, avoiding.actors[0] as AiActor)).toBe(false);
    const water = party([{ tactics: { habits: [HUNTER, AVOIDS] }, at: { x: 2, y: 2 } }], [WATER], true, { habitSlots: 2 });
    expect(seeks(water.state, water.actors[0] as AiActor)).toBe(true);
  });

  // With nothing about that can hurt, standing back is no reason to leave a target alone.
  it.each(['tactic.keep_away', 'tactic.scout'])('%s walks straight to a harmless target, without doubling back', (pick) => {
    const tactics = pick === 'tactic.scout' ? { role: pick } : { range: pick };
    const { state, actors } = party([{ tactics: { ...tactics, habits: [HUNTER] }, at: { x: 1, y: 1 } }], [HOUNDS]);
    const spec = objective(state).spec as unknown as { match: { victimDef: string } };
    spec.match = { ...spec.match, victimDef: 'monster.moss_tender' };
    const tender = monster(state, 7, false, 'monster.moss_tender');
    // Stood still, so that the walk has one place to go.
    (tender as AiActor).ai.rules = [];
    const hero = actors[0] as AiActor;
    const columns: number[] = [];
    for (let i = 0; i < 20; i++) {
      tender.actor.hp = 900;
      step(state, []);
      columns.push(hero.pos.x);
    }
    expect(columns).toEqual([...columns].sort((a, b) => a - b));
    expect(Math.max(Math.abs(hero.pos.x - 7), Math.abs(hero.pos.y - 1))).toBe(1);
  });
});

describe('a sleeping monster is no enemy about', () => {
  /** A position pattern of there, back, there and back again. */
  const flips = (path: string[]) => path.filter((p, i) => i >= 3 && p !== path[i - 1] && p === path[i - 2] && path[i - 1] === path[i - 3]);

  /** A sleeping hound a bounty wants, at column `x` of the first row. */
  const sleeper = (state: RunState, x: number) => {
    const m = monster(state, x, true, HOUND);
    m.actor.hp = 900;
    return m;
  };

  /** Steps the party, recording where `actor` stands and what it does. */
  function follow(state: RunState, actor: AiActor, turns: number, until: (events: SimEvent[]) => boolean = () => false) {
    const path: string[] = [];
    const fired: string[] = [];
    for (let i = 0; i < turns; i++) {
      const events = step(state, []);
      for (const e of events) if (e.type === 'ruleFired' && e.actor === actor.id) fired.push(e.action);
      path.push(`${actor.pos.x},${actor.pos.y}`);
      if (until(events)) break;
    }
    return { path, fired };
  }

  const PICKS = [
    ['Keep away', { range: 'tactic.keep_away' }, 'class.vanguard'],
    ['Back line', { range: 'tactic.back_line' }, 'class.vanguard'],
    ['Close support', { range: 'tactic.close_support' }, 'class.vanguard'],
    ['Healer', { role: 'tactic.healer' }, 'class.lorekeeper'],
    ['Scout', { role: 'tactic.scout' }, 'class.vanguard'],
  ] as const;

  it.each(PICKS)('%s walks all the way to a lone one, past where it comes into view, and strikes it', (_, tactics, classId) => {
    const { state, actors } = party([{ classId, tactics: { ...tactics, habits: [HUNTER] }, at: { x: 1, y: 1 } }], [HOUNDS]);
    const hero = actors[0] as AiActor;
    const target = sleeper(state, 26);
    let struck = false;
    const { path, fired } = follow(state, hero, 60, (events) => (struck = events.some((e) => e.type === 'ambushStrike')));
    expect(struck).toBe(true);
    expect(path.length).toBeGreaterThan(20);
    expect(flips(path)).toEqual([]);
    // Every decision up to the last step beside it is the walk's.
    expect(fired.slice(0, 23).every((a) => a === 'act.seek_bounty')).toBe(true);
    expect(target.actor.hp).toBeLessThan(900);
  });

  it('gives a Front line fighter no walk to one while an awake enemy is in sight', () => {
    const { state, actors } = party([{ at: { x: 1, y: 1 } }], [HOUNDS]);
    const hero = actors[0] as AiActor;
    sleeper(state, 6);
    expect(seeks(state, hero)).toBe(true);
    // Awake, and no bounty wants it.
    monster(state, 5, false, 'monster.gloam_rat');
    expect(seeks(state, hero)).toBe(false);
  });

  it('puts no drink off, in sight or just out of it', () => {
    const { state, hero } = setup({ fountain: 8 });
    const m = monster(state, 6, true, HOUND);
    step(state, [], { decide: waitDecide });
    expect(seeks(state, hero)).toBe(true);
    moveEntity(state, m.id, 'd1', { x: 40, y: 1 });
    expect(hero.ai.memory.threats).toEqual([]);
    expect(seeks(state, hero)).toBe(true);
    // Awake, the same hound does hold it back.
    moveEntity(state, m.id, 'd1', { x: 6, y: 1 });
    delete (m.monster as NonNullable<ActorEntity['monster']>).asleep;
    expect(seeks(state, hero)).toBe(false);
  });

  it.each(PICKS)('stops a %s when it wakes on the way, with no back and forth', (_, tactics, classId) => {
    const { state, actors } = party([{ classId, tactics: { ...tactics, habits: [HUNTER] }, at: { x: 1, y: 1 } }], [HOUNDS]);
    const hero = actors[0] as AiActor;
    const target = sleeper(state, 26);
    target.ai = { ...(target.ai as NonNullable<ActorEntity['ai']>), rules: [] };
    const before = follow(state, hero, 21);
    expect(before.fired.at(-1)).toBe('act.seek_bounty');
    delete (target.monster as NonNullable<ActorEntity['monster']>).asleep;
    const after = follow(state, hero, 30);
    expect(after.fired).not.toContain('act.seek_bounty');
    expect(flips(after.path)).toEqual([]);
  });
});

describe('an opened bonus section', () => {
  const open = (state: RunState) => {
    (getFloor(state, 'd1') as unknown as { section: unknown }).section = { section: 'section.treasure_vault', area: { x: 5, y: 0, w: WIDTH - 5, h: 3 }, gate: { x: 4, y: 1 }, tunnel: [] };
  };

  it.each([
    ['awake', 7, false],
    ['asleep', 20, true],
  ] as const)('holds no kill target outside a visit: %s at x = %i', (_, x, asleep) => {
    const { state, hero } = setup({ bounties: [HOUNDS], hunter: true });
    monster(state, x, asleep, HOUND);
    expect(seeks(state, hero)).toBe(true);
    open(state);
    expect(seeks(state, hero)).toBe(false);
  });
});

describe('the limits', () => {
  const ready = () => setup({ fountain: 8, hunter: true });
  const LIMITS: Record<string, (state: RunState, hero: AiActor) => void> = {
    fleeing: (state, hero) => (hero.ai.memory.fleeing = { since: state.turn, lastSeen: state.turn, held: 0 }),
    'below half HP': (_, hero) => (hero.actor.hp = 1),
    overloaded: (_, hero) => (hero.inventory = { items: [{ def: 'item.mending_draught', qty: 999 }] } as never),
    'heading home': (state) => (state.domains.run.leaving = { turn: state.turn, reason: 'order', by: null } as never),
    'past the floor’s turn limit': (state) => (state.turn += 100_000),
    // A harmless one, so that only being next to it can stop the walk.
    'next to an enemy': (state) => void spawnMonster(state, 'monster.moss_tender', 'd1', { x: 2, y: 1 }),
    'resting after flights': (state, hero) => {
      hero.actor.hp = Math.ceil(hero.actor.hp * 0.55);
      hero.ai.memory.fleeCycle = { episodes: 3, last: state.turn, restUntil: state.turn + 50 } as never;
    },
  };

  it('drinks with none of them', () => {
    const { state, hero } = ready();
    expect(seeks(state, hero)).toBe(true);
  });

  it.each(Object.keys(LIMITS))('makes no detour while %s', (name) => {
    const { state, hero } = ready();
    LIMITS[name]?.(state, hero);
    expect(seeks(state, hero)).toBe(false);
  });

  it('still walks at exactly half HP, and not just under it', () => {
    const { state, hero } = ready();
    const max = hero.actor.hp;
    hero.actor.hp = Math.ceil(max / 2);
    expect(seeks(state, hero)).toBe(true);
    hero.actor.hp = Math.floor((max - 1) / 2);
    expect(seeks(state, hero)).toBe(false);
  });
});

describe('contracts come first', () => {
  const relic = (CONTRACTS.get('contract.recover_relic').objective as { item: string }).item;

  it.each([false, true])('once the contract is done, no fountain delays the way home (habit %s)', (hunter) => {
    const { state, hero } = setup({ fountain: 8, hunter, config: { contracts: ['contract.recover_relic'] } });
    expect(seeks(state, hero)).toBe(true);
    hero.inventory = { items: [{ def: relic, qty: 1 }] } as never;
    step(state, [], { decide: waitDecide });
    expect(state.domains.quests.contracts[0]?.complete).toBe(true);
    expect(state.domains.run.leaving).toBeNull();
    expect(seeks(state, hero)).toBe(false);
  });

  it.each([false, true])('a seen relic beats a fountain (habit %s)', (hunter) => {
    const { state, hero } = setup({ fountain: 8, hunter, config: { contracts: ['contract.recover_relic'] } });
    placeItem(state, 'd1', { x: 20, y: 1 }, { def: relic, qty: 1 });
    see(state, hero, 17);
    expect(choose(state, hero)?.action).toBe('act.recover_contract_item');
  });

  it.each([false, true])('a seen slay foe beats a fountain (habit %s)', (hunter) => {
    const contract = 'contract.slay_morrowless';
    const { state, hero } = setup({ fountain: 8, hunter, config: { contracts: [contract] } });
    const foe = CONTRACTS.get(contract).foe?.monster as string;
    const target = monster(state, 30, true, foe);
    (target.monster as NonNullable<ActorEntity['monster']>).post = { x: 30, y: 1 };
    expect(choose(state, hero)?.action).toBe('act.hunt_contract_foe');
  });
});

// The baseline's ambush reaches 12 tiles, so a sleeper inside that must not get past the limits.
describe('a sleeper only a bounty wants is held to the bounty limits', () => {
  const RELIC = 'contract.recover_relic';
  const relic = (CONTRACTS.get(RELIC).objective as { item: string }).item;

  /** The corridor with the stairs up, the party's way out, at x = 1. */
  const floorText = corridor().map((row) => row.replace('#@.', '#<@'));

  /** A Vanguard at x = 8, the way out at x = 1 and a sleeping hound at x = 13. */
  function camp({ habits = [] as string[], contracts = [] as string[], bounties = [HOUNDS] } = {}) {
    const { state, hero } = setup({ bounties, config: { floorText, contracts, habitSlots: 2, party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', tactics: { habits } }] } });
    moveEntity(state, hero.id, 'd1', { x: 8, y: 1 });
    const sleeper = monster(state, 13, true, HOUND);
    return { state, hero, sleeper };
  }

  /** The relic on the floor at x = 5, seen. */
  function showRelic(state: RunState, hero: ActorEntity): void {
    placeItem(state, 'd1', { x: 5, y: 1 }, { def: relic, qty: 1 });
    step(state, [], { decide: waitDecide });
    expect(hero.pos).toEqual({ x: 8, y: 1 });
  }

  const HABITS = [
    ['no habit', []],
    ['Bounty hunter', [HUNTER]],
  ] as const;

  it.each(HABITS)('a calm party still strikes it (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits] });
    expect(choose(state, hero)?.action).toBe(habits.length === 0 ? 'act.ambush' : 'act.seek_bounty');
    expect(choose(state, hero)?.request).toEqual({ id: 'move', dir: { x: 1, y: 0 } });
  });

  it.each(HABITS)('a relic in sight comes first (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits], contracts: [RELIC] });
    showRelic(state, hero);
    expect(choose(state, hero)?.action).toBe('act.recover_contract_item');
  });

  it.each(HABITS)('the way home comes first once the relic is carried (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits], contracts: [RELIC] });
    hero.inventory = { items: [{ def: relic, qty: 1 }] } as never;
    step(state, [], { decide: waitDecide });
    expect(state.domains.quests.contracts[0]?.complete).toBe(true);
    expect(choose(state, hero)?.action).toBe('act.retreat_run');
  });

  it.each(HABITS)('the way home comes first when ordered (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits] });
    state.domains.run.leaving = { turn: state.turn, reason: 'order', by: null } as never;
    expect(choose(state, hero)?.action).toBe('act.retreat_run');
  });

  it.each(HABITS)('is left below half HP (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits] });
    hero.actor.hp = Math.ceil(hero.actor.hp * 0.4);
    const bare = camp({ habits: [...habits], bounties: [] });
    bare.hero.actor.hp = hero.actor.hp;
    expect(choose(state, hero)?.action).toBe(choose(bare.state, bare.hero)?.action);
    expect(choose(state, hero)?.action).not.toBe('act.ambush');
  });

  it.each([
    ['Avoids combat', ['tactic.avoids_combat']],
    ['Avoids combat and Bounty hunter', ['tactic.avoids_combat', HUNTER]],
  ] as const)('is never struck with %s', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits] });
    const bare = camp({ habits: [...habits], bounties: [] });
    expect(choose(state, hero)).toEqual(choose(bare.state, bare.hero));
    expect(choose(state, hero)?.action).not.toBe('act.ambush');
  });

  it.each(HABITS)('is left while an awake enemy was seen a moment ago (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits] });
    const gone = monster(state, 40, false, HOUND);
    hero.ai.memory.threats = [{ id: gone.id, name: 'the slate hound', floor: 'd1', pos: { x: 14, y: 1 }, seen: state.turn }];
    expect(['act.ambush', 'act.seek_bounty']).not.toContain(choose(state, hero)?.action);
  });

  it.each(HABITS)('is left by one resting after flights (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits] });
    hero.actor.hp = Math.ceil(hero.actor.hp * 0.55);
    hero.ai.memory.fleeCycle = { episodes: 3, last: state.turn, restUntil: state.turn + 50 } as never;
    expect(choose(state, hero)?.action).toBe('act.rest');
  });

  it('leaves an ally to be healed first', () => {
    const { state, actors } = party(
      [
        { tactics: { habits: [] }, at: { x: 3, y: 2 } },
        { classId: 'class.lorekeeper', tactics: { habits: [], role: 'tactic.healer', range: 'tactic.front_line' }, abilities: ['ability.mend'], at: { x: 4, y: 2 } },
      ],
      [HOUNDS],
    );
    const healer = actors[1] as AiActor;
    monster(state, 9, true, HOUND);
    expect(choose(state, healer)?.action).toBe('act.ambush');
    (actors[0] as AiActor).actor.hp = 5;
    expect(choose(state, healer)?.action).toBe('act.tend_ally');
  });

  it.each(HABITS)('is left in an opened bonus section (%s)', (_, habits) => {
    const { state, hero } = camp({ habits: [...habits] });
    (getFloor(state, 'd1') as unknown as { section: unknown }).section = { section: 'section.treasure_vault', area: { x: 10, y: 0, w: WIDTH - 10, h: 3 }, gate: { x: 9, y: 1 }, tunnel: [] };
    expect(['act.ambush', 'act.seek_bounty']).not.toContain(choose(state, hero)?.action);
  });

  it('is still struck by an Ambusher in the relic case, and for a contract', () => {
    const ambusher = camp({ habits: ['tactic.ambusher'], contracts: [RELIC] });
    showRelic(ambusher.state, ambusher.hero);
    expect(choose(ambusher.state, ambusher.hero)?.action).toBe('act.ambush');

    const slay = camp({ contracts: [RELIC] });
    slay.state.domains.quests.objectives.push({
      key: 'contract:contract.test',
      owner: { kind: 'contract', id: 'contract.test' },
      spec: { kind: 'count', event: 'killed', match: { victimDef: HOUND }, count: 1 },
      counter: 0,
      current: 0,
      target: 1,
      status: 'active',
    });
    showRelic(slay.state, slay.hero);
    expect(choose(slay.state, slay.hero)?.action).toBe('act.ambush');
  });

  it('passes over one for a farther sleeper an Ambusher or a contract wants', () => {
    const { state, hero } = camp({ contracts: [RELIC] });
    monster(state, 18, true, RAT);
    state.domains.quests.objectives.push({
      key: 'contract:contract.test',
      owner: { kind: 'contract', id: 'contract.test' },
      spec: { kind: 'count', event: 'killed', match: { victimDef: RAT }, count: 1 },
      counter: 0,
      current: 0,
      target: 1,
      status: 'active',
    });
    // The hound is nearer; below half HP only the contract’s rat is left.
    expect(choose(state, hero)?.detail).toContain('slate hound');
    hero.actor.hp = Math.ceil(hero.actor.hp * 0.45);
    const choice = choose(state, hero);
    expect(choice?.action).toBe('act.ambush');
    expect(choice?.detail).toContain('gloam rat');
  });
});

describe('the trace names who wants it', () => {
  const SLAY = 'contract.slay_morrowless';
  const RELIC = 'contract.recover_relic';
  const foe = (CONTRACTS.get(SLAY) as unknown as { foe: { monster: string } }).foe.monster;
  const relic = (CONTRACTS.get(RELIC).objective as { item: string }).item;

  /** A second objective on `monster`, as a bounty or an unknown quest would leave it. */
  function wants(state: RunState, kind: 'bounty' | 'contract', id: string, monster: string): void {
    state.domains.quests.objectives.push({
      key: `${kind}:${id}`,
      owner: { kind, id },
      spec: { kind: 'count', event: 'killed', match: { victimDef: monster }, count: 1 },
      counter: 0,
      current: 0,
      target: 1,
      status: 'active',
    });
  }

  function sleeping() {
    const { state, hero } = setup({ bounties: [], config: { contracts: [SLAY] } });
    const m = spawnMonster(state, foe, 'd1', { x: 9, y: 1 }, undefined, { asleep: true }) as ActorEntity;
    const part = m.monster as NonNullable<ActorEntity['monster']>;
    part.sighted = true;
    part.post = { x: 9, y: 1 };
    return { state, hero };
  }

  it('names the contract behind a strike on a sleeper', () => {
    const { state, hero } = sleeping();
    const choice = choose(state, hero);
    expect(choice?.action).toBe('act.ambush');
    expect(choice?.detail).toContain(`(contract: ${CONTRACTS.get(SLAY).name})`);
    expect(choice?.detail).not.toContain('(bounty:');
  });

  it('names the contract first and then a bounty on the same monster', () => {
    const { state, hero } = sleeping();
    wants(state, 'bounty', RATS, foe);
    expect(choose(state, hero)?.detail).toContain(`(contract: ${CONTRACTS.get(SLAY).name}) (bounty: Rats in the stores)`);
  });

  it('leaves out an id that isn’t registered', () => {
    const { state, hero } = setup({ bounties: [] });
    monster(state, 9);
    wants(state, 'contract', 'contract.test', RAT);
    wants(state, 'bounty', 'bounty.test', RAT);
    const choice = choose(state, hero);
    expect(choice?.action).toBe('act.ambush');
    expect(choice?.detail).not.toMatch(/\((contract|bounty):/);
  });

  it('names the contract behind the walk to its item and the pickup', () => {
    const { state, hero } = setup({ bounties: [], config: { contracts: [RELIC] } });
    placeItem(state, 'd1', { x: 8, y: 1 }, { def: relic, qty: 1 });
    see(state, hero, 6);
    const walk = choose(state, hero);
    expect(walk?.action).toBe('act.recover_contract_item');
    expect(walk?.detail).toContain(` away (contract: ${CONTRACTS.get(RELIC).name})`);
    moveEntity(state, hero.id, 'd1', { x: 8, y: 1 });
    expect(choose(state, hero)?.detail).toContain(`(contract: ${CONTRACTS.get(RELIC).name})`);
  });

  describe('with two contract items known', () => {
    const [ANVIL, LAMPS] = ['contract.cold_anvil', 'contract.lamp_count'] as const;
    const itemOf = (id: string) => (CONTRACTS.get(id).objective as { item: string }).item;
    const wantedFor = (id: string) => `the ${ITEMS.get(itemOf(id)).name}, `;

    /** The hero at x = 21, having seen an item of each contract where `at` puts it. */
    function two(at: readonly (readonly [string, number])[]) {
      const { state, hero } = setup({ bounties: [], config: { contracts: [ANVIL, LAMPS] } });
      for (const [id, x] of at) {
        moveEntity(state, hero.id, 'd1', { x: x - 2, y: 1 });
        placeItem(state, 'd1', { x, y: 1 }, { def: itemOf(id), qty: 1 });
        step(state, [], { decide: waitDecide });
      }
      moveEntity(state, hero.id, 'd1', { x: 21, y: 1 });
      return { state, hero };
    }

    /** The walk, and the contract whose item lies the way the step goes. */
    function walk(state: RunState, hero: AiActor, east: string, west: string) {
      const choice = choose(state, hero);
      expect(choice?.action).toBe('act.recover_contract_item');
      const toward = (choice?.request as { dir: { x: number } }).dir.x > 0 ? east : west;
      return { choice, toward };
    }

    it('names the one it walks to, not the one listed first', () => {
      const { state, hero } = two([[ANVIL, 15], [LAMPS, 22]]);
      const { choice, toward } = walk(state, hero, LAMPS, ANVIL);
      expect(toward).toBe(LAMPS);
      expect(choice?.detail).toContain(wantedFor(LAMPS));
      expect(choice?.detail).toContain(`(contract: ${CONTRACTS.get(LAMPS).name})`);
    });

    it.each([
      [ANVIL, LAMPS],
      [LAMPS, ANVIL],
    ])('names the one its step heads for when both cost the same (%s west)', (west, east) => {
      const { state, hero } = two([[west, 15], [east, 27]]);
      const { choice, toward } = walk(state, hero, east, west);
      expect(choice?.detail).toContain(wantedFor(toward));
      expect(choice?.detail).toContain(`(contract: ${CONTRACTS.get(toward).name})`);
    });

    it('names the one a pickup takes where both lie on a tile', () => {
      const { state, hero } = two([[LAMPS, 25], [ANVIL, 25]]);
      expect(choose(state, hero)?.detail).toContain(wantedFor(LAMPS));
      moveEntity(state, hero.id, 'd1', { x: 25, y: 1 });
      expect(choose(state, hero)?.detail).toContain(`picking up the ${ITEMS.get(itemOf(LAMPS)).name} (contract:`);
    });
  });
});

describe('a route bounty at a fork', () => {
  const WARREN_TYPES: [string, string] = ['route.quiet', 'route.laden'];
  const LAMPS = 'bounty.delve_galleries';
  const LADEN = 'bounty.delve_laden';
  const fork = (extra: Partial<RunConfig>, stance = 'tactic.steady') => start(handBuilt({ tactics: { stance }, forkRouteTypes: WARREN_TYPES, ...extra }));

  it('outranks the stance when the preference is by stance', () => {
    // Steady takes the usual side, Plunder the Laden Way.
    expect(plannedRoute(fork({ bounties: [LADEN] }), 'd1')).toEqual({ route: 'alternate', reason: 'Bounty: The porter’s tally' });
    expect(plannedRoute(fork({ bounties: [LAMPS] }, 'tactic.plunder'), 'd1')).toEqual({ route: 'usual', reason: 'Bounty: Lamps for the Galleries' });
  });

  it('yields to each route preference the player set', () => {
    for (const routePreference of ['usual', 'alternate', 'route.quiet', 'route.blooded'] as RoutePreference[]) {
      expect(plannedRoute(fork({ bounties: [LADEN], routePreference }), 'd1').reason, routePreference).toMatch(/^Route preference/);
    }
  });

  it('yields to a slay contract', () => {
    const state = fork({ bounties: [LAMPS], forks: { [MIDDLE]: 'stratum.chandlery' }, contracts: ['contract.slay_tallowmere'] });
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'alternate', reason: `Contract: ${CONTRACTS.get('contract.slay_tallowmere').name}` });
  });

  it('yields to your order', () => {
    const state = fork({ bounties: [LADEN] });
    state.dungeon.routeOrders = { d1: 'usual' };
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'usual', reason: 'Your order', ordered: true });
  });

  it('gives way to the first taken when two disagree', () => {
    const two = (bounties: string[]) => plannedRoute(fork({ bounties }), 'd1').reason;
    expect(two([LAMPS, LADEN])).toBe('Bounty: Lamps for the Galleries');
    expect(two([LADEN, LAMPS])).toBe('Bounty: The porter’s tally');
  });

  it('is dropped once finished, and when no side matches', () => {
    const state = fork({ bounties: [LADEN] });
    objective(state).status = 'complete';
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'usual', reason: 'Steady takes the usual stratum' });
    expect(plannedRoute(fork({ bounties: ['bounty.delve_blooded'] }), 'd1').reason).toBe('Steady takes the usual stratum');
  });

  it('keeps to the usual side while the signs are unread', () => {
    const HIDDEN = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'];
    const state = fork({ bounties: [LADEN], floorTexts: [HIDDEN, ...(handBuilt().floorTexts ?? []).slice(1)] });
    expect(plannedRoute(state, 'd1')).toEqual({ route: 'usual' });
    expect(plannedBranch(state, 'd1')).toBe('usual');
  });

  it('takes the party down the bounty’s side', () => {
    const state = fork({ bounties: [LADEN] });
    const events: SimEvent[] = [];
    for (let i = 0; i < 100 && ofType(events, 'routeChosen').length === 0; i++) events.push(...step(state, []));
    expect(state.dungeon.routes).toEqual({ d1: 'alternate' });
  });
});

describe('saves', () => {
  it('index the bounty row after every earlier one, so no saved index moves', () => {
    const rows: string[] = [];
    for (let i = 0; baselineRuleAt(i) !== undefined; i++) rows.push(baselineRuleAt(i)?.action.id as string);
    expect(rows.at(-1)).toBe('act.take_curse');
    expect(rows.at(-2)).toBe('act.seek_bounty');
    expect(rows.at(-3)).toBe('act.take_contract_item');
    expect(rows.slice(0, BASELINE_RULES.length)).toEqual(BASELINE_RULES.map((r) => r.action.id));
  });

  it('load mid-walk and carry on the same', () => {
    const { state } = setup({ fountain: 10 });
    step(state, []);
    const back = deserialize(serialize(state));
    for (let i = 0; i < 5; i++) {
      step(state, []);
      step(back, []);
    }
    expect(stateHash(back)).toBe(stateHash(state));
  });
});
