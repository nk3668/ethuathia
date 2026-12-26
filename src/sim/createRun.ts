/**
 * Starting a run: `createRun` builds the initial `RunState` from a config and a seed.
 */
import { clonePlain, Grid, seedStreams } from '../core';
import type { Pos } from '../core';
import { ABILITIES, CLASSES, isStampId, RACES, TALENTS, talentBuildProblems } from '../content';
import { abilitiesOf } from './abilities/state';
import { startingPicks, tacticPickProblems, applyTactics } from './ai/tactics';
import { newAiPart } from './ai/types';
import { initDomains } from './domains';
import { giveCrate } from './items/crate';
import { identifyType } from './items/identify';
import { preferredWeaponKind } from './items/equipment';
import { giveKit, giveStock, knowKinds } from './items/kit';
import { actorAt, addEntity, addFloor, featureAt, getFloor } from './entities';
import { buildDungeon, DEFAULT_FLOOR_TYPE, planFloor, resolveRunDepth, resolveRunStrata } from './floors';
import type { FloorPlan } from './floorText';
import { perceiveParty } from './perception';
import { DEFS, RNG_STREAMS, STATE_VERSION, isFirmGround } from './state';
import { newStatsPart, startPartyStats } from './stats';
import { fireTrigger } from './stats/effects';
import { TRIGGER_FLOOR_ENTERED } from './floors/revealStairs';
import type { ActorPart, AdventurerConfig, Entity, FloorId, RunConfig, RunState } from './state';
import { forkConfigProblems } from '../content';
import { configDungeon } from './floors/dungeon';

/** The floor type the first floor is generated from when the config has no `floorText`. */
export const FIRST_FLOOR_TYPE = DEFAULT_FLOOR_TYPE;

/**
 * An adventurer's starting actor part, with HP and MP at a placeholder 1 and 0: their maxima
 * come from the class and race attributes through the stat providers, and `createRun` fills
 * them once the entity and its party bundles exist (`startPartyStats`). Throws, naming the
 * adventurer, on an unknown class or race id.
 */
export function adventurerActor(member: AdventurerConfig): ActorPart {
  if (!CLASSES.has(member.classId)) throw new Error(`Adventurer "${member.name}" has unknown class id "${member.classId}"`);
  if (!RACES.has(member.raceId)) throw new Error(`Adventurer "${member.name}" has unknown race id "${member.raceId}"`);
  return { energy: 0, hp: 1, mp: 0, faction: 'party' };
}

/** The `abilities` field of a new adventurer (ETH-037, ETH-088): class, config, and talent grants, no repeats, or nothing. */
function startingAbilities(member: AdventurerConfig): { abilities?: string[] } {
  const fromTalents: string[] = [];
  for (const [id, rank] of Object.entries(member.talents ?? {})) {
    if (rank <= 0 || !TALENTS.has(id)) continue;
    for (const grant of TALENTS.get(id).grants) {
      if (grant.kind === 'ability') fromTalents.push(grant.ability);
    }
  }
  const ids = [...new Set([...(CLASSES.get(member.classId).abilities ?? []), ...(member.abilities ?? []), ...fromTalents])];
  for (const id of ids) if (!ABILITIES.has(id)) throw new Error(`Adventurer "${member.name}" has unknown ability id "${id}"`);
  return ids.length === 0 ? {} : { abilities: ids };
}

/** Validated `talents` and `masteryOverflow` fields for a new adventurer (ETH-088). */
function startingTalents(member: AdventurerConfig): { talents?: Record<string, number>; masteryOverflow?: number } {
  let talents: Record<string, number> | undefined;
  if (member.talents !== undefined) {
    const problems = talentBuildProblems(member.classId, member.talents);
    if (problems.length > 0) throw new Error(`Adventurer "${member.name}" has invalid talents: ${problems.join('; ')}`);
    if (Object.keys(member.talents).length > 0) talents = { ...member.talents };
  }
  if (member.masteryOverflow !== undefined && (!Number.isSafeInteger(member.masteryOverflow) || member.masteryOverflow < 1)) {
    throw new Error(`Adventurer "${member.name}" has invalid masteryOverflow ${String(member.masteryOverflow)}`);
  }
  return {
    ...(talents === undefined ? {} : { talents }),
    ...(member.masteryOverflow === undefined ? {} : { masteryOverflow: member.masteryOverflow }),
  };
}

/**
 * An adventurer's starting AI part (ETH-162): their class's default tactics, their own picks over
 * them, and the party's stance and formation, with the rules those build. Throws, naming the
 * adventurer, if a pick is not a playable option.
 */
function startingAi(member: AdventurerConfig, config: RunConfig) {
  const picks = startingPicks(member.classId, config.tactics, member.tactics);
  const problems = tacticPickProblems(picks, config.habitSlots, { classId: member.classId, talents: member.talents ?? {} });
  if (problems.length > 0) throw new Error(`Adventurer "${member.name}" has invalid tactics: ${problems.join('; ')}`);
  const ai = newAiPart();
  applyTactics(ai, picks);
  return ai;
}

/**
 * A new run: RNG streams seeded from `seed`, a dungeon graph resolved deterministically from
 * `config.dungeonId` / `config.depth` (`resolveRunDepth`), its first floor built from
 * `config.floorText` or else generated (`planFloor`; the other floors are built when first
 * reached, `ensureFloor`), and the party placed at the floor's `@` marks, or on its up stairs
 * if it has none. Extra party members go on the nearest free floor tiles, and the party's memory
 * starts with what they can see. Each adventurer's HP, MP and speed come from its class and race
 * (the `stats.class_race` and `stats.attributes` providers), plus the config's `partyBundles`
 * and `partyStatuses`, so an unknown class, race, bundle or status id throws. Each domain's
 * state slice comes from `initDomains(config)`. Each adventurer wears their class's kit
 * (`ClassDef.kit`, ETH-176). `config` is copied, not kept.
 */
export function createRun(config: RunConfig, seed: number): RunState {
  if (config.party.length === 0) throw new Error('A run needs at least one adventurer');
  const actors = config.party.map(adventurerActor);
  const forkProblems = forkConfigProblems(configDungeon(config), config.forks, config.routePreference, config.forkRouteTypes, config.forkScouting);
  if (forkProblems.length > 0) throw new RangeError(forkProblems.join('; '));
  const depth = resolveRunDepth(config, seed);
  const dungeon = buildDungeon(depth, resolveRunStrata(config, seed, depth));
  const entry = dungeon.entry;
  const state: RunState = {
    version: STATE_VERSION,
    seed,
    rng: seedStreams(seed, RNG_STREAMS),
    turn: 0,
    config: clonePlain(config),
    dungeon,
    floors: {},
    memory: {},
    entities: {},
    party: [],
    nextEntityId: 1,
    domains: clonePlain(initDomains(config)),
  };

  const plan = planFloor(state, entry);
  addFloor(state, entry, plan);
  const starts = startPositions(state, entry, plan, config.party.length);
  config.party.forEach((member, i) => {
    const entity = addEntity(state, {
      def: DEFS.adventurer,
      floor: entry,
      pos: starts[i] as Pos,
      actor: actors[i] as ActorPart,
      adventurer: {
        name: member.name,
        classId: member.classId,
        raceId: member.raceId,
        ...(member.recordId === undefined ? {} : { recordId: member.recordId }),
        ...startingAbilities(member),
        ...startingTalents(member),
      },
      stats: newStatsPart(),
      ai: startingAi(member, config),
    });
    const stamp = config.stamps === true ? (isStampId(member.stamp) ? member.stamp : CLASSES.get(member.classId).stamp) : undefined;
    const worn = giveKit(entity, member.classId, config.kitEnchant, {
      ...(config.kitTier === undefined ? {} : { tier: config.kitTier }),
      ...(config.trinket === true ? { trinket: true } : {}),
      ...(stamp === undefined ? {} : { stamp }),
      wield: preferredWeaponKind(entity) ?? 'melee',
    });
    for (const id of worn) identifyType(state, id);
    // The class's consumable supplies (ETH-195): one of each, known on sight and never sold.
    const supplies = CLASSES.has(member.classId) ? CLASSES.get(member.classId).supplies : undefined;
    if (supplies !== undefined) giveStock(state, entity, supplies.map((item) => ({ item, qty: 1 })));
    state.party.push(entity.id);
  });
  // Start perks (ETH-159): kinds known from the first turn, and starting items for the first member or for each.
  knowKinds(state, config.startKnown ?? []);
  state.party.forEach((id, i) => {
    const entity = state.entities[id];
    if (entity !== undefined) giveStock(state, entity, (config.startStock ?? []).filter((s) => s.each === true || i === 0));
  });
  // Town-bought supplies (ETH-173): issued to the first living party member with an ability that uses that reagent (else party[0]).
  for (const stock of config.townSupplies ?? []) {
    const recipient =
      state.party.map((id) => state.entities[id]).find((e) => e !== undefined && abilitiesOf(e).some((a) => a.reagent === stock.item)) ??
      state.entities[state.party[0] as number];
    if (recipient !== undefined) giveStock(state, recipient, [stock]);
  }
  // The Quartermaster's crate (ETH-187): one unidentified curiosity for the first member, rolled from the seed.
  const leader = state.entities[state.party[0] as number];
  if (config.startCrate === true && leader !== undefined) giveCrate(state, leader);
  // The run starts before turn 0's step, so events from setting up are not reported.
  startPartyStats(state, () => undefined);
  // The party arrives on the first floor too: talents that act on arrival (Lay of the Land, ETH-201) fire now, as on the stairs.
  for (const id of state.party) fireTrigger(state, state.entities[id as number] as Entity, TRIGGER_FLOOR_ENTERED.id, () => undefined);
  perceiveParty(state);
  return state;
}

/**
 * `count` distinct floor tiles to start the party on: the plan's `@` marks in row order, then the
 * nearest tiles to the first one (breadth-first, `DIRS_8` order) with no actor or feature on them.
 */
function startPositions(state: RunState, floorId: FloorId, plan: FloorPlan, count: number): Pos[] {
  const starts = [...plan.starts];
  if (starts.length === 0) {
    const up = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up');
    if (up === undefined) throw new Error('The first floor needs an @ start or up stairs');
    starts.push(up.pos);
  }
  if (starts.length >= count) return starts.slice(0, count);

  const terrain = Grid.wrap(getFloor(state, floorId).terrain);
  const taken = new Grid(terrain.width, terrain.height, 'u8');
  for (const p of starts) taken.set(p.x, p.y, 1);
  const queue: Pos[] = [starts[0] as Pos];
  for (let i = 0; i < queue.length && starts.length < count; i++) {
    const p = queue[i] as Pos;
    terrain.forEachNeighbor(p.x, p.y, (x, y) => {
      if (taken.get(x, y) === 1 || !isFirmGround(terrain.get(x, y))) return;
      taken.set(x, y, 1);
      queue.push({ x, y });
      const free = actorAt(state, floorId, { x, y }) === undefined && featureAt(state, floorId, { x, y }) === undefined;
      if (free && starts.length < count) starts.push({ x, y });
    });
  }
  if (starts.length < count) throw new Error(`No room on the first floor for ${count} adventurers`);
  return starts;
}
