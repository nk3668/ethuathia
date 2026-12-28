/**
 * Mid-run cursed modifier encounters (ETH-105): placement (`CURSED_PLAN_HOOK`), offer preview for
 * decision prompts and tooltips (`cursedOfferAt`), and outcome execution (`applyCursedModifier`).
 *
 * Placement uses isolated RNG streams (`cursed-modifiers/...`) and bounds depths by
 * `configDepthRange(state.config).min - 1`, never the hidden rolled `dungeonDepth`, so neither
 * dungeon layouts nor hidden depth secrecy are affected. Off unless `RunConfig.cursedModifiers` is true.
 */
import {
  BLACK_WELL_RANK_DELTA,
  BLACK_WELL_WEIGHT,
  CURSED_ENCOUNTER_WINDOWS,
  CURSED_MODIFIER_LIST,
  cursedModifierByEncounter,
  cursedModifierById,
  ENCOUNTER_BLACK_WELL,
  ENCOUNTERS,
  FEATURE_BLACK_WELL,
  maxOmenRank,
  OMENS,
  omenRank,
  omenRewardBonus,
} from '../../content';
import type { CursedModifierDef, OmenDef } from '../../content';
import { Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import type { FloorPlanHook } from '../domain';
import type { Emit } from '../events';
import type { FloorPlan } from '../floorText';
import { eclipsePhaseAt } from '../stats/cursedEffects';
import { omenRankOn } from '../stats/omenEffects';
import { omenBundleId, omenLabel } from '../stats/omens';
import { addRunModifier, runModifiers } from '../stats/runModifiers';
import type { ActorEntity, FloorId, RunState } from '../state';
import { configDepthRange, floorNode, floorTextAt, runDungeon } from './dungeon';
import { freeTiles } from './encounterPlacement';
import { encounterAt, hasUses, rollEncounterPart } from './encounters';
import type { EncounterEntity } from './encounters';

/** What a cursed bargain encounter offers right now, as the prompt and tooltip show it. */
export interface CursedOffer {
  readonly encounter: string;
  readonly feature: string;
  readonly title: string;
  readonly verb: string;
  readonly curseId: string;
  readonly curseName: string;
  readonly effectText: string;
  readonly rewardBonus: number;
  readonly omen?: { readonly id: string; readonly fromRank: number; readonly toRank: number };
}

/** Omens whose effect only matters during floor generation (eligible while >= 2 floors remain below `min`). */
const FLOOR_GEN_OMENS: ReadonlySet<string> = new Set([
  'omen.dry_wells',
  'omen.cursed_hoards',
  'omen.teeming_dark',
  'omen.stalkers_ledger',
  'omen.armed_warbands',
]);

const stream = (state: RunState, name: string): Rng => new Rng(seedState(state.seed, `cursed-modifiers/${name}`));

function configOmenRank(state: RunState, id: string): number {
  return state.config.omens?.find((o) => o.id === id)?.rank ?? 0;
}

function eligibleBlackWellOmens(state: RunState, depth: number): OmenDef[] {
  const minDepth = configDepthRange(state.config).min;
  return OMENS.all().filter((def) => {
    if (configOmenRank(state, def.id) >= maxOmenRank(def)) return false;
    if (FLOOR_GEN_OMENS.has(def.id) && depth + 2 > minDepth) return false;
    return true;
  });
}

function pickRareCurse(rng: Rng, excluded: ReadonlySet<string>): CursedModifierDef | undefined {
  const pool = CURSED_MODIFIER_LIST.filter((c) => !excluded.has(c.id));
  if (pool.length === 0) return undefined;
  const total = pool.reduce((sum, c) => sum + c.weight, 0);
  let roll = rng.int(1, total);
  for (const curse of pool) {
    roll -= curse.weight;
    if (roll <= 0) return curse;
  }
  return pool.at(-1);
}

interface CursedChoice {
  readonly encounter: string;
  readonly data?: Record<string, unknown>;
}

/**
 * The cursed modifier encounter placed on `floorId`, if any. Uses `configDepthRange.min - 1` so
 * placement never depends on the hidden rolled depth.
 */
function cursedChoicesOn(state: RunState, floorId: FloorId): CursedChoice[] {
  if (state.config.cursedModifiers !== true) return [];
  const { depth } = floorNode(state, floorId);
  const dungeon = runDungeon(state).id;
  const windows = CURSED_ENCOUNTER_WINDOWS[dungeon] ?? [];
  const maxAllowedDepth = configDepthRange(state.config).min - 1;
  const usedCurses = new Set<string>();
  const out: CursedChoice[] = [];

  for (const [i, win] of windows.entries()) {
    const winRng = stream(state, `window/${i}`);
    if (!winRng.chance(win.chance)) continue;
    const upper = Math.min(win.to, maxAllowedDepth);
    if (upper < win.from) continue;
    const chosenDepth = winRng.int(win.from, upper);
    const rollRng = stream(state, `roll/${i}`);
    const rareTotal = CURSED_MODIFIER_LIST.filter((c) => !usedCurses.has(c.id)).reduce((sum, c) => sum + c.weight, 0);
    const wellOmens = eligibleBlackWellOmens(state, chosenDepth);
    const wellWeight = wellOmens.length > 0 ? BLACK_WELL_WEIGHT : 0;
    const total = wellWeight + rareTotal;
    if (total <= 0) continue;

    let chosen: CursedChoice | undefined;
    if (rollRng.int(1, total) <= wellWeight && wellOmens.length > 0) {
      const omen = rollRng.pick(wellOmens);
      const delta = Math.min(BLACK_WELL_RANK_DELTA, maxOmenRank(omen) - configOmenRank(state, omen.id));
      chosen = { encounter: ENCOUNTER_BLACK_WELL.id, data: { omen: omen.id, delta } };
    } else {
      const curse = pickRareCurse(rollRng, usedCurses);
      if (curse !== undefined) {
        usedCurses.add(curse.id);
        chosen = { encounter: curse.encounter };
      }
    }

    if (chosen !== undefined && chosenDepth === depth) out.push(chosen);
  }
  return out;
}

function place(state: RunState, floorId: FloorId, plan: FloorPlan): void {
  if (state.config.cursedModifiers !== true || floorTextAt(state, floorId) !== undefined) return;
  const choices = cursedChoicesOn(state, floorId);
  if (choices.length === 0) return;
  const rng = stream(state, `floor/${floorId}`);
  for (const choice of choices) {
    const free = freeTiles(plan);
    if (free.length === 0) return;
    const def = ENCOUNTERS.get(choice.encounter);
    const part = rollEncounterPart(def, rng);
    if (choice.data !== undefined) part.data = { ...choice.data };
    const pos = rng.pick(free);
    plan.features.push({ def: def.feature, pos: { x: pos.x, y: pos.y }, feature: part });
  }
}

export const CURSED_PLAN_HOOK: FloorPlanHook = { id: 'floors.cursedModifiers', apply: place };

/** Roman numeral helper without duplicating content code. */
function roman(n: number): string {
  return ['I', 'II', 'III', 'IV', 'V'][n - 1] ?? String(n);
}

/** Current active rank of Omen `id` (0 if off), checking both flag-based and bundle-only Omens (like Gloom). */
function currentOmenRank(state: RunState, id: string): number {
  let best = omenRankOn(state, id);
  for (const m of runModifiers(state)) {
    if (m.key !== id && m.source.id !== id) continue;
    const match = /\(Omen, rank (\d+)\)$/.exec(m.source.label);
    if (match !== null) {
      const rank = Number(match[1]);
      if (Number.isInteger(rank) && rank > best) best = rank;
    }
    if (m.bundle?.startsWith(`${id}#`) === true) {
      const rank = Number(m.bundle.slice(id.length + 1));
      if (Number.isInteger(rank) && rank > best) best = rank;
    }
  }
  return best;
}

/** Internal offer builder that works both before use and right after `INTERACT_ACTION` decrements `usesLeft`. */
function offerForEntity(state: RunState, entity: EncounterEntity): CursedOffer | null {
  const def = ENCOUNTERS.get(entity.feature.encounter);
  if (!def.tags.includes('cursed_modifier')) return null;

  if (def.id === ENCOUNTER_BLACK_WELL.id) {
    const omenId = entity.feature.data?.omen;
    const rawDelta = entity.feature.data?.delta;
    if (typeof omenId !== 'string' || !OMENS.has(omenId)) return null;
    const omen = OMENS.get(omenId);
    const fromRank = currentOmenRank(state, omenId);
    const delta = typeof rawDelta === 'number' && Number.isInteger(rawDelta) && rawDelta > 0 ? rawDelta : BLACK_WELL_RANK_DELTA;
    const toRank = Math.min(maxOmenRank(omen), fromRank + delta);
    if (toRank <= fromRank) return null;
    const rankDef = omenRank(omen, toRank);
    if (rankDef === undefined) return null;
    const netBonus = Math.max(0, omenRewardBonus(omen, toRank) - omenRewardBonus(omen, fromRank));
    const name = `${omen.name} ${roman(toRank)}`;
    return {
      encounter: def.id,
      feature: FEATURE_BLACK_WELL.id,
      title: `${def.name} — ${name}`,
      verb: def.verb.base,
      curseId: omen.id,
      curseName: name,
      effectText: `${rankDef.text}`,
      rewardBonus: netBonus,
      omen: { id: omen.id, fromRank, toRank },
    };
  }

  const curse = cursedModifierByEncounter(def.id);
  if (curse === undefined) return null;
  return {
    encounter: def.id,
    feature: curse.feature,
    title: `${def.name} — ${curse.name}`,
    verb: def.verb.base,
    curseId: curse.id,
    curseName: curse.name,
    effectText: curse.summary,
    rewardBonus: curse.reward,
  };
}

/**
 * Preview of the cursed bargain at `pos` on `floorId` (called only after the party has seen it).
 * Returns `null` if there is no unused cursed encounter there, or if its Black well Omen is maxed.
 */
export function cursedOfferAt(state: RunState, floorId: FloorId, pos: Pos): CursedOffer | null {
  const entity = encounterAt(state, floorId, pos);
  if (entity === undefined || !hasUses(entity.feature)) return null;
  return offerForEntity(state, entity);
}

/** Records a taken mid-run curse on `StatsState.cursesTaken` for Run Summary and Run History. */
function recordTakenCurse(state: RunState, id: string, label: string): void {
  const list = (state.domains.stats.cursesTaken ??= []);
  const i = list.findIndex((c) => c.id === id);
  if (i >= 0) list[i] = { id, label };
  else list.push({ id, label });
}

/**
 * Applies a cursed modifier encounter outcome when an adventurer uses it. Returns nothing if the
 * offer is already maxed or invalid.
 */
export function applyCursedModifier(
  state: RunState,
  actor: ActorEntity,
  entity: EncounterEntity,
  curseArg: string | undefined,
  emit: Emit,
): void {
  const floor = entity.floor;
  const depth = state.floors[floor]?.depth ?? floorNode(state, floor).depth;
  const pos = { x: entity.pos.x, y: entity.pos.y };
  const def = ENCOUNTERS.get(entity.feature.encounter);

  if (curseArg === undefined) {
    const offer = offerForEntity(state, entity);
    if (offer === null || offer.omen === undefined) return;
    const omen = OMENS.get(offer.omen.id);
    const rankDef = omenRank(omen, offer.omen.toRank);
    if (rankDef === undefined) return;
    delete entity.feature.data?.omen;
    delete entity.feature.data?.delta;
    addRunModifier(
      state,
      {
        key: omen.id,
        source: { id: omen.id, label: omenLabel(omen, offer.omen.toRank) },
        scope: rankDef.scope ?? 'monsters',
        ...(rankDef.bundle === undefined ? {} : { bundle: omenBundleId(omen.id, offer.omen.toRank) }),
        ...(rankDef.flags === undefined ? {} : { flags: [...rankDef.flags] }),
        rewardBonus: rankDef.reward,
      },
      emit,
    );
    recordTakenCurse(state, omen.id, offer.curseName);
    emit({
      type: 'cursedBargainTaken',
      actor: actor.id,
      feature: entity.id,
      encounter: def.id,
      curse: omen.id,
      label: offer.curseName,
      rewardBonus: offer.rewardBonus,
      floor,
      pos,
      depth,
    });
    return;
  }

  const curse = cursedModifierById(curseArg);
  if (curse === undefined) return;
  addRunModifier(
    state,
    {
      key: curse.id,
      source: { id: curse.feature, label: curse.name },
      scope: curse.scope,
      ...(curse.bundle === undefined ? {} : { bundle: curse.id }),
      ...(curse.flags === undefined ? {} : { flags: [...curse.flags] }),
      ...(curse.when === undefined ? {} : { when: curse.when }),
      rewardBonus: curse.reward,
    },
    emit,
  );
  if (curse.id === 'curse.flickering_dark') {
    state.domains.stats.eclipsePhase = eclipsePhaseAt(state.turn);
  }
  recordTakenCurse(state, curse.id, curse.name);
  emit({
    type: 'cursedBargainTaken',
    actor: actor.id,
    feature: entity.id,
    encounter: def.id,
    curse: curse.id,
    label: curse.name,
    rewardBonus: curse.reward,
    floor,
    pos,
    depth,
  });
}
