/**
 * Where the dungeon's bounty givers stand and what each holds (ETH-030, `src/content/bountyGivers.ts`).
 * The `quests.bountyGivers` floor plan hook, in a run with `RunConfig.bountyEncounters`.
 *
 * Every choice comes from streams of its own, keyed by the run seed and the window, floor or stratum, so
 * no other draw moves and the order floors are built in changes nothing. A dungeon's windows are settled
 * apart from each other, yet never hand out the same bounty twice: each gets a different giver, and in a
 * stratum both reach, a different one of its kills.
 *
 * What a giver holds goes into the encounter part's secret `data`: the AI, snapshot and log never read it
 * before the use (`floors/encounterOutcomes.ts`).
 */
import { BOUNTIES, BOUNTY_GIVER_IDS, BOUNTY_GIVER_KILL_SHARE, BOUNTY_GIVER_WINDOWS, bountyType, ENCOUNTERS } from '../../content';
import type { BountyDef } from '../../content';
import { Rng, seedState } from '../../core';
import type { FloorPlanHook } from '../domain';
import { configDepthRange, dungeonDepth, floorNode, floorTextAt, runDungeon } from '../floors/dungeon';
import { freeTiles } from '../floors/encounterPlacement';
import { rollEncounterPart } from '../floors/encounters';
import { fountainCap } from '../floors/fountains';
import { floorSpan, stratumAt } from '../floors/stratum';
import type { FloorPlan } from '../floorText';
import type { FloorId, RunState } from '../state';

/** A giver to put on a floor, and the bounty it holds. */
export interface GiverChoice {
  /** An `encounter.*` id. */
  encounter: string;
  /** A found `bounty.*` id. */
  bounty: string;
}

const stream = (state: RunState, name: string): Rng => new Rng(seedState(state.seed, `bounty-givers/${name}`));

/** Whether the run can do what `def` asks, as far as anyone may know when the floor at `depth` is built. */
function possible(state: RunState, def: BountyDef, depth: number): boolean {
  const { objective } = def;
  if (objective.kind !== 'count') return false;
  if (objective.event === 'killed') return state.config.monsters !== false;
  if (objective.event === 'goldPickedUp') return true; // Gold has no run-configuration switch.
  if (objective.event === 'trapFound') return state.config.traps === true;
  if (objective.event === 'encounterUsed') return fountainCap(state) !== 0;
  // New floors deeper: judged by the shallowest the dungeon can be, so the request says nothing of this run's depth.
  return objective.event === 'floorEntered' && depth + objective.count <= configDepthRange(state.config).min;
}

/** The depths of a window a giver may stand on: never a stratum's last floor, where there would be nowhere left to hunt. */
function eligibleDepths(state: RunState, from: number, to: number): number[] {
  const out: number[] = [];
  for (let d = from; d <= Math.min(to, dungeonDepth(state)); d++) {
    const span = stratumAt(state, d);
    if (span !== undefined && span.to !== d) out.push(d);
  }
  return out;
}

/** The givers that stand on floor `floorId`: at most one per window of its dungeon. Changes nothing. */
export function bountyGiversOn(state: RunState, floorId: FloorId): GiverChoice[] {
  if (state.config.bountyEncounters !== true) return [];
  const { depth } = floorNode(state, floorId);
  const stratum = floorSpan(state, floorId)?.stratum;
  if (stratum === undefined) return [];
  const encounters = stream(state, 'encounters').shuffle([...BOUNTY_GIVER_IDS]);
  const dungeon = runDungeon(state).id;
  return (BOUNTY_GIVER_WINDOWS[dungeon] ?? []).flatMap((window, i): GiverChoice[] => {
    const rng = stream(state, `window/${i}`);
    if (!rng.chance(window.chance)) return [];
    const depths = eligibleDepths(state, window.from, window.to);
    if (depths.length === 0 || rng.pick(depths) !== depth) return [];
    const encounter = encounters[i % encounters.length] as string;
    const found = BOUNTIES.all().filter(
      (def) =>
        def.dungeon === dungeon && def.found?.encounters.includes(encounter) === true && def.found.strata?.includes(stratum) !== false && possible(state, def, depth),
    );
    const kills = found.filter((def) => bountyType(def) === 'kill');
    const others = found.filter((def) => bountyType(def) !== 'kill');
    const request = stream(state, `request/${i}`);
    const killing = others.length === 0 || (kills.length > 0 && request.chance(BOUNTY_GIVER_KILL_SHARE));
    let def: BountyDef | undefined;
    // A captive has no other request, so its share is all kills.
    if (!killing) def = request.pick(others);
    else if (kills.length > 0) {
      // The shrine's generic elite hunt is its own choice. Keep the stratum's named kills in the
      // same shared shuffle for both windows, so different givers cannot repeat a named request.
      const elite = kills.find((d) => d.objective.kind === 'count' && d.objective.match?.bountyElite === true);
      const named = kills.filter((d) => d !== elite);
      if (elite !== undefined && (named.length === 0 || request.chance(1 / (named.length + 1)))) def = elite;
      else if (named.length > 0) def = stream(state, `kills/${stratum}`).shuffle(named)[i % named.length];
    }
    return def === undefined ? [] : [{ encounter, bounty: def.id }];
  });
}

function place(state: RunState, floorId: FloorId, plan: FloorPlan): void {
  // Hand-built floors take their givers from `RunConfig.placedEncounters`.
  if (state.config.bountyEncounters !== true || floorTextAt(state, floorId) !== undefined) return;
  const givers = bountyGiversOn(state, floorId);
  if (givers.length === 0) return;
  const rng = stream(state, `floor/${floorId}`);
  for (const { encounter, bounty } of givers) {
    const free = freeTiles(plan);
    if (free.length === 0) return;
    const def = ENCOUNTERS.get(encounter);
    const part = rollEncounterPart(def, rng);
    part.data = { bounty };
    const pos = rng.pick(free);
    plan.features.push({ def: def.feature, pos: { x: pos.x, y: pos.y }, feature: part });
  }
}

export const GIVER_PLAN_HOOK: FloorPlanHook = { id: 'quests.bountyGivers', apply: place };
