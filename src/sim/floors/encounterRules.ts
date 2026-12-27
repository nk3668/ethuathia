/**
 * How the AI uses encounters (ETH-116): `cond.encounter_known` and `act.use_encounter`. The
 * baseline's `cond.hurt_no_healing → act.use_encounter { kinds: ['encounter.fountain'] }` is the
 * fountain rule (ETH-072).
 *
 * Both read only what the party knows: where encounters are, whether they had uses left when last
 * seen, and the last draught tasted from each fountain (ETH-094). Never `rolled` or `data`.
 */
import { encounterArticle, ENCOUNTERS } from '../../content';
import type { EncounterDef } from '../../content';
import { DIRS_8, Grid } from '../../core';
import type { Pos } from '../../core';
import { aiPathGrid, followMap } from '../ai/navigate';
import { defineCondition, defineRuleAction } from '../ai/types';
import type { AiCtx, ConditionDef, ParamParser, ResolveResult, RuleActionDef } from '../ai/types';
import { buildGoalMap, UNREACHABLE, turnsTo } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { getMemory, rememberedTerrain } from '../perception';
import { isWalkable } from '../state';
import type { ActorEntity, FloorId, RunState } from '../state';
import { lockReason } from './encounterLock';
import { encounterAt, encountersInReach, encounterTarget, hasUses, inReach, pickChoice, visibleKeeperEncounters } from './encounters';
import { temperChoice } from './temper';
import { visitBar } from './sectionBar';
import { describeSkippedFountains, isHarmfulDraught, observedFountainDraught } from './fountains';

/** Which encounters a rule is about: these ids, or left out, every one the AI wants (`ai.desire` above 0). */
export interface KindsParams {
  kinds?: string[];
}

export interface UseEncounterParams extends KindsParams {
  /** The choice to take; left out, the encounter's default. */
  choice?: string;
  /** The most turns of walking it is worth; left out, any distance. */
  maxDetour?: number;
}

function readParams(raw: unknown, allowed: readonly string[]): UseEncounterParams | string {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
  const unknown = Object.keys(raw).find((k) => !allowed.includes(k));
  if (unknown !== undefined) return `Unknown parameter "${unknown}"`;
  const { kinds, choice, maxDetour } = raw as Record<string, unknown>;
  if (kinds !== undefined && (!Array.isArray(kinds) || kinds.length === 0 || !kinds.every((k) => typeof k === 'string'))) {
    return '"kinds" must be a list of encounter ids';
  }
  if (choice !== undefined && typeof choice !== 'string') return '"choice" must be a choice id';
  if (maxDetour !== undefined && (typeof maxDetour !== 'number' || !Number.isInteger(maxDetour) || maxDetour < 0)) {
    return '"maxDetour" must be a whole number of turns';
  }
  return {
    ...(kinds === undefined ? {} : { kinds: [...(kinds as string[])] }),
    ...(choice === undefined ? {} : { choice }),
    ...(maxDetour === undefined ? {} : { maxDetour: maxDetour as number }),
  };
}

const parseKinds: ParamParser<KindsParams> = (raw) => readParams(raw, ['kinds']);
const parseUse: ParamParser<UseEncounterParams> = (raw) => readParams(raw, ['kinds', 'choice', 'maxDetour']);

function wanted(def: EncounterDef, kinds: readonly string[] | undefined): boolean {
  return kinds === undefined ? (def.ai?.desire ?? 1) > 0 : kinds.includes(def.id);
}

/** A remembered encounter that had uses left when last seen. */
interface Known {
  pos: Pos;
  def: EncounterDef;
  /** The harmful draught last tasted there (ETH-094), if that was the last one. */
  harmful: string | undefined;
}

/** The harmful draught the party last tasted from the encounter at `pos`, if its last was harmful. */
function harmfulAt(state: RunState, floorId: FloorId, pos: Pos): string | undefined {
  const entity = encounterAt(state, floorId, pos);
  const observed = entity === undefined ? undefined : observedFountainDraught(state, entity.id);
  return observed !== undefined && isHarmfulDraught(observed) ? observed : undefined;
}

/** The wanted encounters the party remembers on `floorId` with uses left, in tile order. */
function remembered(state: RunState, actor: ActorEntity, kinds: readonly string[] | undefined, within?: TileTest, barred = visitBar(state, actor, 'errand')): Known[] {
  const floorId = actor.floor;
  const memory = getMemory(state, floorId);
  const { width } = memory.terrain;
  const out: Known[] = [];
  for (const key of Object.keys(memory.features)) {
    const i = Number(key);
    const part = memory.features[i]?.feature;
    if (part?.kind !== 'encounter' || !hasUses(part) || !ENCOUNTERS.has(part.encounter)) continue;
    const def = ENCOUNTERS.get(part.encounter);
    if (!wanted(def, kinds)) continue;
    const pos = { x: i % width, y: Math.floor(i / width) };
    if (barred?.(pos.x, pos.y) === true || within?.(pos.x, pos.y) === false) continue;
    out.push({ pos, def, harmful: harmfulAt(state, floorId, pos) });
  }
  for (const e of visibleKeeperEncounters(state, actor)) {
    const def = ENCOUNTERS.get(e.feature.encounter);
    const { pos } = e;
    if (hasUses(e.feature) && wanted(def, kinds) && barred?.(pos.x, pos.y) !== true && within?.(pos.x, pos.y) !== false) {
      out.push({ pos, def, harmful: undefined });
    }
  }
  return out;
}

/** The tiles to stand on to use `k`: its own, and for an adjacent reach the walkable ones beside it. */
function standingTiles(state: RunState, floorId: FloorId, k: Known): Pos[] {
  if (k.def.reach === 'on') return [k.pos];
  const memory = getMemory(state, floorId);
  const grid = Grid.wrap(memory.terrain);
  const beside = DIRS_8.map((d) => ({ x: k.pos.x + d.x, y: k.pos.y + d.y })).filter((p) => {
    if (!grid.inBounds(p.x, p.y)) return false;
    const terrain = rememberedTerrain(memory, p);
    return terrain !== null && isWalkable(terrain);
  });
  return [k.pos, ...beside];
}

/** "a fountain", or "something" for a mix of kinds. */
function nounOf(defs: readonly EncounterDef[]): string {
  const names = new Set(defs.map((d) => d.name.toLowerCase()));
  const [def] = defs;
  if (names.size !== 1 || def === undefined) return 'something';
  return `${encounterArticle(def)} ${def.name.toLowerCase()}`;
}

/** "a fountain is known", "the grove keepers are known". */
function knownText(defs: readonly EncounterDef[]): string {
  const noun = nounOf(defs);
  return `${noun} ${noun !== 'something' && defs[0]?.plural === true ? 'are' : 'is'} known`;
}

/** The one def a rule names, if it names exactly one. */
function onlyKind(kinds: readonly string[] | undefined): EncounterDef | undefined {
  const [id] = kinds ?? [];
  return kinds?.length === 1 && id !== undefined && ENCOUNTERS.has(id) ? ENCOUNTERS.get(id) : undefined;
}

type TileTest = (x: number, y: number) => boolean;

/** Whether the party remembers an encounter of `kinds` with uses left, on a tile `within` accepts, that `actor` may go for. */
export function knowsUsable(state: RunState, actor: ActorEntity, kinds: readonly string[] | undefined, within: TileTest): boolean {
  return remembered(state, actor, kinds, within).length > 0;
}

/**
 * Changes the grid a walk to an encounter is planned on, and says why for the trace (ETH-383: the
 * section reward steers round remembered threats). Plain use takes the grid as it is.
 */
type Steer = (ctx: AiCtx, paths: PathGrid) => string | null;

/**
 * Whether `ctx.actor` could use a remembered encounter of `kinds` on a tile `within` accepts: in
 * reach, or with a way to it on the grid `resolveUse` walks. It does not apply `visitBar`: the
 * caller asks before the visit's stage opens the section to errands (ETH-383).
 */
export function canReachUsable(ctx: AiCtx, kinds: readonly string[], within: TileTest, steer: Steer): boolean {
  const { state, actor } = ctx;
  // A locked one counts (ETH-312): the party stays to get it open.
  const known = remembered(state, actor, kinds, within, null).filter(
    (k) => k.harmful === undefined && (lockReason(state, k.def) !== null || typeof pickChoice(state, actor, k.def, undefined) !== 'string'),
  );
  if (known.length === 0) return false;
  if (known.some((k) => inReach(k.def, actor.pos, k.pos))) return true;
  const paths = aiPathGrid(ctx);
  steer(ctx, paths);
  return buildGoalMap(paths, known.flatMap((k) => standingTiles(state, actor.floor, k))).get(actor.pos.x, actor.pos.y) !== UNREACHABLE;
}

/**
 * Use what is in reach, else walk to the nearest known one. `within` keeps it to some of the floor's
 * tiles, and `steer` changes the grid walked on (both ETH-383).
 */
export function resolveUse(ctx: AiCtx, params: UseEncounterParams, within?: TileTest, steer?: Steer): ResolveResult {
  const { state, actor } = ctx;
  const skipped: string[] = [];
  const note = (id: string) => {
    if (!skipped.includes(id)) skipped.push(id);
  };

  const barred = visitBar(state, actor, 'errand');
  for (const here of encountersInReach(state, actor)) {
    if (!hasUses(here.feature) || barred?.(here.pos.x, here.pos.y) === true || within?.(here.pos.x, here.pos.y) === false) continue;
    const def = ENCOUNTERS.get(here.feature.encounter);
    if (!wanted(def, params.kinds)) continue;
    const harmful = harmfulAt(state, actor.floor, here.pos);
    if (harmful !== undefined) {
      note(harmful);
      continue;
    }
    const tempering = params.choice === undefined ? temperChoice(state, actor, def) : null;
    const choice = pickChoice(state, actor, def, params.choice ?? tempering?.id);
    if (typeof choice === 'string') continue;
    const needsPos = here.groveKeeper !== undefined || encounterTarget(state, actor)?.id !== here.id;
    return {
      request: {
        id: 'interact',
        ...(def.choices === undefined ? {} : { choice: choice.id }),
        ...(needsPos ? { pos: { x: here.pos.x, y: here.pos.y } } : {}),
        ...(here.groveKeeper === undefined ? {} : { keeper: here.id }),
      },
      detail: `${def.verb.gerund} the ${def.name.toLowerCase()}${tempering === null ? '' : ` (${tempering.why})`}`,
    };
  }

  const known = remembered(state, actor, params.kinds, within).filter(
    (k) => !inReach(k.def, actor.pos, k.pos) && typeof pickChoice(state, actor, k.def, params.choice) !== 'string',
  );
  if (known.length === 0 && skipped.length === 0) return null;

  const paths = aiPathGrid(ctx);
  const steered = steer?.(ctx, paths) ?? null;
  const safe = known.filter((k) => k.harmful === undefined);
  const safeMap = safe.length > 0 ? buildGoalMap(paths, safe.flatMap((k) => standingTiles(state, actor.floor, k))) : null;
  let safeCost = safeMap === null ? UNREACHABLE : safeMap.get(actor.pos.x, actor.pos.y);
  if (params.maxDetour !== undefined && safeCost > params.maxDetour) safeCost = UNREACHABLE;

  for (const k of known) {
    if (k.harmful === undefined) continue;
    const cost = buildGoalMap(paths, standingTiles(state, actor.floor, k)).get(actor.pos.x, actor.pos.y);
    if (cost !== UNREACHABLE && (safeCost === UNREACHABLE || cost <= safeCost)) note(k.harmful);
  }

  const skippedNote = skipped.length > 0 ? describeSkippedFountains(skipped) : undefined;
  if (safeMap !== null && safeCost !== UNREACHABLE) {
    const away = turnsTo(paths, safeMap, actor.pos, safeCost);
    const base = `heading for ${nounOf(safe.map((k) => k.def))}, ${away} ${away === 1 ? 'turn' : 'turns'} away`;
    const step = followMap(ctx, paths, safeMap, base);
    if (step === null) return skippedNote === undefined ? null : { skipped: skippedNote };
    const why = [skippedNote, steered].filter((n) => n !== undefined && n !== null).join('; ');
    return why === '' ? step : { ...step, skipped: why };
  }

  return skippedNote === undefined ? null : { skipped: skippedNote };
}

/** Walk to the nearest known encounter of the kinds asked for and use it. */
export const ACT_USE_ENCOUNTER = defineRuleAction({
  id: 'act.use_encounter',
  name: 'Use something in the dungeon',
  description:
    'Walk to the nearest thing on this floor that the party has seen and that can still be used, such as a fountain, ' +
    'and use it. Skips any fountain whose last tasted draught was harmful. Can’t be done before one is found.',
  parse: parseUse,
  resolve: resolveUse,
  // The trace names the thing: "Drink from a fountain".
  label: ({ kinds }) => {
    const def = onlyKind(kinds);
    if (def === undefined) return undefined;
    const text = `${def.verb.base} ${nounOf([def])}`;
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  },
  describe: ({ kinds }) => {
    const def = onlyKind(kinds);
    return def === undefined ? 'use the nearest thing worth using' : `${def.verb.base} the nearest ${def.name.toLowerCase()}`;
  },
});

/** True while the party remembers a wanted encounter on this floor with uses left. */
export const COND_ENCOUNTER_KNOWN = defineCondition({
  id: 'cond.encounter_known',
  name: 'Something to use is known',
  description: 'True while the party has seen something on this floor that can still be used, such as a fountain.',
  parse: parseKinds,
  evaluate({ state, actor }, { kinds }) {
    const known = remembered(state, actor, kinds);
    return known.length === 0 ? { ok: false, detail: '' } : { ok: true, detail: knownText(known.map((k) => k.def)) };
  },
  describe: ({ kinds }) => {
    const def = onlyKind(kinds);
    return def === undefined ? 'something to use is known' : knownText([def]);
  },
});

export const ENCOUNTER_CONDITIONS: readonly ConditionDef[] = [COND_ENCOUNTER_KNOWN];
export const ENCOUNTER_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_USE_ENCOUNTER];
