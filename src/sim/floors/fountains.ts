/**
 * Fountains (ETH-072): a dungeon feature the party can drink from for a draught (content
 * `DRAUGHTS`): mending water, a short buff, a mild debuff, or nothing.
 *
 * - `gen.fountains` places 0–2 per generated floor and rolls the draughts each one holds from the
 *   floor's seeded RNG, so drinking itself draws no randomness and a fountain is the same however
 *   the run got there.
 * - `RunConfig.maxFountains` and the Dry Wells Omen (ETH-067) cap fountains per floor, the lower one winning
 *   (`fountainCap`); `planFloor` applies it after generation, so the rest of the floor doesn't change.
 * - A fountain is the encounter `encounter.fountain` (ETH-116): `interact` drinks from it
 *   (`encounterOutcomes.ts`), and `act.use_encounter` (`encounterRules.ts`) walks to the nearest
 *   known one that isn't dry or known to be harmful
 *   (ETH-094: skips any fountain whose last observed draught in `floors.observedFountains` has
 *   `outcome === 'bane'`, without peeking at untouched fountains' hidden draughts, explaining the
 *   skip in the trace) and drinks; `cond.hurt_no_healing`, here,
 *   is the baseline's reason to: HP below a share of the maximum and no healing potion carried.
 */
import { DRAUGHTS, healAmount, ITEMS } from '../../content';
import type { DraughtDef } from '../../content';
import type { Pos, Rng } from '../../core';
import { defineCondition } from '../ai/types';
import type { ConditionDef, ParamParser } from '../ai/types';
import { readParams } from '../gen/params';
import { roomTiles } from '../gen/roomGeometry';
import { defineGenStep } from '../gen/types';
import type { DraftRoom, FloorDraft, GenStepDef } from '../gen/types';
import type { FloorPlan } from '../floorText';
import { registerInvariant } from '../invariants';
import { isInstanceTypeKnown } from '../items/identify';
import { knownUseBlockedReason } from '../items/restrictions';
import { inventoryOf } from '../items/inventory';
import { getMemory } from '../perception';
import { encounterAt, encounterPart } from './encounters';
import type { EncounterEntity } from './encounters';
import { statValue } from '../stats/getStat';
import { dryWellsEffect } from '../stats/omenEffects';
import { DEFS, Terrain } from '../state';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';

/** The encounter id of a fountain. */
export const FOUNTAIN_ENCOUNTER = 'encounter.fountain';

// ---------------------------------------------------------------------------------------------
// The fountain table

/** One draught id from the weighted table of every `DRAUGHTS` def, in registry order. */
export function rollDraught(rng: Rng): string {
  const all = DRAUGHTS.all();
  const total = all.reduce((sum, d) => sum + d.weight, 0);
  if (total <= 0) throw new Error('There are no draughts to fill a fountain with');
  let roll = rng.int(1, total);
  for (const d of all) {
    roll -= d.weight;
    if (roll <= 0) return d.id;
  }
  return (all.at(-1) as DraughtDef).id;
}

// ---------------------------------------------------------------------------------------------
// gen.fountains

const fountains = defineGenStep({
  id: 'gen.fountains',
  name: 'Place fountains',
  description:
    'Puts a random number of fountains on free room tiles, each in a different room where it can, and fills each ' +
    'one with a few draughts rolled from the fountain table.',
  parse(raw) {
    const p = readParams(raw, {
      /** Fewest fountains on the floor. */
      min: { default: 0, min: 0, max: 20, integer: true },
      /** Most fountains on the floor. */
      max: { default: 2, min: 0, max: 20, integer: true },
      /** Fewest draughts a fountain holds before it runs dry. */
      minDraughts: { default: 2, min: 1, max: 20, integer: true },
      /** Most draughts a fountain holds. */
      maxDraughts: { default: 4, min: 1, max: 20, integer: true },
    });
    if (p.min > p.max) throw new RangeError(`min (${p.min}) is above max (${p.max})`);
    if (p.minDraughts > p.maxDraughts) throw new RangeError(`minDraughts (${p.minDraughts}) is above maxDraughts (${p.maxDraughts})`);
    return p;
  },
  run(draft: FloorDraft, p, rng) {
    const count = rng.int(p.min, p.max);
    if (count === 0 || draft.rooms.length === 0) return;
    const taken = new Set(draft.features.map((f) => f.pos.y * draft.terrain.width + f.pos.x));
    const free = (room: DraftRoom): Pos[] =>
      roomTiles(room).filter(
        (t) => draft.terrain.get(t.x, t.y) === Terrain.Floor && !taken.has(t.y * draft.terrain.width + t.x),
      );
    // Each fountain in a room that has none yet, while there are such rooms.
    const rooms = rng.shuffle([...draft.rooms]);
    for (let i = 0; i < count; i++) {
      const room = rooms[i % rooms.length] as DraftRoom;
      const tiles = free(room);
      if (tiles.length === 0) continue;
      const pos = rng.pick(tiles);
      const n = rng.int(p.minDraughts, p.maxDraughts);
      const draughts: string[] = [];
      for (let d = 0; d < n; d++) draughts.push(rollDraught(rng));
      draft.features.push({ def: DEFS.fountain, pos, feature: encounterPart(FOUNTAIN_ENCOUNTER, n, draughts) });
      taken.add(pos.y * draft.terrain.width + pos.x);
    }
  },
});

/** The floors domain's generation steps. */
export const FOUNTAIN_GEN_STEPS: readonly GenStepDef[] = [fountains];

/**
 * Keeps at most `max` fountains in `plan` (the first ones, in placement order), for
 * `RunConfig.maxFountains`. `undefined` keeps them all. Draws nothing, so the rest of the floor
 * is the same whatever the cap.
 */
export function capFountains(plan: FloorPlan, max: number | undefined): void {
  if (max === undefined) return;
  let kept = 0;
  plan.features = plan.features.filter((f) => f.feature.kind !== 'encounter' || f.feature.encounter !== FOUNTAIN_ENCOUNTER || kept++ < max);
}

/** The fountain cap a config asks for. Throws on anything but `undefined` or a whole number ≥ 0. */
export function configMaxFountains(max: number | undefined): number | undefined {
  if (max !== undefined && (!Number.isSafeInteger(max) || max < 0)) {
    throw new RangeError(`maxFountains must be a whole number of 0 or more, got ${String(max)}`);
  }
  return max;
}

/** The most fountains a floor of this run may hold: the lower of the config's cap and the Dry Wells Omen's, if either. */
export function fountainCap(state: RunState): number | undefined {
  const config = configMaxFountains(state.config.maxFountains);
  const omen = dryWellsEffect(state)?.maxFountains;
  return omen === undefined ? config : Math.min(omen, config ?? omen);
}

// ---------------------------------------------------------------------------------------------
// Reading fountains

/** The fountain at `pos` on `floorId`, if there is one. */
export function fountainAt(state: RunState, floorId: FloorId, pos: Pos): EncounterEntity | undefined {
  const e = encounterAt(state, floorId, pos);
  return e?.feature.encounter === FOUNTAIN_ENCOUNTER ? e : undefined;
}

/** Where the party remembers fountains that weren't dry when last seen on `floorId`, in tile order. */
export function knownFlowingFountains(state: RunState, floorId: FloorId): Pos[] {
  const memory = getMemory(state, floorId);
  const { width } = memory.terrain;
  const out: Pos[] = [];
  for (const key of Object.keys(memory.features)) {
    const i = Number(key);
    const f = memory.features[i]?.feature;
    if (f?.kind === 'encounter' && f.encounter === FOUNTAIN_ENCOUNTER && (f.usesLeft ?? 0) > 0) {
      out.push({ x: i % width, y: Math.floor(i / width) });
    }
  }
  return out;
}

/** True if `draughtId` is a known draught def whose outcome is harmful (`bane`, ETH-094). */
export function isHarmfulDraught(draughtId: string): boolean {
  return DRAUGHTS.has(draughtId) && DRAUGHTS.get(draughtId).outcome === 'bane';
}

/** The last draught id the party observed by drinking from `fountainId`, or `undefined` if untouched (ETH-094). */
export function observedFountainDraught(state: RunState, fountainId: EntityId): string | undefined {
  return state.domains.floors.observedFountains[fountainId];
}

/** True if the party has drunk from `fountainId` and its last observed draught was harmful (`bane`, ETH-094). */
export function isFountainKnownHarmful(state: RunState, fountainId: EntityId): boolean {
  const observed = observedFountainDraught(state, fountainId);
  return observed !== undefined && isHarmfulDraught(observed);
}

/** Lowercase draught names joined for a trace: "brackish water", "brackish water and bitter water". */
function draughtNames(ids: readonly string[]): string {
  const list = ids.map((id) => (DRAUGHTS.has(id) ? DRAUGHTS.get(id).name.toLowerCase() : id));
  return list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1) as string}`;
}

/** Trace phrase explaining why one or more fountains were skipped (ETH-094). */
export function describeSkippedFountains(draughtIds: readonly string[]): string {
  const verb = draughtIds.length === 1 ? 'is' : 'are';
  return `skipped fountain (${draughtNames(draughtIds)} ${verb} harmful)`;
}

/**
 * Whether `actor` carries a known healing potion: any pack entry whose type is known to the party
 * (ETH-044) and whose use heals its user (`healAmount`), matching `act.quaff_healing` (ETH-061).
 */
export function carriesHealingPotion(state: RunState, actor: ActorEntity): boolean {
  return inventoryOf(actor).some(
    (item) =>
      ITEMS.has(item.def) &&
      isInstanceTypeKnown(state, item) &&
      knownUseBlockedReason(state, actor, item) === null &&
      healAmount(ITEMS.get(item.def)) > 0,
  );
}

// ---------------------------------------------------------------------------------------------
// Conditions and rule actions

/** `cond.hurt_no_healing`'s params: HP below `below` percent of the maximum. */
export interface HurtParams {
  below: number;
}

const parseHurt: ParamParser<HurtParams> = (raw) => {
  if (raw === undefined || raw === null) return { below: 50 };
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
  const { below, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (below === undefined) return { below: 50 };
  if (typeof below !== 'number' || !Number.isFinite(below) || below <= 0 || below > 100) return '"below" must be a percentage above 0, up to 100';
  return { below };
};

/** HP under a share of the maximum, with no healing potion to drink instead. */
export const COND_HURT_NO_HEALING = defineCondition({
  id: 'cond.hurt_no_healing',
  name: 'Hurt, with no healing potion',
  description:
    'True when HP is below a share of the maximum (half, unless set) and the adventurer carries no healing potion.',
  parse: parseHurt,
  evaluate({ state, actor }, { below }) {
    const max = statValue(state, actor, 'hp');
    const hp = actor.actor.hp;
    if (hp <= 0 || hp * 100 >= max * below || carriesHealingPotion(state, actor)) return { ok: false, detail: '' };
    return { ok: true, detail: `HP ${hp}/${max}, below ${below}%, and no healing potion` };
  },
  describe: ({ below }) => `HP below ${below}% and no healing potion`,
});

export const FOUNTAIN_CONDITIONS: readonly ConditionDef[] = [COND_HURT_NO_HEALING];

// ---------------------------------------------------------------------------------------------
// Invariants

const isFountain = (e: Entity | undefined): boolean => e?.feature?.kind === 'encounter' && e.feature.encounter === FOUNTAIN_ENCOUNTER;

/**
 * No floor has more fountains than `fountainCap` allows, and `observedFountains` maps fountain
 * entities to known draught ids. `floors.encounters` checks each fountain's uses and draughts.
 */
registerInvariant('floors.fountains', (state) => {
  const problems: string[] = [];
  const max = fountainCap(state);
  const counts: Record<FloorId, number> = {};
  for (const e of Object.values(state.entities)) {
    if (isFountain(e)) counts[e.floor] = (counts[e.floor] ?? 0) + 1;
  }
  if (max !== undefined) {
    for (const [floor, n] of Object.entries(counts)) {
      if (n > max) problems.push(`floor "${floor}" has ${n} fountains, the config allows ${max}`);
    }
  }
  const observed = state.domains.floors.observedFountains;
  if (typeof observed !== 'object' || observed === null || Array.isArray(observed)) {
    problems.push('floors state has no observedFountains map');
  } else {
    for (const [key, draughtId] of Object.entries(observed)) {
      const entity = state.entities[Number(key)];
      if (entity === undefined || String(entity.id) !== key || !isFountain(entity)) {
        problems.push(`observedFountains references "${key}", which is not a fountain`);
      }
      if (typeof draughtId !== 'string' || !DRAUGHTS.has(draughtId)) {
        problems.push(`observedFountains for fountain ${key} holds unknown draught "${String(draughtId)}"`);
      }
    }
  }
  return problems;
});
