/**
 * The dungeon graph's invariants (ETH-297): a line `d1` … `dN` within the config's depth range, a
 * second branch over each forked stratum, one route per fork, orders only for unsettled forks and no floor
 * built off the route.
 */
import { STRATA } from '../../content';
import { registerInvariant } from '../invariants';
import type { RunState } from '../state';
import { buildDungeon, dungeonDepth, runDepthRange } from './dungeon';
import { floorIdAt } from './floorIds';
import { routeFloorId } from './route';

/** A built floor of a forked stretch must be on the branch the party took. */
export function offRouteProblems(state: RunState): string[] {
  return state.dungeon.strata.flatMap((span) => {
    if (span.alternate === undefined) return [];
    const taken = state.dungeon.routes?.[floorIdAt(span.from - 1)];
    return Object.keys(state.floors).flatMap((id) => {
      const depth = state.dungeon.nodes[id]?.depth ?? 0;
      if (depth < span.from || depth > span.to) return [];
      if (taken === undefined) return [`floor "${id}" is built before the party chose at the fork above it`];
      return id === routeFloorId(state, depth) ? [] : [`floor "${id}" is built off the party's route`];
    });
  });
}

registerInvariant('floors.graph', (state) => {
  const problems: string[] = [];
  const depth = dungeonDepth(state);
  try {
    // A run saved before strata existed (migrated, no strata) is checked against the old range it was rolled in.
    const range = runDepthRange(state);
    if (depth < range.min || depth > range.max) {
      problems.push(`the dungeon has ${depth} floors, outside the config range ${range.min}–${range.max}`);
    }
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  // Strata (ETH-229) cover floors 1..depth contiguously, each with a registered theme.
  const { strata, nodes, entry } = state.dungeon;
  let next = 1;
  strata.forEach((s, i) => {
    if (!STRATA.has(s.stratum)) problems.push(`stratum "${s.stratum}" is not registered`);
    if (s.from !== next || s.to < s.from) problems.push(`stratum "${s.stratum}" covers ${s.from}-${s.to}, expected to start at ${next}`);
    next = s.to + 1;
    if (s.alternate === undefined) return;
    if (!STRATA.has(s.alternate)) problems.push(`stratum "${s.alternate}" is not registered`);
    if (s.from <= 1 || s.to >= depth || strata[i - 1]?.alternate !== undefined) {
      problems.push(`stratum "${s.stratum}" forks on floors ${s.from}-${s.to}, with no floor to fork from or rejoin on`);
    }
  });
  if (strata.length > 0 && next - 1 !== depth) problems.push(`the strata cover ${next - 1} floors, but the dungeon has ${depth}`);
  if (entry !== floorIdAt(1)) problems.push(`the entry is "${entry}", not "${floorIdAt(1)}"`);
  const expected = buildDungeon(depth, strata).nodes;
  for (const [id, want] of Object.entries(expected)) {
    const node = nodes[id];
    if (node === undefined) {
      problems.push(`floor "${id}" is missing from the graph`);
      continue;
    }
    const same =
      node.depth === want.depth && node.up === want.up && node.upAlt === want.upAlt && node.alternate === want.alternate && node.down.join() === want.down.join();
    if (!same) problems.push(`floor "${id}" is linked as depth ${node.depth}, up ${String(node.up)}, down [${node.down.join(', ')}]`);
  }
  for (const id of Object.keys(nodes)) if (expected[id] === undefined) problems.push(`floor "${id}" is in the graph but not in the dungeon`);
  for (const [id, route] of Object.entries(state.dungeon.routes ?? {})) {
    if ((nodes[id]?.down.length ?? 0) < 2) problems.push(`floor "${id}" has a route but no fork`);
    if (route !== 'usual' && route !== 'alternate') problems.push(`floor "${id}" has the route "${String(route)}"`);
  }
  for (const [id, order] of Object.entries(state.dungeon.routeOrders ?? {})) {
    if ((nodes[id]?.down.length ?? 0) < 2) problems.push(`floor "${id}" has a route order but no fork`);
    if (order !== 'usual' && order !== 'alternate') problems.push(`floor "${id}" has the route order "${String(order)}"`);
    if (state.dungeon.routes?.[id] !== undefined) problems.push(`floor "${id}" has a route order after its route was settled`);
  }
  return problems;
});
