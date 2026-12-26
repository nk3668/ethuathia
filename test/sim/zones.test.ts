/**
 * ETH-209: Ground zones — content validation, shape/LOS clipping, active-floor ticking and
 * vacated-floor freeze, overlap stacking, tile-targeted abilities, AI awareness (seek helpful,
 * leave hazard, path avoidance, habitYields, §11.6 secrecy), and serialization round-trip.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITY_KIND,
  ABILITY_RUNEWARD_MIRE_RUNE,
  abilityProblems,
  checkTalentNodes,
  defineAbility,
  effectRefs,
  effectSchema,
  FEATURE_GROUND_ZONE,
  MAX_ZONE_RADIUS,
  MAX_ZONE_TURNS,
} from '../../src/content';
import type { AbilityDef, TalentDef } from '../../src/content';
import {
  aiPathGrid,
  applyStatus,
  BASELINE_RULES,
  buildGoalMap,
  canSee,
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  deathPredicate,
  deserialize,
  discoveriesOf,
  getEntity,
  habitYields,
  killerOf,
  MAX_ZONES_PER_FLOOR,
  moveEntity,
  partyVisible,
  perceiveParty,
  performAction,
  removeEntity,
  serialize,
  snapshot,
  sourcesByTag,
  spawnMonster,
  stateHash,
  statValue,
  step,
  stepToward,
  validateAction,
  waitDecide,
  zoneCovers,
  zoneTiles,
} from '../../src/sim';
import { candidatesOf, chooseBest, powerOf } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { affectedAtTile, tileActorPool, tileCandidatesWithAffected, validTileTargets } from '../../src/sim/abilities/targets';
import type { ActorEntity, AiActor, AiCtx, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { evaluateCursor } from '../../src/ui/input/targetEval';
import { logLines } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const ROOM = [
  '###########',
  '#@........#',
  '#.........#',
  '#.........#',
  '#.......>.#',
  '###########',
];

const DOOR_ROOM = [
  '###########',
  '#@..+.....#',
  '#...#.....#',
  '#...#.....#',
  '###########',
];

const TWO_FLOORS = [ROOM, ['###########', '#@........#', '#...<.....#', '###########']];

const HERO_CFG = { name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' };
const ALLY_CFG = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };

const WELLSPRING = defineAbility({
  id: 'ability.test_wellspring',
  name: 'Test Wellspring',
  description: 'Creates a healing spring on a floor tile.',
  hint: 'Creates a healing spring.',
  tags: ['heal', 'area'],
  abilityTags: ['heal', 'area'],
  target: 'tile',
  range: 5,
  radius: 1,
  cooldown: 20,
  mp: 4,
  effects: [
    {
      effect: {
        kind: 'createZone',
        name: 'Healing Spring',
        radius: 1,
        turns: 5,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
    },
  ],
  useWhen: [[{ kind: 'hpBelow', percent: 85, atLeast: 2 }]],
});

const BANNER = defineAbility({
  id: 'ability.test_banner',
  name: 'Test Banner',
  description: 'Plants a rallying banner on a floor tile.',
  hint: 'Plants a banner.',
  tags: ['buff', 'area'],
  abilityTags: ['buff', 'area'],
  target: 'tile',
  range: 5,
  radius: 2,
  cooldown: 30,
  effects: [
    {
      effect: {
        kind: 'createZone',
        name: 'Guild Banner',
        radius: 2,
        turns: 6,
        affects: 'allies',
        effects: [{ kind: 'applyStatus', status: 'status.inspired', turns: 2 }],
      },
    },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }, { kind: 'foesInSight', atLeast: 1 }]],
});

function setup(party: RunConfig['party'] = [HERO_CFG], floorTexts: string[][] = [ROOM], seed = 11) {
  const state = createRun({ party, depth: floorTexts.length, floorTexts, monsters: false }, seed);
  perceiveParty(state);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  return { state, hero };
}

function makeAiCtx(state: RunState, actor: ActorEntity): AiCtx {
  return { state, actor: actor as AiActor };
}

describe('ETH-209 content schemas, refs, tile ability validation & talent checks', () => {
  it('validates createZone schemas, nested status refs, tile abilities, and Deep Spring-style talent mods', () => {
    const valid = effectSchema.safeParse({
      kind: 'createZone',
      name: 'Pyre Ground',
      radius: 1,
      turns: 4,
      affects: 'foes',
      effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 2 }],
    });
    expect(valid.success).toBe(true);

    expect(
      effectSchema.safeParse({
        kind: 'createZone',
        name: 'Too Big',
        radius: MAX_ZONE_RADIUS + 1,
        turns: 4,
        affects: 'foes',
        effects: [{ kind: 'damage', amount: 2 }],
      }).success,
    ).toBe(false);

    expect(
      effectSchema.safeParse({
        kind: 'createZone',
        name: 'Too Long',
        radius: 1,
        turns: MAX_ZONE_TURNS + 1,
        affects: 'foes',
        effects: [{ kind: 'damage', amount: 2 }],
      }).success,
    ).toBe(false);

    const refs = effectRefs('effects', [
      {
        kind: 'createZone',
        name: 'Pyre Ground',
        radius: 1,
        turns: 4,
        affects: 'foes',
        effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 2 }],
      },
    ]);
    expect(refs).toEqual([{ path: 'effects[0].effects[0].status', kind: 'status', id: 'status.burning' }]);
    expect(ABILITY_KIND.refs?.(BANNER)).toEqual([
      { path: 'effects[0].effect.effects[0].status', kind: 'status', id: 'status.inspired' },
    ]);

    expect(abilityProblems(WELLSPRING)).toEqual([]);
    const badTile: AbilityDef = {
      ...WELLSPRING,
      id: 'ability.test_bad_tile',
      range: undefined,
      radius: undefined,
      strike: { weapon: 'melee' },
    };
    const probs = abilityProblems(badTile);
    expect(probs).toContain('tile needs a range');
    expect(probs).toContain('tile needs a radius of 0 or more');
    expect(probs).toContain('a strike needs an enemy target');

    const badRadiusTile: AbilityDef = {
      ...WELLSPRING,
      id: 'ability.test_bad_radius_tile',
      radius: MAX_ZONE_RADIUS + 1,
    };
    const radiusProbs = abilityProblems(badRadiusTile);
    expect(radiusProbs).toContain(`tile radius must be at most ${MAX_ZONE_RADIUS}`);
    expect(radiusProbs.some((p) => p.includes('must match tile ability radius'))).toBe(true);

    const mismatchTile: AbilityDef = {
      ...WELLSPRING,
      id: 'ability.test_mismatch_tile',
      radius: 2,
    };
    expect(abilityProblems(mismatchTile).some((p) => p.includes('createZone radius (1) must match tile ability radius (2)'))).toBe(true);

    const deepSpringTalent: TalentDef = {
      id: 'talent.test_deep_spring',
      name: 'Deep Spring',
      description: 'Wellspring lasts 6 more turns.',
      hint: 'Longer spring.',
      tags: [],
      tree: 'mending',
      row: 3,
      column: 1,
      kind: 'upgrade',
      maxRank: 1,
      requires: [],
      grants: [{ kind: 'abilityMod', abilities: [WELLSPRING.id], effectTurnsAdd: 6 }],
    };
    expect(checkTalentNodes([deepSpringTalent])).toEqual([]);
  });
});

describe('ETH-209 zone shape, duration, freeze, faction targeting, stacking & invariants', () => {
  it('clips zone shape at walls and closed doors using line of sight', () => {
    const { state, hero } = setup([HERO_CFG], [DOOR_ROOM]);
    const tiles = zoneTiles(state, hero.floor, { x: 2, y: 2 }, 2);
    // Wall sits at x=4, door at (4,1): nothing beyond x=3 should be covered while door is closed.
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.every((t) => t.x <= 3)).toBe(true);
    expect(zoneTiles(state, hero.floor, { x: 0, y: 0 }, 1)).toEqual([]);
    expect(zoneTiles(state, hero.floor, { x: 2, y: 2 }, 0)).toEqual([{ x: 2, y: 2 }]);
  });

  it('pulses immediately on creation, ticks once per active turn, expires cleanly, and freezes on vacated floors', () => {
    const { state, hero } = setup([HERO_CFG, ALLY_CFG], TWO_FLOORS);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    if (hero.stats !== undefined) hero.stats.base.hp = 40;
    if (ally.stats !== undefined) ally.stats.base.hp = 40;
    hero.actor.hp = 5;
    ally.actor.hp = 5;
    const events: SimEvent[] = [];
    const emit = (e: Parameters<typeof createGroundZone>[2] extends (x: infer E) => void ? E : never) =>
      events.push({ ...e, turn: state.turn } as SimEvent);

    const z = createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: hero.pos.x, y: hero.pos.y },
        radius: 1,
        turns: 3,
        name: 'Spring',
        source: 'ability.test_wellspring',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 2 }],
      },
      emit,
    );
    // Pulse #1 ran immediately on creation.
    expect(z.turnsLeft).toBe(3);
    expect(hero.actor.hp).toBe(7);
    expect(ally.actor.hp).toBe(7);
    expect(events.some((e) => e.type === 'zoneCreated')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);

    // Possessed hold on same turn: elapsed = 0, so no tick.
    (hero as AiActor).ai.possessed = true;
    const heldEvents = step(state, [], { decide: waitDecide });
    expect(heldEvents.filter((e) => e.type === 'healed')).toHaveLength(0);
    expect(state.domains.combat.zones?.[0]?.turnsLeft).toBe(3);
    delete (hero as AiActor).ai.possessed;

    // Step 1 (turn advances by 1): ticks to turnsLeft = 2 and runs pulse #2.
    const s1 = step(state, [], { decide: waitDecide });
    expect(s1.filter((e) => e.type === 'healed')).toHaveLength(2);
    expect(hero.actor.hp).toBe(9);
    expect(ally.actor.hp).toBe(9);
    expect(state.domains.combat.zones?.[0]?.turnsLeft).toBe(2);

    // Descend both heroes to d2 to verify d1 freezes while vacated.
    const d1 = hero.floor;
    moveEntity(state, hero.id, d1, { x: 8, y: 4 });
    expect(performAction(state, hero, { id: 'stairs', dir: 'down' }, () => undefined)).toBe(100);
    moveEntity(state, ally.id, d1, { x: 8, y: 4 });
    expect(performAction(state, ally, { id: 'stairs', dir: 'down' }, () => undefined)).toBe(100);
    expect(hero.floor).not.toBe(d1);
    expect(ally.floor).not.toBe(d1);
    step(state, [], { decide: waitDecide });
    step(state, [], { decide: waitDecide });
    const d1Zone = state.domains.combat.zones?.find((x) => x.floor === d1);
    expect(d1Zone?.turnsLeft).toBe(2);

    // Return to d1 and step back inside the zone so pulse #3 heals and the zone expires on the following turn.
    expect(performAction(state, hero, { id: 'stairs', dir: 'up' }, () => undefined)).toBe(100);
    expect(performAction(state, ally, { id: 'stairs', dir: 'up' }, () => undefined)).toBe(100);
    moveEntity(state, hero.id, d1, { x: 1, y: 1 });
    moveEntity(state, ally.id, d1, { x: 2, y: 1 });
    const r1 = step(state, [], { decide: waitDecide });
    // Now turnsLeft = 1 (pulse #3 ran).
    expect(r1.some((e) => e.type === 'healed')).toBe(true);
    expect(state.domains.combat.zones?.[0]?.turnsLeft).toBe(1);

    const r2 = step(state, [], { decide: waitDecide });
    // turnsLeft reached 0: zoneExpired emitted and CombatState.zones omitted.
    expect(r2.some((e) => e.type === 'zoneExpired')).toBe(true);
    expect(state.domains.combat.zones).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('respects affects (allies/foes/both), Ward absorption, and monster kill attribution', () => {
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    const rat = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 3, y: 1 }) as ActorEntity;
    rat.actor.hp = 3;
    const rat2 = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 4, y: 1 }) as ActorEntity;
    if (rat2.stats !== undefined) rat2.stats.base.hp = 10;
    rat2.actor.hp = 10;
    const noop = () => undefined;
    applyStatus(state, rat2, 'status.warded', 5, noop, 1, false, undefined, 4);

    const events: SimEvent[] = [];
    const emit = (e: Parameters<typeof createGroundZone>[2] extends (x: infer E) => void ? E : never) =>
      events.push({ ...e, turn: state.turn } as SimEvent);

    const startHp = hero.actor.hp;
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 3, y: 1 },
        radius: 2,
        turns: 3,
        name: 'Flame Patch',
        source: 'ability.test_pyre',
        faction: 'party',
        owner: hero.id,
        affects: 'foes',
        effects: [{ kind: 'damage', amount: 3 }],
      },
      emit,
    );

    // Hero is same faction, so untouched by `affects: 'foes'`.
    expect(hero.actor.hp).toBe(startHp);
    // rat had 3 HP -> killed and reaped.
    expect(state.entities[rat.id]).toBeUndefined();
    expect(events.some((e) => e.type === 'killed' && e.victim === rat.id && e.killer === hero.id)).toBe(true);
    expect(events.some((e) => e.type === 'died' && e.actor === rat.id)).toBe(true);
    // rat2 had Ward 4 -> absorbed 3, 1 shield left, full HP, alerted.
    expect(rat2.actor.hp).toBe(10);
    expect(events.some((e) => e.type === 'shieldAbsorbed' && e.actor === rat2.id && e.amount === 3)).toBe(true);

    // Zone with `affects: 'both'` hurts hero too.
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: hero.pos.x, y: hero.pos.y },
        radius: 0,
        turns: 2,
        name: 'Acid Pool',
        source: 'ability.test_acid',
        faction: 'monster',
        owner: rat2.id,
        affects: 'both',
        effects: [{ kind: 'damage', amount: 2 }],
      },
      emit,
    );
    expect(hero.actor.hp).toBe(startHp - 2);
  });

  it('stacks different sources, refreshes same pos/source/faction, deduplicates overlapping same-source zones, and enforces per-floor cap', () => {
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    if (hero.stats !== undefined) hero.stats.base.hp = 40;
    hero.actor.hp = 1;
    const noop = () => undefined;

    // Two zones of the same source+faction overlapping on hero's tile: only strongest (amount 5, turns 6) applies.
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 2, y: 1 },
        radius: 2,
        turns: 3,
        name: 'Spring A',
        source: 'ability.test_wellspring',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 2 }],
      },
      noop,
    );
    expect(hero.actor.hp).toBe(3);

    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 3, y: 1 },
        radius: 2,
        turns: 6,
        name: 'Spring B',
        source: 'ability.test_wellspring',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 5 }],
      },
      noop,
    );
    // Immediate pulse from Spring B heals 5 -> HP 8.
    expect(hero.actor.hp).toBe(8);

    // Different source zone on same tile also applies on the next tick (+3 and +5 = +8 total).
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 1, y: 1 },
        radius: 1,
        turns: 4,
        name: 'Blessing',
        source: 'ability.test_blessing',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      noop,
    );
    expect(hero.actor.hp).toBe(11);

    // Tick once: only Spring B (5) + Blessing (3) should heal hero (+8), NOT Spring A (+2).
    const before = hero.actor.hp;
    step(state, [], { decide: waitDecide });
    expect(hero.actor.hp).toBe(Math.min(statValue(state, hero, 'hp'), before + 8));

    // Same (floor, pos, source, faction) refreshes in place rather than adding a duplicate.
    const countBefore = state.domains.combat.zones?.length ?? 0;
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 1, y: 1 },
        radius: 2,
        turns: 8,
        name: 'Blessing',
        source: 'ability.test_blessing',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      noop,
    );
    expect(state.domains.combat.zones?.length).toBe(countBefore);
    expect(state.domains.combat.zones?.find((z) => z.source === 'ability.test_blessing')?.turnsLeft).toBe(8);

    // Exceeding MAX_ZONES_PER_FLOOR evicts shortest-lived zone and emits zoneExpired.
    const capEvents: SimEvent[] = [];
    for (let i = 0; i < MAX_ZONES_PER_FLOOR + 2; i++) {
      createGroundZone(
        state,
        {
          floor: hero.floor,
          pos: { x: 1 + (i % 8), y: 1 + Math.floor(i / 8) },
          radius: 0,
          turns: 10 + i,
          name: `Zone ${i}`,
          source: `ability.cap_${i}`,
          faction: 'party',
          owner: hero.id,
          affects: 'allies',
          effects: [{ kind: 'heal', amount: 1 }],
        },
        (e) => capEvents.push({ ...e, turn: state.turn } as SimEvent),
      );
    }
    expect(state.domains.combat.zones?.length).toBe(MAX_ZONES_PER_FLOOR);
    expect(capEvents.some((e) => e.type === 'zoneExpired')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('round-trips active zones through serialize/deserialize identically', () => {
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 2, y: 2 },
        radius: 1,
        turns: 5,
        name: 'Wellspring',
        source: 'ability.test_wellspring',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 2 }],
      },
      () => undefined,
    );
    expect(checkInvariants(state)).toEqual([]);
    const beforeHash = stateHash(state);
    const loaded = deserialize(serialize(state));
    expect(checkInvariants(loaded)).toEqual([]);
    expect(stateHash(loaded)).toBe(beforeHash);
    expect(loaded.domains.combat.zones).toHaveLength(1);
  });
});

describe('ETH-209 tile-targeted abilities & AI zone awareness', () => {
  it.each([false, true])('reports a sleeping zone occupant only when in party sight (ally sees it: %s)', (allySeesSleeper) => {
    const corner = ['##########', '#@.#.....#', '#........#', '#........#', '##########'];
    const { state, hero } = setup([HERO_CFG, ALLY_CFG], [corner]);
    const ally = getEntity(state, state.party[1] as EntityId);
    moveEntity(state, ally.id, hero.floor, allySeesSleeper ? { x: 5, y: 2 } : { x: 2, y: 1 });
    const sleeper = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 5, y: 1 }, { name: 'Curltail' }, { asleep: true });
    const mire = ABILITY_RUNEWARD_MIRE_RUNE;
    const impact = { x: 3, y: 2 };
    if (hero.adventurer === undefined) throw new Error('Expected an adventurer caster');
    hero.adventurer.abilities = [mire.id];
    hero.actor.mp = 10;
    perceiveParty(state);

    expect(zoneCovers(state, { floor: hero.floor, pos: impact, radius: 2 }, sleeper.pos)).toBe(true);
    expect(canSee(state, hero, sleeper.pos)).toBe(false);
    expect(tileActorPool(state, hero, mire)).toEqual([]);

    const { range, radius } = resolveAbility(state, hero, mire);
    const preview = evaluateCursor(snapshot(state), {
      actor: hero.id, floor: hero.floor, source: { kind: 'cast', abilityId: mire.id }, mode: 'tile', range, radius, cursor: impact,
    }, impact);
    expect(preview.valid).toBe(true);
    expect(preview.affected.map((actor) => actor.id)).toEqual(allySeesSleeper ? [sleeper.id] : []);

    const request = { id: 'cast', ability: mire.id, pos: impact } as const;
    expect(validateAction(state, hero, request)).toBeNull();
    const events: SimEvent[] = [];
    performAction(state, hero, request, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    const cast = events.find((event) => event.type === 'abilityUsed');
    expect(cast?.targets).toEqual(preview.affected.map((actor) => actor.id));
    expect(cast?.targetDef).toBe(allySeesSleeper ? sleeper.def : undefined);
    expect(cast?.names?.[sleeper.id]).toEqual(allySeesSleeper ? { name: 'Curltail', proper: true } : undefined);
    expect(events).toContainEqual(expect.objectContaining({ type: 'statusApplied', actor: sleeper.id, status: 'status.chilled' }));
  });

  it('casts a tile ability via action request, picks optimal tiles in candidatesOf/chooseBest, and avoids redundant recasts', () => {
    const { state, hero } = setup([HERO_CFG, ALLY_CFG], [ROOM]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    if (hero.adventurer !== undefined) hero.adventurer.abilities = [WELLSPRING.id];
    hero.actor.mp = 20;
    hero.actor.hp = 5;
    ally.actor.hp = 5;
    ally.pos = { x: 4, y: 1 };
    perceiveParty(state);

    // Invalid wall tile rejected.
    expect(validateAction(state, hero, { id: 'cast', ability: WELLSPRING.id, pos: { x: 0, y: 0 } })).toBe(
      'That tile is not in sight or reach',
    );
    expect(validateAction(state, hero, { id: 'cast', ability: WELLSPRING.id, pos: { x: 2, y: 1 } })).toBeNull();

    // AI picks a tile covering both hero (1,1) and ally (3,1) from (2,1).
    ally.pos = { x: 3, y: 1 };
    perceiveParty(state);
    const cands = candidatesOf(makeAiCtx(state, hero));
    const best = chooseBest(makeAiCtx(state, hero), cands, true);
    expect(best?.def.id).toBe(WELLSPRING.id);
    expect(best?.affected).toHaveLength(2);
    expect(best?.pos).toBeDefined();
    const targetPos = best?.pos ?? { x: 0, y: 0 };
    expect(zoneCovers(state, { floor: hero.floor, pos: targetPos, radius: 1 }, hero.pos)).toBe(true);
    expect(zoneCovers(state, { floor: hero.floor, pos: targetPos, radius: 1 }, ally.pos)).toBe(true);

    // Perform cast and verify zone created + both healed + redundant recast skipped while standing in it.
    const events: SimEvent[] = [];
    performAction(state, hero, { id: 'cast', ability: WELLSPRING.id, pos: targetPos }, (e) =>
      events.push({ ...e, turn: state.turn } as SimEvent),
    );
    expect(events.some((e) => e.type === 'zoneCreated' && e.name === 'Healing Spring')).toBe(true);
    expect(hero.actor.hp).toBe(8);
    expect(ally.actor.hp).toBe(8);
    expect(hero.actor.cooldowns?.[WELLSPRING.id]).toBe(20);

    // Even if cooldown is cleared, candidatesOf won't recast over actors already covered by an active identical zone.
    if (hero.actor.cooldowns !== undefined) hero.actor.cooldowns[WELLSPRING.id] = 0;
    expect(candidatesOf(makeAiCtx(state, hero)).filter((c) => c.def.id === WELLSPRING.id)).toHaveLength(0);
  });

  it('sends a hurt adventurer into a nearby helpful healing zone and holds to mend, with trace naming the zone', () => {
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    if (hero.stats !== undefined) hero.stats.base.hp = 40;
    hero.actor.hp = 10;
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 4, y: 1 },
        radius: 1,
        turns: 8,
        name: 'Wellspring',
        source: 'ability.test_wellspring',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      () => undefined,
    );

    const choice = chooseRule(makeAiCtx(state, hero));
    expect(choice?.action).toBe('act.seek_helpful_zone');
    expect(choice?.request.id).toBe('move');
    expect(choice?.detail).toContain('Wellspring');

    // Step until standing inside the zone, then verify it holds in place to mend.
    step(state, []);
    step(state, []);
    const activeZone = state.domains.combat.zones?.[0];
    expect(activeZone).toBeDefined();
    expect(activeZone !== undefined && zoneCovers(state, activeZone, hero.pos)).toBe(true);
    const holdChoice = chooseRule(makeAiCtx(state, hero));
    expect(holdChoice?.action).toBe('act.seek_helpful_zone');
    expect(holdChoice?.request.id).toBe('wait');
    expect(holdChoice?.detail).toContain('Wellspring');
  });

  it('steps an adventurer out of a harmful zone (yielding habits too) and routes around visible hazards', () => {
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    const foe = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 6, y: 2 }) as ActorEntity;
    foe.actor.hp = 1;
    // Give the adventurer a Finisher habit row ahead of baseline to verify habitYields yields in a hazard.
    (hero as AiActor).ai.rules.unshift({ condition: { id: 'cond.finisher_target' }, action: { id: 'act.finish_wounded' }, enabled: true });

    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: hero.pos.x, y: hero.pos.y },
        radius: 0,
        turns: 5,
        name: 'Pyre Fire',
        source: 'ability.test_fire',
        faction: 'monster',
        owner: foe.id,
        affects: 'foes',
        effects: [{ kind: 'damage', amount: 2 }],
      },
      () => undefined,
    );

    expect(habitYields(makeAiCtx(state, hero))).toBe(true);
    const choice = chooseRule(makeAiCtx(state, hero));
    expect(choice?.action).toBe('act.leave_zone');
    expect(choice?.request.id).toBe('move');
    expect(choice?.detail).toContain('Pyre Fire');

    // Pathing routes around a visible hazard at (2,1) when stepping from (1,1) to (3,1).
    const startPos = { x: 1, y: 1 };
    hero.pos = startPos;
    state.domains.combat.zones = undefined;
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 2, y: 1 },
        radius: 0,
        turns: 5,
        name: 'Pyre Fire',
        source: 'ability.test_fire',
        faction: 'monster',
        owner: foe.id,
        affects: 'foes',
        effects: [{ kind: 'damage', amount: 2 }],
      },
      () => undefined,
    );
    const paths = aiPathGrid(makeAiCtx(state, hero));
    const map = buildGoalMap(paths, [{ x: 3, y: 1 }]);
    const dir = stepToward(paths, map, hero.pos);
    // Diagonal step (+1, +1) goes to (2, 2), routing around the hazard at (2, 1).
    expect(dir).toEqual({ x: 1, y: 1 });
  });

  it('keeps unseen zones out of snapshots and AI seeking (§11.6 secrecy)', () => {
    const { state, hero } = setup([HERO_CFG], [DOOR_ROOM]);
    hero.actor.hp = 5;
    // Place a helpful zone behind the closed door at (7, 2) where the party cannot see it.
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 7, y: 2 },
        radius: 1,
        turns: 8,
        name: 'Hidden Spring',
        source: 'ability.test_hidden',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      () => undefined,
    );
    const floorObj = state.floors[hero.floor];
    expect(floorObj).toBeDefined();
    const width = floorObj?.terrain.width ?? 0;
    expect(partyVisible(state, hero.floor).cells[2 * width + 7]).toBe(0);
    expect(snapshot(state).domains.combat.zones).toBeUndefined();
    const choice = chooseRule(makeAiCtx(state, hero));
    expect(choice?.action).not.toBe('act.seek_helpful_zone');
    expect(BASELINE_RULES.some((r) => r.action.id === 'act.leave_zone')).toBe(true);
    expect(FEATURE_GROUND_ZONE.id).toBe('feature.ground_zone');
  });
});

describe('ETH-209 PR #174 review feedback regressions', () => {
  it('creates a zone on a tile ability even when createZone specifies to: "other"', () => {
    const zoneOther = defineAbility({
      id: 'ability.test_zone_to_other',
      name: 'Tile Zone To Other',
      description: 'Places a zone.',
      hint: 'Places a zone.',
      tags: ['heal', 'area'],
      abilityTags: ['heal', 'area'],
      target: 'tile',
      range: 5,
      radius: 1,
      cooldown: 10,
      mp: 2,
      effects: [
        {
          effect: {
            kind: 'createZone',
            name: 'Other Spring',
            radius: 1,
            turns: 4,
            affects: 'allies',
            effects: [{ kind: 'heal', amount: 2 }],
            to: 'other',
          },
        },
      ],
      useWhen: [[{ kind: 'hpBelow', percent: 90 }]],
    });
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    if (hero.adventurer !== undefined) hero.adventurer.abilities = [zoneOther.id];
    hero.actor.mp = 10;
    hero.actor.hp = 5;
    const events: SimEvent[] = [];
    performAction(state, hero, { id: 'cast', ability: zoneOther.id, pos: { x: 2, y: 1 } }, (e) =>
      events.push({ ...e, turn: state.turn } as SimEvent),
    );
    expect(events.some((e) => e.type === 'zoneCreated' && e.name === 'Other Spring')).toBe(true);
    expect(state.domains.combat.zones).toHaveLength(1);
    expect(hero.actor.hp).toBe(7);
  });

  it('collapses multi-tile ability candidates in sourcesByTag via pickTarget', () => {
    const { state, hero } = setup([HERO_CFG, ALLY_CFG], [ROOM]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    if (hero.adventurer !== undefined) hero.adventurer.abilities = [WELLSPRING.id];
    hero.actor.mp = 20;
    hero.actor.hp = 5;
    ally.actor.hp = 5;
    ally.pos = { x: 3, y: 1 };
    perceiveParty(state);

    const sources = sourcesByTag(makeAiCtx(state, hero), 'heal', hero).filter((s) => s.kind === 'ability');
    expect(sources).toHaveLength(1);
    const chosen = sources[0];
    expect(chosen?.kind).toBe('ability');
    if (chosen?.kind === 'ability') {
      expect(chosen.pos).toBeDefined();
      const targetPos = chosen.pos ?? { x: 0, y: 0 };
      expect(zoneCovers(state, { floor: hero.floor, pos: targetPos, radius: 1 }, hero.pos)).toBe(true);
      expect(zoneCovers(state, { floor: hero.floor, pos: targetPos, radius: 1 }, ally.pos)).toBe(true);
    }
  });

  it('pushes targets away from zone center (ctx.pos) even after the owner leaves the state', () => {
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    const rat = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 5, y: 2 }) as ActorEntity;
    // Place zone center at (4, 2) while hero stands at (1, 1); target at (5, 2) should be pushed east to (6, 2).
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 4, y: 2 },
        radius: 2,
        turns: 3,
        name: 'Gale Field',
        source: 'ability.test_gale',
        faction: 'party',
        owner: hero.id,
        affects: 'foes',
        effects: [{ kind: 'pushBack', tiles: 1 }],
      },
      () => undefined,
    );
    expect(rat.pos).toEqual({ x: 6, y: 2 });

    // Remove the owner entity and verify the next tick still pushes away from z.pos (4, 2) -> (7, 2).
    const dummyOwner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 8, y: 1 }) as ActorEntity;
    const rat2 = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 5, y: 3 }) as ActorEntity;
    state.domains.combat.zones = undefined;
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 4, y: 3 },
        radius: 2,
        turns: 3,
        name: 'Gale Field',
        source: 'ability.test_gale',
        faction: 'party',
        owner: dummyOwner.id,
        affects: 'foes',
        effects: [{ kind: 'pushBack', tiles: 1 }],
      },
      () => undefined,
    );
    expect(rat2.pos).toEqual({ x: 6, y: 3 });
    removeEntity(state, dummyOwner.id);
    step(state, [], { decide: waitDecide });
    expect(rat2.pos).toEqual({ x: 7, y: 3 });
  });

  it('attributes zone kills without bolt wording, avoids friendly-fire kill credit, and does not double-kill in runCast', () => {
    // 1) Monster zone killing an adventurer does not format as a bolt kill.
    const { state: s1, hero: h1 } = setup([HERO_CFG], [ROOM]);
    const toad = spawnMonster(s1, 'monster.mire_toad', h1.floor, { x: 5, y: 1 }) as ActorEntity;
    h1.actor.hp = 2;
    const e1: SimEvent[] = [];
    createGroundZone(
      s1,
      {
        floor: h1.floor,
        pos: { x: h1.pos.x, y: h1.pos.y },
        radius: 0,
        turns: 2,
        name: 'Bog Mire',
        source: 'ability.test_bog',
        faction: 'monster',
        owner: toad.id,
        affects: 'foes',
        effects: [{ kind: 'damage', amount: 5 }],
      },
      (ev) => e1.push({ ...ev, turn: s1.turn } as SimEvent),
    );
    const killer1 = killerOf(s1, h1, e1, 0);
    expect(killer1?.ranged).toBeUndefined();
    expect(deathPredicate(killer1)).toBe('was slain by a mire toad');

    // 2) Friendly-fire affects:'both' kill does not emit a `killed` event or credit owner.
    const { state: s2, hero: h2 } = setup([HERO_CFG, ALLY_CFG], [ROOM]);
    const ally2 = getEntity(s2, s2.party[1] as EntityId) as ActorEntity;
    ally2.actor.hp = 2;
    const e2: SimEvent[] = [];
    createGroundZone(
      s2,
      {
        floor: h2.floor,
        pos: { x: ally2.pos.x, y: ally2.pos.y },
        radius: 0,
        turns: 2,
        name: 'Volatile Ring',
        source: 'ability.test_volatile',
        faction: 'party',
        owner: h2.id,
        affects: 'both',
        effects: [{ kind: 'damage', amount: 5 }],
      },
      (ev) => e2.push({ ...ev, turn: s2.turn } as SimEvent),
    );
    expect(e2.some((ev) => ev.type === 'killed')).toBe(false);
    expect(killerOf(s2, ally2, e2, 0)?.kind).toBe('other');

    // 3) Hostile runCast placing a lethal zone emits exactly one `killed` event for a downed party member.
    const foeZoneAb = defineAbility({
      id: 'ability.test_foe_lethal_zone',
      name: 'Foe Lethal Zone',
      description: 'Drops a lethal fire patch.',
      hint: 'Lethal zone.',
      tags: ['damage', 'area'],
      abilityTags: ['damage', 'area'],
      target: 'tile',
      range: 5,
      radius: 1,
      cooldown: 10,
      effects: [
        {
          effect: {
            kind: 'createZone',
            name: 'Lethal Ash',
            radius: 1,
            turns: 3,
            affects: 'foes',
            effects: [{ kind: 'damage', amount: 10 }],
          },
        },
      ],
      useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
    });
    const { state: s3, hero: h3 } = setup([HERO_CFG], [ROOM]);
    const caster = spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 4, y: 1 }) as ActorEntity;
    h3.actor.hp = 2;
    const e3: SimEvent[] = [];
    runCast(s3, caster, foeZoneAb, undefined, (ev) => e3.push({ ...ev, turn: s3.turn } as SimEvent), { x: h3.pos.x, y: h3.pos.y });
    expect(e3.filter((ev) => ev.type === 'killed' && ev.victim === h3.id)).toHaveLength(1);
  });

  it('does not wait in a healing zone with turnsLeft === 1 (0 pulses remaining)', () => {
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    if (hero.stats !== undefined) hero.stats.base.hp = 40;
    hero.actor.hp = 10;
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: hero.pos.x, y: hero.pos.y },
        radius: 1,
        turns: 1,
        name: 'Fading Spring',
        source: 'ability.test_fading',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      () => undefined,
    );
    const choice = chooseRule(makeAiCtx(state, hero));
    expect(choice?.action).not.toBe('act.seek_helpful_zone');
  });

  it('checks nested createZone applyStatus effects for useWhen statusWouldLand', () => {
    const statusZoneAb = defineAbility({
      id: 'ability.test_status_zone',
      name: 'Banner Test',
      description: 'Applies Inspired in a zone.',
      hint: 'Banner.',
      tags: ['buff', 'area'],
      abilityTags: ['buff', 'area'],
      target: 'tile',
      range: 5,
      radius: 1,
      cooldown: 10,
      effects: [
        {
          effect: {
            kind: 'createZone',
            name: 'Banner Zone',
            radius: 1,
            turns: 5,
            affects: 'allies',
            effects: [{ kind: 'applyStatus', status: 'status.inspired', turns: 2 }],
          },
        },
      ],
      useWhen: [[{ kind: 'statusWouldLand' }]],
    });
    const { state, hero } = setup([HERO_CFG], [ROOM]);
    if (hero.adventurer !== undefined) hero.adventurer.abilities = [statusZoneAb.id];
    expect(candidatesOf(makeAiCtx(state, hero)).some((c) => c.def.id === statusZoneAb.id)).toBe(true);

    applyStatus(state, hero, 'status.inspired', 3, () => undefined, 1, false);
    expect(candidatesOf(makeAiCtx(state, hero)).some((c) => c.def.id === statusZoneAb.id)).toBe(false);
  });
});

describe('ETH-219 ground zone follow-ups', () => {
  it('matches validTileTargets + affectedAtTile identically in tileCandidatesWithAffected across walls and closed doors', () => {
    const PARITY_ROOM = [
      '#############',
      '#@..........#',
      '#..#..+.....#',
      '#..#..#.....#',
      '#.....#.....#',
      '#############',
    ];
    const parityAb = defineAbility({
      id: 'ability.test_parity_both',
      name: 'Parity Zone',
      description: 'Tests tile candidate parity.',
      hint: 'Parity.',
      tags: ['damage', 'area'],
      abilityTags: ['damage', 'area'],
      target: 'tile',
      range: 6,
      radius: 2,
      cooldown: 10,
      effects: [
        {
          effect: {
            kind: 'createZone',
            name: 'Parity Field',
            radius: 2,
            turns: 4,
            affects: 'both',
            effects: [{ kind: 'damage', amount: 3 }],
          },
        },
      ],
      useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
    });
    const { state, hero } = setup([HERO_CFG, ALLY_CFG], [PARITY_ROOM]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    ally.pos = { x: 4, y: 1 };
    spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 4, y: 3 });
    spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 8, y: 2 });
    perceiveParty(state);

    const res = resolveAbility(state, hero, parityAb);
    const pool = tileActorPool(state, hero, parityAb);
    const fast = tileCandidatesWithAffected(state, hero, res, pool, { floor: hero.floor });
    const refTiles = validTileTargets(state, hero, parityAb, res);
    const expected = refTiles
      .map((pos) => ({ pos, ids: affectedAtTile(state, hero, parityAb, res, pos).map((a) => a.id) }))
      .filter((entry) => entry.ids.length > 0);

    expect(fast.map((entry) => entry.pos)).toEqual(expected.map((entry) => entry.pos));
    expect(fast.map((entry) => entry.affected.map((a) => a.id))).toEqual(expected.map((entry) => entry.ids));
  });

  it('scores affects:both zones without friendly fire and chooses tiles that spare the party', () => {
    const bothDamage = defineAbility({
      id: 'ability.test_both_damage',
      name: 'Volatile Blast',
      description: 'Hurts everyone inside.',
      hint: 'Hurts all.',
      tags: ['damage', 'area'],
      abilityTags: ['damage', 'area'],
      target: 'tile',
      range: 5,
      radius: 1,
      cooldown: 10,
      effects: [
        {
          effect: {
            kind: 'createZone',
            name: 'Volatile Zone',
            radius: 1,
            turns: 4,
            affects: 'both',
            effects: [{ kind: 'damage', amount: 4 }],
          },
        },
      ],
      useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
    });
    const bothHeal = defineAbility({
      id: 'ability.test_both_heal',
      name: 'Shared Spring',
      description: 'Heals everyone inside.',
      hint: 'Heals all.',
      tags: ['heal', 'area'],
      abilityTags: ['heal', 'area'],
      target: 'tile',
      range: 5,
      radius: 1,
      cooldown: 10,
      effects: [
        {
          effect: {
            kind: 'createZone',
            name: 'Shared Spring',
            radius: 1,
            turns: 4,
            affects: 'both',
            effects: [{ kind: 'heal', amount: 5 }],
          },
        },
      ],
      useWhen: [[{ kind: 'hpBelow', percent: 90 }]],
    });
    const bothControl = defineAbility({
      id: 'ability.test_both_control',
      name: 'Shock Field',
      description: 'Stuns everyone inside.',
      hint: 'Stuns all.',
      tags: ['control', 'area'],
      abilityTags: ['control', 'area'],
      target: 'tile',
      range: 5,
      radius: 1,
      cooldown: 10,
      effects: [
        {
          effect: {
            kind: 'createZone',
            name: 'Shock Field',
            radius: 1,
            turns: 4,
            affects: 'both',
            effects: [{ kind: 'applyStatus', status: 'status.stunned', turns: 1 }],
          },
        },
      ],
      useWhen: [[{ kind: 'affectedAtLeast', n: 1 }]],
    });

    const { state, hero } = setup([HERO_CFG, ALLY_CFG], [ROOM]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    if (hero.adventurer !== undefined) hero.adventurer.abilities = [bothDamage.id];
    hero.pos = { x: 1, y: 1 };
    ally.pos = { x: 2, y: 1 };
    const rat = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 3, y: 1 }) as ActorEntity;
    rat.actor.hp = 3;
    perceiveParty(state);

    const ctx = makeAiCtx(state, hero);
    expect(powerOf(ctx, bothDamage, [hero, ally, rat])).toBe(3);
    expect(powerOf(ctx, bothDamage, [hero, ally])).toBe(0);
    expect(powerOf(ctx, bothDamage, [rat])).toBe(3);

    hero.actor.hp = 5;
    ally.actor.hp = 5;
    expect(powerOf(ctx, bothHeal, [hero, ally, rat])).toBe(powerOf(ctx, bothHeal, [hero, ally]));
    expect(powerOf(ctx, bothControl, [hero, ally, rat])).toBe(1);

    const cands = candidatesOf(ctx);
    expect(cands.some((c) => c.pos?.x === 1 && c.pos?.y === 1)).toBe(false);
    const best = chooseBest(ctx, cands, true);
    expect(best).not.toBeNull();
    expect(best?.affected.map((m) => m.id)).toEqual([rat.id]);
    expect(best?.pos).toEqual({ x: 4, y: 1 });

    // Even with a second foe at (2,2) giving (2,1) higher raw foe damage, tile choice spares the party.
    const rat2 = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 2 }) as ActorEntity;
    rat2.actor.hp = 3;
    perceiveParty(state);
    const bestAvoid = chooseBest(ctx, candidatesOf(ctx), true);
    expect(bestAvoid).not.toBeNull();
    expect(bestAvoid?.affected.some((m) => m.id === hero.id || m.id === ally.id)).toBe(false);
    expect(bestAvoid?.affected.some((m) => m.id === rat.id || m.id === rat2.id)).toBe(true);
  });

  it('seeks only healing zones while calm, and yields zone seeking to heading_out and party_scattered', () => {
    // 1) Calm Banner zone is ignored; once a foe is in sight, Banner is sought.
    const { state: s1, hero: h1 } = setup([HERO_CFG], [ROOM]);
    if (h1.stats !== undefined) h1.stats.base.hp = 40;
    h1.actor.hp = 10;
    createGroundZone(
      s1,
      {
        floor: h1.floor,
        pos: { x: 4, y: 1 },
        radius: 1,
        turns: 8,
        name: 'Guild Banner',
        source: 'ability.test_banner',
        faction: 'party',
        owner: h1.id,
        affects: 'allies',
        effects: [{ kind: 'applyStatus', status: 'status.inspired', turns: 2 }],
      },
      () => undefined,
    );
    expect(chooseRule(makeAiCtx(s1, h1))?.action).not.toBe('act.seek_helpful_zone');

    spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 6, y: 2 });
    perceiveParty(s1);
    expect(chooseRule(makeAiCtx(s1, h1))?.action).toBe('act.seek_helpful_zone');

    // 2) Healing zone yields to cond.heading_out (both inside and 1 step outside the zone).
    const EXIT_ROOM = ['###########', '#@<.......#', '#.........#', '###########'];
    const { state: s2, hero: h2 } = setup([HERO_CFG], [EXIT_ROOM]);
    if (h2.stats !== undefined) h2.stats.base.hp = 40;
    h2.actor.hp = 10;
    moveEntity(s2, h2.id, h2.floor, { x: 5, y: 1 });
    perceiveParty(s2);
    createGroundZone(
      s2,
      {
        floor: h2.floor,
        pos: { x: 5, y: 1 },
        radius: 1,
        turns: 8,
        name: 'Wellspring',
        source: 'ability.test_wellspring',
        faction: 'party',
        owner: h2.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      () => undefined,
    );
    s2.domains.run.leaving = { reason: 'ordered', by: h2.id, turn: 1, announced: true };
    const leavingInside = chooseRule(makeAiCtx(s2, h2));
    expect(leavingInside?.action).toBe('act.retreat_run');
    step(s2, []);
    expect(h2.pos.x).toBeLessThan(5);
    const leavingOutside = chooseRule(makeAiCtx(s2, h2));
    expect(leavingOutside?.action).toBe('act.retreat_run');

    // 3) Healing zone yields to cond.party_scattered (both inside and 1 step outside the zone).
    const WIDE_ROOM = [
      '###################################',
      '#@................................#',
      '#.................................#',
      '###################################',
    ];
    // Stick together puts the follower outside its leash while the path to the lead is visible.
    const s3 = createRun({
      party: [HERO_CFG, ALLY_CFG], floorText: WIDE_ROOM, depth: 1, monsters: false,
      tactics: { stance: 'tactic.steady', formation: 'tactic.stick_together' },
    }, 11);
    perceiveParty(s3);
    const lead = getEntity(s3, s3.party[0] as EntityId);
    const follower = getEntity(s3, s3.party[1] as EntityId) as ActorEntity;
    if (follower.stats !== undefined) follower.stats.base.hp = 40;
    follower.actor.hp = 10;
    moveEntity(s3, follower.id, follower.floor, { x: 18, y: 1 });
    perceiveParty(s3);
    createGroundZone(
      s3,
      {
        floor: follower.floor,
        pos: { x: 18, y: 1 },
        radius: 1,
        turns: 8,
        name: 'Wellspring',
        source: 'ability.test_wellspring',
        faction: 'party',
        owner: follower.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      () => undefined,
    );
    const scatteredInside = chooseRule(makeAiCtx(s3, follower));
    expect(scatteredInside?.action).toBe('act.regroup');
    expect(lead.id).not.toBe(follower.id);
    moveEntity(s3, follower.id, follower.floor, { x: 16, y: 1 });
    perceiveParty(s3);
    expect(chooseRule(makeAiCtx(s3, follower))?.action).toBe('act.regroup');
  });

  it('gates zoneCreated and zoneExpired log lines and discoveries on party sight (§11.6 secrecy)', () => {
    const { state, hero } = setup([HERO_CFG], [DOOR_ROOM]);
    const events: SimEvent[] = [];
    const emit = (e: Parameters<typeof createGroundZone>[2] extends (x: infer E) => void ? E : never) =>
      events.push({ ...e, turn: state.turn } as SimEvent);

    // Out-of-sight zone behind closed door at (7, 2).
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 7, y: 2 },
        radius: 1,
        turns: 2,
        name: 'Hidden Spring',
        source: 'ability.test_hidden',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      emit,
    );
    const createdHidden = events.find((e) => e.type === 'zoneCreated');
    expect(createdHidden?.type === 'zoneCreated' ? createdHidden.visible : undefined).toBe(false);
    expect(snapshot(state).domains.combat.zones).toBeUndefined();
    expect(events.flatMap(discoveriesOf)).toEqual([]);
    expect(logLines(events.map((event, seq) => ({ seq, event })), () => 'Mira')).toEqual([]);

    const step1 = step(state, [], { decide: waitDecide });
    const step2 = step(state, [], { decide: waitDecide });
    const zoneHiddenEvents = [...events, ...step1, ...step2].filter(
      (e) => e.type === 'zoneCreated' || e.type === 'zoneExpired',
    );
    const expiredHidden = zoneHiddenEvents.find((e) => e.type === 'zoneExpired');
    expect(expiredHidden?.type === 'zoneExpired' ? expiredHidden.visible : undefined).toBe(false);
    expect(logLines(zoneHiddenEvents.map((event, seq) => ({ seq, event })), () => 'Mira')).toEqual([]);

    // Visible zone in the same room omits `visible`, logs both creation and expiration, and discovers ground zones.
    const visEvents: SimEvent[] = [];
    createGroundZone(
      state,
      {
        floor: hero.floor,
        pos: { x: 2, y: 1 },
        radius: 1,
        turns: 2,
        name: 'Open Spring',
        source: 'ability.test_open',
        faction: 'party',
        owner: hero.id,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 3 }],
      },
      (e) => visEvents.push({ ...e, turn: state.turn } as SimEvent),
    );
    const createdVis = visEvents.find((e) => e.type === 'zoneCreated');
    expect(createdVis?.type === 'zoneCreated' ? createdVis.visible : 'missing').toBeUndefined();
    expect(visEvents.flatMap(discoveriesOf)).toEqual([{ id: FEATURE_GROUND_ZONE.id, mark: 'seen' }]);

    const v1 = step(state, [], { decide: waitDecide });
    const v2 = step(state, [], { decide: waitDecide });
    const allVis = [...visEvents, ...v1, ...v2];
    const expiredVis = allVis.find((e) => e.type === 'zoneExpired');
    expect(expiredVis?.type === 'zoneExpired' ? expiredVis.visible : 'missing').toBeUndefined();
    const lines = logLines(allVis.map((event, seq) => ({ seq, event })), () => 'Mira');
    expect(lines.some((l) => l.text === 'Open Spring covers the ground for 2 turns.')).toBe(true);
    expect(lines.some((l) => l.text === 'Open Spring fades away.')).toBe(true);
  });
});
