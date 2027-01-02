/**
 * Death (ETH-060). A monster at 0 HP dies: it leaves the schedule and its floor (a corpse is not
 * an item), with a `died` event. A party member at 0 HP falls instead: the entity stays in the
 * run at 0 HP, out of the schedule and taking up no tile, and the run domain (ETH-062) notices
 * it after the action (`fell`, its log line) and ends the run as a wipe once nobody is left.
 * Either way a blow that kills emits `killed` with the killer and the victim.
 */
import { clonePlain } from '../../core';
import type { Pos } from '../../core';
import { findDef, MONSTERS, STATUSES, TRAPS } from '../../content';
import { getFloor, removeEntity } from '../entities';
import { dropGoods } from '../items/goods';
import { isInstanceTypeKnown, secretGear } from '../items/identify';
import { placeItem } from '../items/inventory';
import { nameField } from '../items/name';
import type { Emit, SimEvent } from '../events';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';
import { cutCooldownsOnKill } from '../abilities/killCut';
import { fireKillTriggers } from '../abilities/triggers';
import { clearPossession } from '../ai/types';
import { fireTrigger } from '../stats/effects';
import { onDeathsWake } from '../stats/cursedEffects';
import type { TriggerKindDef } from '../stats/types';
import { settleWarden } from '../run/fragments';
import { bountyKillFields } from '../quests/bountyKills';
import { settlePrize } from '../run/prize';
import { clampPartyVitals } from '../stats/getStat';
import { grantKillXp } from '../stats/leveling';
import type { StatusSource } from '../stats/types';
import { leaveCorpse } from './corpses';
import { isCompanion } from './companionParts';
import { FEATURE_GROVE_KEEPERS, FEATURE_MOURNING_CENSER } from '../../content';
import { witnessKeeperDeath } from '../floors/groveWitness';
import { companionName, monsterName, monsterThreat, namesOfIn, overlayOf, shownName, templatesField } from './overlay';
import { boltName, boltOf, boltOfDef } from './monsterPowers';
import { isHostile } from './rules';
// A cycle with `zones.ts`, which kills through here: both are only called, never read at load.
import { createGroundZone } from './zones';

/** Fired on the caster once for each actor (itself included) that a cast's direct heals restored HP to (ETH-461). */
export const TRIGGER_ABILITY_HEAL: TriggerKindDef = {
  id: 'trigger.ability_heal',
  name: 'Ability heal',
  description: 'When an ability the holder casts restores HP at once. Whoever was healed is the other party.',
  tags: [],
};

/**
 * The holder killed a foe (ETH-351): worn gear answers it. Party only, and whatever dealt the blow, like a `kill`
 * ability (`fireKillTriggers`).
 */
export const TRIGGER_KILL: TriggerKindDef = {
  id: 'trigger.kill',
  name: 'Kill',
  description: 'When the holder kills a foe.',
  tags: [],
};

/** The cause of a death nobody struck: what was left at 0 HP by a status, a trap, a trigger. */
export const UNKNOWN_CAUSE = 'combat.unknown';

/** What killed an actor: the cause's content id and the killer, if anyone. */
export interface DeathCause {
  cause: string;
  killer: Entity | null;
  /** The blow was a bolt from a distance (ETH-040). */
  ranged?: boolean;
  /** A status tick dealt the lethal damage. */
  status?: true;
  /** A keeper's delayed effect can kill after the keeper has fallen. */
  byKeeper?: true;
}

/**
 * What a killer is (ETH-075): a monster or an adventurer that struck the blow, a status that
 * wore the victim down, a trap (M4), or another effect source (an item's or bundle's damage).
 */
export type KillerKind = 'monster' | 'adventurer' | 'status' | 'trap' | 'other';

/** Who or what struck a creature down, as named in the `fell` event, the log and the run summary. */
export interface Killer {
  kind: KillerKind;
  /** The striker's entity id; `null` for a status, trap or other source. */
  id: EntityId | null;
  /** The content id: the striker's def, or the status, trap or bundle id. */
  def: string;
  /**
   * Its display name as content writes it: "Slate hound", "Poisoned", or an adventurer's name; a
   * templated monster's with its prefixes ("Venomous slate hound"), a named one's own (ETH-117).
   */
  name: string;
  /** `name` is a proper name ("Vell the Unbowed"): text uses no article and keeps its capitals. */
  proper?: true;
  /** The blow was a bolt; `bolt` is the bolt's name ("gob of bog-slime"), if the def has one. */
  ranged?: boolean;
  bolt?: string;
  /** For a status: who inflicted it, when known (`ActiveStatus.by`). */
  source?: { id: EntityId; def: string; name: string; kind: 'monster' | 'adventurer'; proper?: true };
}

/**
 * True when every party member has fallen: the moment the run domain ends the run as a wipe
 * (`settleRun`), so it agrees with `state.domains.run.end.outcome === 'wipe'` after the step.
 */
export function isPartyWiped(state: RunState): boolean {
  return state.party.length > 0 && state.party.every((id) => (state.entities[id]?.actor?.hp ?? 0) <= 0);
}

/**
 * The display name of an actor for events: an adventurer's name, or a monster's (`monsterName`:
 * its def's name with its templates' prefixes, or its own name, ETH-117).
 */
export function actorName(entity: Entity, state?: RunState): string {
  return state !== undefined && isCompanion(entity) ? companionName(state, entity).name : monsterName(entity);
}

/** An item a dying monster dropped (`died.drops`): its def, how many, and its name when that differs from the def's. */
export interface DroppedLoot {
  item: string;
  qty: number;
  name?: string;
  identified?: false;
}

/**
 * Settles the death of `victim`, which is at 0 HP: emits `killed` when someone struck the blow;
 * a monster also gets `died` and leaves the run, dropping what its overlay `carries` (ETH-117)
 * where it fell. A party member stays, fallen, for the run domain to report.
 */
export function killActor(state: RunState, victim: ActorEntity, emit: Emit, death: DeathCause): void {
  // Shoved onto a killing trap (ETH-046): whatever came to settle it, the trap is the cause.
  const shoved = victim.actor.trapKill;
  const { cause, killer, ranged, status }: DeathCause = shoved === undefined ? death : { cause: shoved.trap, killer: shoved.by === undefined ? null : (state.entities[shoved.by] ?? null) };
  const floor = victim.floor;
  const pos = { x: victim.pos.x, y: victim.pos.y };
  const inParty = state.party.includes(victim.id);
  const companion = isCompanion(victim);
  const keeperKill = killer?.groveKeeper !== undefined || death.byKeeper === true;
  delete victim.actor.queued;
  if (killer !== null) {
    const companionKiller = isCompanion(killer);
    const byParty = state.party.includes(killer.id) || companionKiller;
    const threat = companion ? 0 : monsterThreat(victim);
    // A hatched monster (ETH-416) or a Short Leash hunter (ETH-067) pays nothing, whoever kills it.
    const hatched = victim.monster?.hatched === true;
    const hunter = victim.monster?.hunter === true;
    emit({
      type: 'killed',
      killer: killer.id,
      killerDef: killer.def,
      byParty,
      ...(companionKiller ? { companionKiller: true as const } : {}),
      victim: victim.id,
      victimDef: victim.def,
      ...(companion ? { companionVictim: true as const } : {}),
      threat,
      floor,
      pos: { ...pos },
      ...(ranged === true ? { ranged: true } : {}),
      ...(status === true ? { status: cause } : {}),
      ...(hatched ? { hatched: true as const } : {}),
      ...(hunter ? { hunter: true as const } : {}),
      ...(byParty ? bountyKillFields(state, victim) : {}),
      ...namesOfIn(state, killer, victim),
    });
    // A mini-boss the party killed pays its Lost Chart or Fragments (ETH-300).
    if (byParty && !companion) settleWarden(state, victim.def, floor, pos, emit);
    // Kill XP (ETH-034, ETH-110): shared by the party members in the fight, if a member struck it.
    if (!keeperKill && !hatched && !hunter) grantKillXp(state, killer, victim, threat, emit);
    fireKillTriggers(state, killer, victim, emit);
    if (killer.adventurer !== undefined && killer.actor !== undefined && killer.actor.hp > 0) fireTrigger(state, killer, TRIGGER_KILL.id, emit, victim.id);
    cutCooldownsOnKill(state, killer, emit);
  }
  if (inParty) {
    settleFallen(state, victim, emit);
    return;
  }
  const shown = companion ? companionName(state, victim) : shownName(victim);
  const viewer = state.party[0] === undefined ? undefined : state.entities[state.party[0]];
  // Gear a monster carries starts unidentified like loot, so what it dropped says nothing (ETH-142).
  const carried = companion ? [] : (overlayOf(victim)?.carries ?? []).map(secretGear);
  const drops: DroppedLoot[] = carried.map((item) => ({
    item: item.def,
    qty: item.qty,
    ...nameField(state, item, viewer),
    ...(isInstanceTypeKnown(state, item) ? {} : { identified: false as const }),
  }));
  emit({
    type: 'died',
    actor: victim.id,
    def: victim.def,
    name: actorName(victim, state),
    ...(companion ? { companion: victim.companion.kind } : {}),
    cause,
    killer: killer?.id ?? null,
    ...(killer !== null && (MONSTERS.has(killer.def) || killer.groveKeeper !== undefined) ? { killerDef: killer.def, ...namesOfIn(state, killer) } : {}),
    floor,
    pos,
    ...(shown?.proper === true ? { proper: true as const } : {}),
    ...templatesField(victim),
    ...(drops.length === 0 ? {} : { drops }),
  });
  // A marked monster's prize (ETH-308) is paid whatever killed it, a status or a trap included.
  if (!keeperKill && !companion) settlePrize(state, victim, floor, pos, emit);
  witnessKeeperDeath(state, victim, emit);
  // A Short Leash hunter leaves none, so waiting for one never pays, a race that eats corpses included (ETH-067).
  if (!companion && victim.monster?.hunter !== true) leaveCorpse(state, victim);
  removeEntity(state, victim.id);
  const wakeFallen = onDeathsWake(state, victim, floor, pos, emit);
  for (const item of carried) placeItem(state, floor, pos, clonePlain(item));
  leaveDeathZone(state, victim, floor, pos, emit);
  for (const fallen of wakeFallen) killActor(state, fallen, emit, { cause: FEATURE_MOURNING_CENSER.id, killer: null });
}

/** What becomes of a party member who has just fallen, on every path to a fall. Safe to run again on the same body. */
function settleFallen(state: RunState, victim: ActorEntity, emit: Emit): void {
  clearPossession(victim);
  // They stay in the run, and a later death has its own cause.
  delete victim.actor.trapKill;
  // Contract items (Gather goods, ETH-027; a `recover` item, ETH-431) drop where the bearer fell, so someone can pick
  // them up. The rest stays on the body.
  dropGoods(state, victim, emit);
  clampPartyVitals(state);
}

/**
 * The ground a monster leaves where it falls (`MonsterDef.onDeath`, ETH-414). It only ever acts on
 * the other side, so its first pulse, which runs at once, can't kill another monster.
 */
function leaveDeathZone(state: RunState, victim: ActorEntity, floor: FloorId, pos: Pos, emit: Emit): void {
  const zone = MONSTERS.has(victim.def) ? MONSTERS.get(victim.def).onDeath : undefined;
  if (zone === undefined) return;
  createGroundZone(
    state,
    { floor, pos, ...zone, source: victim.def, faction: victim.actor.faction, owner: victim.id, affects: 'foes' },
    emit,
    false,
  );
}

/** The most recent damage to this victim in the reaping phase, if it was a lethal status tick. */
function lethalDamage(events: readonly SimEvent[], from: number, victim: EntityId): Extract<SimEvent, { type: 'damaged' }> | undefined {
  for (let i = events.length - 1; i >= from; i--) {
    const event = events[i];
    if (event?.type === 'revived' && event.actor === victim) return undefined;
    if (event?.type === 'damaged' && event.actor === victim) return event.lethal === true ? event : undefined;
  }
  return undefined;
}

/**
 * Settles monsters on `floorId` left at 0 HP by effects. The turn hooks also have the damage
 * events for status ticks, which can credit the applier before the run domain reports a fall.
 */
export function reapDead(state: RunState, floorId: FloorId, emit: Emit, events: readonly SimEvent[] = [], from = 0): void {
  if (state.floors[floorId] === undefined) return;
  const dead = getFloor(state, floorId)
    .entities.map((id) => state.entities[id])
    .filter((e): e is ActorEntity => e?.actor !== undefined && e.actor.hp <= 0);
  for (const victim of dead) {
    const lethal = lethalDamage(events, from, victim.id);
    const status = lethal?.status;
    if (status === undefined) {
      const by = lethal?.origin?.actor;
      const byKeeper = by != null && state.entities[by]?.groveKeeper !== undefined;
      if (!state.party.includes(victim.id)) killActor(state, victim, emit, { cause: UNKNOWN_CAUSE, killer: null, ...(byKeeper ? { byKeeper: true as const } : {}) });
      else settleFallen(state, victim, emit);
      continue;
    }
    const by = status.by;
    // A trap's fire on a shoved monster (ETH-046): the shover's kill, by the trap.
    if (by?.shover !== undefined) {
      const shover = state.entities[by.shover];
      killActor(state, victim, emit, { cause: by.def, killer: shover !== undefined && isHostile(shover, victim) ? shover : null });
      continue;
    }
    const applier = by === undefined ? undefined : state.entities[by.id];
    const killer = applier !== undefined && applier.def === by?.def && isHostile(applier, victim) ? applier : null;
    killActor(state, victim, emit, { cause: status.id, killer, status: true, ...(by?.def === FEATURE_GROVE_KEEPERS.id ? { byKeeper: true as const } : {}) });
  }
}

/**
 * The kind and display name of an actor that strikes or inflicts something: a monster's with its
 * overlay (ETH-117) while it is still in the run, else its def's.
 */
function striker(state: RunState, id: EntityId, def: string): { kind: 'monster' | 'adventurer'; name: string; proper?: true } {
  const entity = state.entities[id];
  if (entity !== undefined && entity.def === def) {
    if (entity.adventurer !== undefined) return { kind: 'adventurer', name: entity.adventurer.name };
    const shown = isCompanion(entity) ? companionName(state, entity) : shownName(entity);
    if (shown !== undefined) return { kind: 'monster', ...shown };
  }
  if (!MONSTERS.has(def)) return { kind: 'monster', name: def };
  const { name, unique } = MONSTERS.get(def);
  // A unique that is gone from the run is still called by its own name (ETH-288).
  return { kind: 'monster', name, ...(unique === true ? { proper: true as const } : {}) };
}

/**
 * What killed `victim` (at 0 HP), from the events since `events[from]` (the commands or the
 * action in which it fell): the blow that killed it (`killed`), else the last effect that hurt it
 * (`damaged`, with the exact status and applier for lethal ticks). `null`
 * when neither is there (HP set to 0 by something that says nothing). The run domain calls it
 * for `fell` (ETH-075).
 */
export function killerOf(state: RunState, victim: Entity, events: readonly SimEvent[], from: number): Killer | null {
  for (let i = events.length - 1; i >= from; i--) {
    const e = events[i] as SimEvent;
    if (e.type === 'killed' && e.victim === victim.id) {
      if (e.status !== undefined) return sourceKiller(state, e.status, { id: e.killer, def: e.killerDef });
      const who = striker(state, e.killer, e.killerDef);
      const entity = state.entities[e.killer];
      const boltDef = entity !== undefined && entity.def === e.killerDef ? boltOf(entity) : MONSTERS.has(e.killerDef) ? boltOfDef(MONSTERS.get(e.killerDef)) : undefined;
      const bolt = e.ranged === true && boltDef !== undefined ? boltName(boltDef) : undefined;
      return {
        kind: who.kind,
        id: e.killer,
        def: e.killerDef,
        name: who.name,
        ...(who.proper === true ? { proper: true as const } : {}),
        ...(e.ranged === true ? { ranged: true } : {}),
        ...(bolt === undefined ? {} : { bolt }),
      };
    }
    if (e.type === 'damaged' && e.actor === victim.id) {
      if (e.status === undefined) {
        // Ground left by a dead monster (ETH-414) is named for itself, not for the monster.
        const ground = e.origin?.kind === 'zone' && MONSTERS.has(e.source) ? MONSTERS.get(e.source).onDeath : undefined;
        return ground === undefined ? sourceKiller(state, e.source) : groundKiller(e.source, ground.name);
      }
      if (e.lethal === true) return sourceKiller(state, e.status.id, e.status.by);
    }
    if (e.type === 'revived' && e.actor === victim.id) break;
  }
  return null;
}

/** Ground left behind by a monster of `def`, as the killer: "killed by burning tallow". */
function groundKiller(def: string, name: string): Killer {
  return { kind: 'other', id: null, def, name };
}

/** A killer from an effect's source id: a status (with its inflicter, if known) or another def. */
function sourceKiller(state: RunState, source: string, by?: StatusSource): Killer {
  if (by?.ground !== undefined) return groundKiller(by.def, by.ground);
  // A trap is the cause, whether it struck the blow or set the fire that did (ETH-046).
  if (by?.trap !== undefined) return { kind: 'trap', id: null, def: by.def, name: by.trap };
  if (TRAPS.has(source)) return { kind: 'trap', id: null, def: source, name: TRAPS.get(source).name };
  if (STATUSES.has(source)) {
    const killer: Killer = { kind: 'status', id: null, def: source, name: STATUSES.get(source).name };
    if (by !== undefined) killer.source = { id: by.id, def: by.def, ...striker(state, by.id, by.def) };
    return killer;
  }
  return { kind: 'other', id: null, def: source, name: findDef(source)?.name ?? source };
}

/**
 * A monster's name with its article ("a slate hound", "an ashmite swarm"); an adventurer's or a
 * proper name ("Vell the Unbowed") as it is.
 */
function named(kind: 'monster' | 'adventurer', name: string, proper = false): string {
  if (kind === 'adventurer' || proper) return name;
  const lower = name.toLowerCase();
  return `${/^[aeiou]/.test(lower) ? 'an' : 'a'} ${lower}`;
}

/**
 * How someone died, as a predicate (ETH-075): "was slain by a slate hound", "was slain by a mire
 * toad’s gob of bog-slime", "died poisoned by a mire toad", or "fell" when nothing is known.
 * `present` is the log's tense ("is slain by…", "falls"). The floor goes after it.
 */
export function deathPredicate(killer: Killer | null, tense: 'past' | 'present' = 'past'): string {
  const past = tense === 'past';
  if (killer === null) return past ? 'fell' : 'falls';
  switch (killer.kind) {
    case 'monster':
    case 'adventurer': {
      const who = named(killer.kind, killer.name, killer.proper === true);
      return `${past ? 'was' : 'is'} slain by ${killer.ranged === true ? `${who}’s ${killer.bolt ?? 'bolt'}` : who}`;
    }
    case 'status': {
      const by = killer.source === undefined ? '' : ` by ${named(killer.source.kind, killer.source.name, killer.source.proper === true)}`;
      return `${past ? 'died' : 'dies'} ${killer.name.toLowerCase()}${by}`;
    }
    case 'trap':
      return `${past ? 'was' : 'is'} killed by ${named('monster', killer.name)}`;
    case 'other':
      return `${past ? 'was' : 'is'} killed by ${killer.name.toLowerCase()}`;
  }
}
