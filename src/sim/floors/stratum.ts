/**
 * Dungeon strata at run time (ETH-229): how the rolled depth is split into the dungeon's bands,
 * which band a floor belongs to, and the mini-boss placement hook for the last floor of each band.
 *
 * The split is a draw of its own (`seedState(seed, 'dungeon/strata')`), made after the total
 * depth is rolled, so Rematch reproduces both and nothing else's stream moves. The lengths, the
 * number of strata and where each ends are hidden like the depth itself: only a floor the party
 * has reached ever has its stratum shown (`floorsSnapshot`).
 */
import { Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import { STRATA } from '../../content';
import type { DungeonDef, StratumDef } from '../../content';
import type { FloorPlan } from '../floorText';
import type { FloorId, RunState, StratumSpan } from '../state';

/**
 * Splits `depth` floors across the dungeon's strata, top to bottom. Every stratum starts at its
 * minimum length and the surplus goes one floor at a time to a random stratum with room. A depth
 * outside the strata's range (a config override) never throws: below the sum of minimums the strata
 * fill in order and the last one is cut short, above the sum of maximums the surplus goes to the
 * last. A dungeon without strata gives none.
 */
export function rollStrata(dungeon: DungeonDef, depth: number, seed: number): StratumSpan[] {
  const refs = dungeon.strata ?? [];
  if (refs.length === 0) return [];
  const lengths = refs.map((r) => r.length.min);
  let surplus = depth - lengths.reduce((a, b) => a + b, 0);
  if (surplus < 0) {
    let left = depth;
    for (let i = 0; i < lengths.length; i++) {
      lengths[i] = Math.min(lengths[i] as number, left);
      left -= lengths[i] as number;
    }
  } else {
    const rng = new Rng(seedState(seed, 'dungeon/strata'));
    while (surplus > 0) {
      const open = lengths.flatMap((length, i) => (length < (refs[i]?.length.max ?? 0) ? [i] : []));
      const i = open.length === 0 ? refs.length - 1 : rng.pick(open);
      lengths[i] = (lengths[i] as number) + 1;
      surplus--;
    }
  }
  const spans: StratumSpan[] = [];
  let from = 1;
  refs.forEach((r, i) => {
    const length = lengths[i] as number;
    if (length <= 0) return;
    const to = from + length - 1;
    // A fork is left out when the depth ends before the floor its branches would rejoin on (ETH-297).
    spans.push({ stratum: r.stratum, from, to, ...(r.alternate !== undefined && to < depth ? { alternate: r.alternate } : {}) });
    from += length;
  });
  return spans;
}

/** The rolled span covering `depth`, or `undefined` for a dungeon without strata. */
export function stratumAt(state: RunState, depth: number): StratumSpan | undefined {
  return state.dungeon.strata.find((s) => depth >= s.from && depth <= s.to);
}

/** The rolled span of floor `floorId`, naming the stratum that floor belongs to. `undefined` for a dungeon without strata. */
export function floorSpan(state: RunState, floorId: FloorId): StratumSpan | undefined {
  const node = state.dungeon.nodes[floorId];
  if (node === undefined) return undefined;
  const span = stratumAt(state, node.depth);
  return node.alternate === true && span?.alternate !== undefined ? { stratum: span.alternate, from: span.from, to: span.to } : span;
}

/** The stratum def of floor `floorId`, or `undefined` for a dungeon without strata. */
export function floorStratumDef(state: RunState, floorId: FloorId): StratumDef | undefined {
  const span = floorSpan(state, floorId);
  return span === undefined || !STRATA.has(span.stratum) ? undefined : STRATA.get(span.stratum);
}

/** What a mini-boss hook is told about the floor it may place a guardian on. */
export interface StratumBossCtx {
  readonly state: RunState;
  readonly floorId: FloorId;
  readonly depth: number;
  readonly span: StratumSpan;
  readonly stratum: StratumDef;
  /** The plan being built: the hook may add to `plan.spawns`. */
  readonly plan: FloorPlan;
  /** The plan's down stairs, absent on the bottom floor. */
  readonly stairsDown: Pos | undefined;
  /**
   * Where another domain's plan hook put an item (the contract relic on the bottom floor), if one
   * did: this hook runs after the plan hooks, so it can stand a guardian by the goal (ETH-041).
   */
  readonly goal: Pos | undefined;
  /** Seeded from the run seed and the floor id alone, so placement never moves another draw. */
  readonly rng: Rng;
  /** Dev-only: the hook reports a placement it could not finish (a guard that came up short, ETH-137). Never read by the sim. */
  readonly report?: (line: string) => void;
}

/**
 * Places a stratum's mini-boss (the combat domain registers `bestiary.mini_boss`, ETH-041). It runs while a generated
 * floor is planned, on the last floor of each stratum, and changes only `ctx.plan`. It must be
 * deterministic from `ctx` alone, like a `FloorPlanHook`.
 */
export interface StratumBossHook {
  /** Unique, e.g. `bestiary.mini_boss`. */
  readonly id: string;
  apply(ctx: StratumBossCtx): void;
}

/** The down stairs of a plan, if it has them. */
export function planStairsDown(plan: FloorPlan): Pos | undefined {
  const stairs = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down');
  return stairs === undefined ? undefined : { x: stairs.pos.x, y: stairs.pos.y };
}
