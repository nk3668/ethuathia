/**
 * Snapshots: the read-only view of a run that the UI draws from (docs/ARCHITECTURE.md §3.5).
 *
 * A snapshot holds only what the party knows: the terrain and features they remember, which
 * tiles are in view right now, and the actors standing on those tiles. Everything in it is a
 * fresh copy, so it shares no object with the `RunState` it came from and later steps never
 * change it. It is plain data, so a worker host can post it as it is.
 */
import { castBlocker } from './abilities/cast';
import { abilitiesOf, cooldownLeft, resolveAbility, usedOnThisFloor } from './abilities/state';
import { clonePlain } from '../core';
import type { Pos } from '../core';
import { lockReason } from './floors/encounterLock';
import { publicFeature } from './floors/encounters';
import { stairsSign } from './floors/forkSigns';
import { forkView } from './floors/routeOrder';
import type { ForkView } from './floors/routeOrder';
import type { StairsSign } from './floors/forkSigns';
import { getFloor } from './entities';
import { explored, getMemory, partyVisible } from './perception';
import type { Explored } from './perception';
import { ENCOUNTERS, MAX_HABITS } from '../content';
import type { Intent, TacticPicks } from './ai/types';
import type { DomainSnapshots } from './domain';
import { domainSnapshots } from './domains';
import type { ActorEntity, EntityId, Faction, FeaturePart, FloorId, RunState } from './state';
import { statValue } from './stats/getStat';
import { statusViews } from './stats/statuses';
import type { StatusView } from './stats/types';
import { actorName } from './combat/death';
import { monsterTint } from './combat/overlay';
import { isBoss, isElite } from './combat/boss';

/**
 * What a snapshot should show. With neither field set, the floor of the first living party
 * member, or of the first party member if none is alive.
 */
export interface ViewOptions {
  /** The floor to show. The floor must have been built. Wins over `follow`. */
  floor?: FloorId;
  /**
   * Show the floor this entity is on. The UI passes the selected adventurer, so the map follows
   * them up and down the stairs. Ignored if there is no such entity.
   */
  follow?: EntityId;
}

/** A feature as the party remembers it. On tiles in view this is also how it is now. */
export interface FeatureView {
  pos: Pos;
  /** Content id, e.g. `feature.door`. */
  def: string;
  /** An encounter's `rolled` results and `data` are secret, so they are left out. */
  feature: PublicFeature;
  /** True for one known only from a map (ETH-307): its tile has not been seen. */
  mapped?: true;
  /** True for a trap the Tripwire Ledger marked (ETH-046) on a tile not seen yet. */
  marked?: true;
  /** True for an encounter a living monster keeps locked (ETH-312). */
  locked?: true;
  /** On a fork's staircase down (ETH-413): what its sign says, or `null` while nobody has seen either one. */
  sign?: StairsSign | null;
  /** True on the staircase the player has ordered the party down (ETH-418). */
  ordered?: true;
}

/** A feature part without its secrets. */
export type PublicFeature = FeaturePart extends infer P ? (P extends FeaturePart ? Omit<P, 'rolled' | 'data' | 'to'> : never) : never;

/** An actor the party can see right now. */
export interface ActorView {
  id: EntityId;
  /** Content id, e.g. `actor.adventurer`. */
  def: string;
  pos: Pos;
  faction: Faction;
  /** A visible Grove resident on the party's side. */
  groveKeeper?: true;
  /** An adventurer's name, or a monster's (`monsterName`: its kind with its templates' prefixes, or its own name, ETH-117). */
  name: string;
  hp: number;
  maxHp: number;
  /** A monster's MP and its pool, when it has one (ETH-228); left out otherwise. */
  mp?: number;
  maxMp?: number;
  /** A templated monster's map color (`glyphTint`, ETH-117), drawn instead of its def's. */
  tint?: string;
  /** True while a monster sleeps (ETH-097): the map draws it as a `z`. Left out when awake. */
  asleep?: true;
  /** True for a sleeper that only damage or its section's bell wakes (ETH-306). Set with `asleep`. */
  dormant?: true;
  /** A monster's map rank (ETH-254): `boss` for a def with the boss flag, `elite` for a non-boss with an elite tier; left out otherwise. Read-only: the map draws a mark from it. */
  rank?: 'boss' | 'elite';
  /** Set on a seen monster whose death pays a prize (ETH-308): a Trial Hall's champion, which carries no gear. */
  prize?: true;
  /** A monster another one hatched (ETH-416): its death pays nothing. */
  hatched?: true;
  /** A Short Leash hunter (ETH-067): its death pays nothing. */
  hunter?: true;
  /** Active timed statuses on this actor, omitted when none (ETH-199). */
  statuses?: StatusView[];
}

/** The shown floor, fog applied. */
export interface FloorView {
  id: FloorId;
  depth: number;
  width: number;
  height: number;
  /**
   * One byte per tile, row by row (`y * width + x`): 0 for a tile the party has never seen,
   * otherwise 1 + the `Terrain` code they last saw there (look it up in `TERRAIN_IDS`).
   */
  terrain: Uint8Array;
  /** One byte per tile: 1 if a living party member on this floor can see it now, else 0. */
  visible: Uint8Array;
  /**
   * On a mapped floor (ETH-307), one byte per tile as `terrain`, for tiles not seen that the map shows; 0
   * elsewhere. Left out on every other floor.
   */
  mapped?: Uint8Array;
  /** Remembered features, in tile order, then any a map shows. Tiles out of view may have changed since. */
  features: FeatureView[];
  /** Actors on tiles in view, in id order. Monsters out of view are not listed. */
  actors: ActorView[];
  /** How much of the floor's floor tiles the party has seen (see `explored`). */
  explored: Explored;
  /** A fork the player can give an order at now (ETH-418): a staircase known, signs read, route not settled, not heading out. */
  fork?: ForkView;
}

/** A party member's card. */
export interface PartyMemberView {
  id: EntityId;
  name: string;
  classId: string;
  raceId: string;
  floor: FloorId;
  pos: Pos;
  alive: boolean;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  /** The rule behind its current goal, shown as its intent; `null` before its first decision. */
  intent: Intent | null;
  /** Its tactics picks (ETH-196): the party's stance and formation and its own role, range, focus and habits; `null` for an actor with none. */
  tactics: TacticPicks | null;
  /** Its class abilities and where each stands (ETH-037); empty for a class with none. */
  abilities: AbilityView[];
  /** Active talent ranks (ETH-088). Empty object when none are spent. */
  talents: Record<string, number>;
  /** True while the player possesses it (ETH-066). */
  possessed: boolean;
  /** True when it is possessed and its turn is waiting for the player's command. */
  awaitingInput: boolean;
}

/** One of an adventurer's abilities: `cooldown` turns left (0 when ready), resolved reach/cost, and whether a once-per-floor trigger is spent (ETH-037, ETH-206). */
export interface AbilityView {
  id: string;
  cooldown: number;
  mp: number;
  range: number;
  radius: number;
  maxCooldown: number;
  /** True for one that fires by itself (a kill, an ally about to fall) rather than being chosen. */
  triggered: boolean;
  /** Present when a `oncePerFloor` triggered ability has already fired on the actor's current floor (ETH-206). */
  usedThisFloor?: true;
  /** Why the adventurer can't cast it right now (the sim's own castBlocker: silence, cooldown, MP, a missing ranged weapon, anything added later), or absent when it can; never set for a triggered one. */
  blocker?: string;
}

export interface Snapshot {
  /** The game turn (`RunState.turn`) it was taken on. */
  turn: number;
  /** The run's seed, for display and bug reports. */
  seed: number;
  floor: FloorView;
  /** The party, in party order, including members who have died but are still in the state. */
  party: PartyMemberView[];
  /** How many habits each adventurer may carry this run (`RunConfig.habitSlots`, ETH-194), for the tactics panel. */
  habitSlots: number;
  /**
   * Each domain's slice, keyed by domain (`snapshot.domains.combat`), from its snapshot builder.
   * Per-member data goes in a domain's slice keyed by entity id, not in `PartyMemberView`.
   */
  domains: DomainSnapshots;
}

/**
 * The UI's view of `state` from the party's point of view. Changes nothing, and nothing in the
 * result is shared with `state`.
 */
export function snapshot(state: RunState, view: ViewOptions = {}): Snapshot {
  const followed = view.follow === undefined ? undefined : state.entities[view.follow]?.floor;
  const floor = view.floor ?? followed ?? shownFloor(state);
  return {
    turn: state.turn,
    seed: state.seed,
    floor: floorView(state, floor),
    party: state.party.flatMap((id) => memberView(state, id)),
    habitSlots: state.config.habitSlots ?? MAX_HABITS,
    domains: domainSnapshots({ state, floor }),
  };
}

/** The floor of the first living party member, or of the first member, or the entry floor. */
function shownFloor(state: RunState): FloorId {
  const members = state.party.map((id) => state.entities[id]).filter((e) => e !== undefined);
  const living = members.find((e) => e.actor !== undefined && e.actor.hp > 0);
  return (living ?? members[0])?.floor ?? state.dungeon.entry;
}

/** A fork staircase's `sign` field, or nothing for any other feature. */
function signOf(state: RunState, floorId: FloorId, part: FeaturePart): { sign?: StairsSign | null } {
  const sign = stairsSign(state, floorId, part);
  return sign === undefined ? {} : { sign };
}

function floorView(state: RunState, floorId: FloorId): FloorView {
  const floor = getFloor(state, floorId);
  const memory = getMemory(state, floorId);
  const { width, height } = floor.terrain;
  const visible = partyVisible(state, floorId).cells as Uint8Array;
  const fork = forkView(state, floorId);
  const ordered = fork === undefined || fork.order === null ? undefined : fork.branches[fork.order === 'alternate' ? 1 : 0].stratum;
  /** Marks the ordered staircase, known by the stratum its sign names. */
  const orderOf = ({ sign }: { sign?: StairsSign | null }): { ordered?: true } => (ordered !== undefined && sign?.stratum === ordered ? { ordered: true } : {});

  const features: FeatureView[] = Object.keys(memory.features)
    .map(Number)
    .sort((a, b) => a - b)
    .map((i) => {
      const remembered = memory.features[i];
      if (remembered === undefined) throw new Error(`Missing remembered feature ${i}`);
      const part = remembered.feature;
      // A lock is read now, not from memory (ETH-312): the party is told when a monster dies.
      const locked = part.kind === 'encounter' && ENCOUNTERS.has(part.encounter) && lockReason(state, ENCOUNTERS.get(part.encounter)) !== null;
      const signed = signOf(state, floorId, part);
      const marked = part.kind === 'trap' && memory.terrain.cells[i] === 0 ? { marked: true as const } : {};
      return { pos: { x: i % width, y: Math.floor(i / width) }, def: remembered.def, feature: publicFeature(part), ...marked, ...(locked ? { locked: true as const } : {}), ...signed, ...orderOf(signed) };
    });

  // A map's features and terrain (ETH-307), on tiles not seen.
  let mapped: Uint8Array | undefined;
  if (memory.mapped !== undefined) {
    const seen = memory.terrain.cells;
    mapped = (memory.mapped.terrain.cells as Uint8Array).slice();
    for (let i = 0; i < mapped.length; i++) if (seen[i] !== 0) mapped[i] = 0;
    for (const [key, { def, feature }] of Object.entries(memory.mapped.features)) {
      const i = Number(key);
      const signed = signOf(state, floorId, feature);
      if (seen[i] === 0) features.push({ pos: { x: i % width, y: Math.floor(i / width) }, def, feature: publicFeature(feature), mapped: true, ...signed, ...orderOf(signed) });
    }
  }

  const actors: ActorView[] = [];
  const keeperSight = floor.section?.grove === undefined ? null : partyVisible(state, floorId, true).cells;
  for (const id of [...floor.entities].sort((a, b) => a - b)) {
    const e = state.entities[id];
    if (e?.actor === undefined || visible[e.pos.y * width + e.pos.x] !== 1) continue;
    if (e.groveKeeper !== undefined && keeperSight?.[e.pos.y * width + e.pos.x] !== 1) continue;
    const tint = monsterTint(e);
    const statuses = statusViews(e);
    const maxMp = e.monster === undefined ? 0 : statValue(state, e, 'mp');
    actors.push({
      id: e.id,
      def: e.def,
      pos: { x: e.pos.x, y: e.pos.y },
      faction: e.actor.faction,
      ...(e.groveKeeper === undefined ? {} : { groveKeeper: true as const }),
      name: actorName(e, state),
      hp: e.actor.hp,
      maxHp: statValue(state, e, 'hp'),
      ...(maxMp > 0 ? { mp: e.actor.mp, maxMp } : {}),
      ...(tint === undefined ? {} : { tint }),
      ...(e.monster?.asleep === true ? { asleep: true as const } : {}),
      ...(e.monster?.dormant === true ? { dormant: true as const } : {}),
      ...(isBoss(e) ? { rank: 'boss' as const } : isElite(e) ? { rank: 'elite' as const } : {}),
      ...(e.monster?.prize !== undefined ? { prize: true as const } : {}),
      ...(e.monster?.hatched === true ? { hatched: true as const } : {}),
      ...(e.monster?.hunter === true ? { hunter: true as const } : {}),
      ...(statuses.length === 0 ? {} : { statuses }),
    });
  }

  return {
    id: floor.id,
    depth: floor.depth,
    width,
    height,
    terrain: (memory.terrain.cells as Uint8Array).slice(),
    visible,
    ...(mapped === undefined ? {} : { mapped }),
    features,
    ...(fork === undefined ? {} : { fork }),
    actors,
    explored: explored(state, floorId),
  };
}

/** A party member's card, or none if its entity is gone or is not an adventurer. */
function memberView(state: RunState, id: EntityId): PartyMemberView[] {
  const e = state.entities[id];
  if (e?.actor === undefined || e.adventurer === undefined) return [];
  const { actor, adventurer } = e;
  const intent = e.ai?.memory.intent;
  const view: PartyMemberView = {
    id,
    name: adventurer.name,
    classId: adventurer.classId,
    raceId: adventurer.raceId,
    floor: e.floor,
    pos: { x: e.pos.x, y: e.pos.y },
    alive: actor.hp > 0,
    hp: actor.hp,
    maxHp: statValue(state, e, 'hp'),
    mp: actor.mp,
    maxMp: statValue(state, e, 'mp'),
    intent: intent ? clonePlain(intent) : null,
    tactics: e.ai?.tactics === undefined ? null : clonePlain(e.ai.tactics),
    abilities: abilitiesOf(e).map((def) => {
      const res = resolveAbility(state, e as ActorEntity, def);
      const blocker = castBlocker(e as ActorEntity, def, res, state);
      return {
        id: def.id,
        cooldown: cooldownLeft(e, def.id),
        mp: res.mp,
        range: res.range,
        radius: res.radius,
        maxCooldown: res.cooldown,
        triggered: def.trigger !== undefined,
        ...(def.trigger === undefined && blocker !== null ? { blocker } : {}),
        ...(def.oncePerFloor === true && usedOnThisFloor(e as ActorEntity, def.id) ? { usedThisFloor: true as const } : {}),
      };
    }),
    talents: adventurer.talents === undefined ? {} : { ...adventurer.talents },
    possessed: e.ai?.possessed === true && actor.hp > 0,
    awaitingInput: e.ai?.possessed === true && actor.hp > 0 && actor.queued === undefined,
  };
  return [view];
}
