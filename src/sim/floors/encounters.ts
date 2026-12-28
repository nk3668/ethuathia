/**
 * Encounters (ETH-116): the feature part every usable thing in the dungeon shares, and what the
 * rest of the sim reads it with. Content is `ENCOUNTERS` (`src/content/encounters.ts`).
 *
 * - `encounterPlacement.ts`: the `floors.encounters` floor plan hook (fountains keep their own
 *   `gen.fountains` step in `fountains.ts`).
 * - `encounterOutcomes.ts`: the `interact` action and what each kind of outcome does.
 * - `encounterRules.ts`: the rule condition and action the AI uses one with.
 * - Here: the part, its rolls, who can reach and choose what, and the invariant.
 *
 * `rolled` and `data` are secret: the AI never reads them and the snapshot leaves them out.
 */
import { DRAUGHTS, ENCOUNTERS, tableEntries } from '../../content';
import type { EncounterChoiceDef, EncounterDef, EncounterOutcome, EncounterTableEntry } from '../../content';
import { clonePlain, DIRS_8, Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import type { RunCtx } from '../ai/types';
import { checkRequirement } from '../ai/requirements';
import { featureAt, getFloor } from '../entities';
import { fieldOfView, partyVisible } from '../perception';
import { livingKeepers } from './groveKeeperState';
import { lockReason } from './encounterLock';
import { registerInvariant } from '../invariants';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';

/** An encounter feature part. */
export type EncounterPart = Extract<NonNullable<Entity['feature']>, { kind: 'encounter' }>;

/** An entity with an encounter part. */
export type EncounterEntity = Entity & { feature: EncounterPart };

/** The id of the one implicit choice of a def with a single `outcome`. */
export const DEFAULT_CHOICE = 'default';

// ---------------------------------------------------------------------------------------------
// Making one

/** One row picked by weight. One draw. */
export function pickEntry(entries: readonly EncounterTableEntry[], rng: Rng): EncounterTableEntry {
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  if (total <= 0) throw new Error('An encounter table has nothing to pick');
  let roll = rng.int(1, total);
  for (const e of entries) {
    roll -= e.weight;
    if (roll <= 0) return e;
  }
  return entries.at(-1) as EncounterTableEntry;
}

/** The def's table rolled when the floor is built, if it has one. */
export function placementTable(def: EncounterDef): Extract<EncounterOutcome, { kind: 'table' }> | undefined {
  return def.outcome?.kind === 'table' && def.outcome.rollAt === 'placement' ? def.outcome : undefined;
}

/** A part with `rolled` results (a placement table) or, with none, `uses` uses (`null`: unlimited). */
export function encounterPart(encounter: string, uses: number | null, rolled: string[] = []): EncounterPart {
  return { kind: 'encounter', encounter, usesLeft: uses, used: 0, rolled };
}

/** A new part for `def`, rolling its number of uses and its placement table from `rng`. `uses` and `rolled` override the rolls. */
export function rollEncounterPart(def: EncounterDef, rng: Rng, given: { uses?: number; rolled?: readonly string[] } = {}): EncounterPart {
  const table = placementTable(def);
  if (table !== undefined && given.rolled !== undefined) return encounterPart(def.id, given.rolled.length, [...given.rolled]);
  const uses =
    given.uses ?? (def.uses === 'unlimited' ? null : typeof def.uses === 'number' ? def.uses : rng.int(def.uses.min, def.uses.max));
  if (table === undefined) return encounterPart(def.id, uses);
  const entries = tableEntries(table);
  return encounterPart(def.id, uses, Array.from({ length: uses ?? 0 }, () => pickEntry(entries, rng).id));
}

/**
 * The RNG a use draws from: the run seed, the floor, the tile and how often it has been used, so a
 * roll never moves another stream and doesn't depend on the turn or on entity ids.
 */
export function encounterUseRng(state: RunState, floorId: FloorId, pos: Pos, used: number): Rng {
  return new Rng(seedState(state.seed, `encounter-use/${floorId}/${pos.x},${pos.y}/${used}`));
}

// ---------------------------------------------------------------------------------------------
// Reading them

/** The encounter at `pos` on `floorId`, if there is one. */
export function encounterAt(state: RunState, floorId: FloorId, pos: Pos): EncounterEntity | undefined {
  const e = featureAt(state, floorId, pos);
  return e?.feature?.kind === 'encounter' ? (e as EncounterEntity) : undefined;
}

export const hasUses = (part: { usesLeft: number | null }): boolean => part.usesLeft === null || part.usesLeft > 0;

/** Steps between two tiles, diagonals counting as one. */
export function stepsBetween(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** True if someone standing at `from` can use an encounter of `def` at `pos`. */
export function inReach(def: EncounterDef, from: Pos, pos: Pos): boolean {
  return stepsBetween(from, pos) <= (def.reach === 'adjacent' ? 1 : 0);
}

/** Living providers known now. Their positions are never saved in party feature memory. */
export function visibleKeeperEncounters(state: RunState, actor: ActorEntity, ownView = false): EncounterEntity[] {
  const floor = getFloor(state, actor.floor);
  const grove = floor.section?.grove;
  if (grove === undefined || !state.party.includes(actor.id) || actor.actor.hp <= 0) return [];
  const keepers = livingKeepers(state, floor);
  if (keepers.length === 0) return [];
  const visible = ownView ? new Set(fieldOfView(state, actor).map((p) => p.y * floor.terrain.width + p.x)) : partyVisible(state, floor.id, true);
  return keepers.filter(({ pos }) =>
    visible instanceof Set ? visible.has(pos.y * floor.terrain.width + pos.x) : visible.get(pos.x, pos.y) === 1,
  ).map((keeper) => ({ ...keeper, feature: grove.offer }));
}

/** Every encounter usable from the actor (spent ones too): underfoot, then neighbours in DIRS_8 order. */
export function encountersInReach(state: RunState, actor: ActorEntity): EncounterEntity[] {
  const { floor: floorId, pos: from } = actor;
  const out: EncounterEntity[] = [];
  const keepers = visibleKeeperEncounters(state, actor, true);
  for (const d of [{ x: 0, y: 0 }, ...DIRS_8]) {
    const pos = { x: from.x + d.x, y: from.y + d.y };
    const e = encounterAt(state, floorId, pos) ?? keepers.find((keeper) => keeper.pos.x === pos.x && keeper.pos.y === pos.y);
    if (e !== undefined && ENCOUNTERS.has(e.feature.encounter) && inReach(ENCOUNTERS.get(e.feature.encounter), from, e.pos)) out.push(e);
  }
  return out;
}

/** What `interact` acts on: the encounter at `pos` if in reach, else the first in reach with uses left, else the first. */
export function encounterTarget(state: RunState, actor: ActorEntity, pos?: Pos, keeper?: EntityId): EncounterEntity | undefined {
  const near = encountersInReach(state, actor);
  if (keeper !== undefined || pos !== undefined) {
    return near.find((e) => (keeper === undefined || (e.groveKeeper !== undefined && e.id === keeper)) &&
      (pos === undefined || (e.pos.x === pos.x && e.pos.y === pos.y)));
  }
  return near.find((e) => hasUses(e.feature)) ?? near[0];
}

// ---------------------------------------------------------------------------------------------
// Choices

/** A def's choices; a single `outcome` is one choice named `default`. */
export function choicesOf(def: EncounterDef): readonly EncounterChoiceDef[] {
  return def.choices ?? [{ id: DEFAULT_CHOICE, label: def.name, outcome: def.outcome as EncounterOutcome }];
}

/** Why `actor` can't take `choice` now (its requirement or cost), or `null`. */
export function choiceBlocker(state: RunState, actor: ActorEntity, choice: EncounterChoiceDef): string | null {
  if (choice.requires !== undefined) {
    const ctx: RunCtx & { actor: ActorEntity } = { state, actor };
    if (!checkRequirement(ctx, choice.requires).ok) return 'The requirement is not met';
  }
  const gold = choice.cost?.gold ?? 0;
  if (gold > state.domains.items.gold) return `Needs ${gold} gold`;
  return null;
}

/**
 * The choice `actor` takes: `wanted` if named, else the def's default when it can be taken, else
 * the first that can. A string says why none can.
 */
export function pickChoice(state: RunState, actor: ActorEntity, def: EncounterDef, wanted?: string): EncounterChoiceDef | string {
  const locked = lockReason(state, def);
  if (locked !== null) return locked;
  const choices = choicesOf(def);
  if (wanted !== undefined) {
    const choice = choices.find((c) => c.id === wanted);
    return choice === undefined ? 'There is no such choice here' : (choiceBlocker(state, actor, choice) ?? choice);
  }
  const preferred = choices.find((c) => c.id === def.ai?.defaultChoice);
  const order = preferred === undefined ? choices : [preferred, ...choices];
  return order.find((c) => choiceBlocker(state, actor, c) === null) ?? (choiceBlocker(state, actor, order[0] as EncounterChoiceDef) as string);
}

// ---------------------------------------------------------------------------------------------
// What a possessing player is offered

/** The choices of the encounter a possessed adventurer can use now, for the choice picker. */
export interface InteractView {
  /** An `encounter.*` id. */
  encounter: string;
  pos: Pos;
  choices: { id: string; label: string; description?: string; gold?: number; blocker?: string }[];
}

/** One entry per possessed adventurer with an encounter in reach that offers several choices. */
export function interactViews(state: RunState): Record<EntityId, InteractView> {
  const out: Record<EntityId, InteractView> = {};
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor === undefined || e.actor.hp <= 0 || e.ai?.possessed !== true) continue;
    const actor = e as ActorEntity;
    const target = encounterTarget(state, actor);
    if (target === undefined || !hasUses(target.feature)) continue;
    const def = ENCOUNTERS.get(target.feature.encounter);
    if ((def.choices?.length ?? 0) < 2) continue;
    out[id] = {
      encounter: def.id,
      pos: { x: target.pos.x, y: target.pos.y },
      choices: choicesOf(def).map((c) => {
        const blocker = lockReason(state, def) ?? choiceBlocker(state, actor, c);
        return {
          id: c.id,
          label: c.label,
          ...(c.description === undefined ? {} : { description: c.description }),
          ...(c.cost?.gold === undefined ? {} : { gold: c.cost.gold }),
          ...(blocker === null ? {} : { blocker }),
        };
      }),
    };
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Invariants

/** Every encounter has a known def, sits under that def's feature, and holds valid use counts and rolls. */
registerInvariant('floors.encounters', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    const part = e.feature;
    if (part?.kind !== 'encounter') continue;
    const label = `encounter ${e.id}`;
    if (!ENCOUNTERS.has(part.encounter)) {
      problems.push(`${label} has unknown def "${part.encounter}"`);
      continue;
    }
    const def = ENCOUNTERS.get(part.encounter);
    if (e.def !== def.feature) problems.push(`${label} (${def.id}) has feature "${e.def}"`);
    const max = def.uses === 'unlimited' ? null : typeof def.uses === 'number' ? def.uses : def.uses.max;
    const left = part.usesLeft;
    if ((left === null) !== (max === null) || (left !== null && (!Number.isSafeInteger(left) || left < 0 || left > (max as number)))) {
      problems.push(`${label} (${def.id}) has ${String(left)} uses left`);
    }
    if (!Number.isSafeInteger(part.used) || part.used < 0) problems.push(`${label} has been used ${String(part.used)} times`);
    if (!Array.isArray(part.rolled)) {
      problems.push(`${label} has no list of rolls`);
      continue;
    }
    const table = placementTable(def);
    const ids = table === undefined ? undefined : new Set(tableEntries(table).map((t) => t.id));
    for (const id of part.rolled) if (ids?.has(id) !== true) problems.push(`${label} holds unknown roll "${id}"`);
    if (table !== undefined && part.rolled.length !== left) problems.push(`${label} holds ${part.rolled.length} rolls for ${String(left)} uses`);
  }
  return problems;
});

/** True if `outcomeId` of `def` is a draught, which the party can learn the taste of (ETH-094). */
export function isDraughtOutcome(def: EncounterDef, outcomeId: string): boolean {
  return def.outcome?.kind === 'table' && def.outcome.entries === 'draughts' && DRAUGHTS.has(outcomeId);
}

/** A copy of a part without its secrets, for the snapshot. */
export function publicFeature<T extends { kind: string }>(part: T): T {
  const copy = clonePlain(part) as T & { rolled?: unknown; data?: unknown; to?: unknown };
  // Where a fork's staircase leads would name the branch not taken (ETH-297).
  if (copy.kind === 'stairs') delete copy.to;
  if (copy.kind === 'encounter') {
    delete copy.rolled;
    delete copy.data;
  }
  return copy;
}
