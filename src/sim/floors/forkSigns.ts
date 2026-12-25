/**
 * The signs at a fork's staircases (ETH-413): each names its stratum and route type, and the other's.
 * The party has read them once it has seen either staircase, which its memory of the fork floor already
 * says (`forkStairs.ts`), so nothing more is stored. With the Cartographer's scouting (ETH-417) they are
 * read from the stratum above, and may also name who lives on each branch and who guards its end.
 */
import type { Pos } from '../../core';
import { STRATA, stratumFamilyKeys } from '../../content';
import type { Emit } from '../events';
import { getMemory } from '../perception';
import type { EntityId, FeaturePart, FloorId, RunState } from '../state';
import { floorIdAt } from './floorIds';
import { isForkFloor, scoutedFork, seenForkStairs, signsUnread } from './forkStairs';
import { forkRouteTypes } from './routeTypes';
import { stratumAt } from './stratum';

/** One branch of a fork as its sign names it: never its length, depth or floors. */
export interface BranchSign {
  /** Content id of the stratum. */
  stratum: string;
  /** Content id of the route type. */
  routeType: string;
  /** With Field Gazetteer (ETH-417): the family keys the stratum is built on. */
  lives?: string[];
  /** With Field Gazetteer: the monster id of the stratum's mini-boss. */
  guard?: string;
}

/** What one staircase's sign says. `other` is the branch going down here collapses, until it has. */
export interface StairsSign extends BranchSign {
  other?: BranchSign;
}

/** The usual and the alternate branch below the fork on `forkFloor`. */
export function branchSigns(state: RunState, forkFloor: FloorId): [BranchSign, BranchSign] | undefined {
  const span = stratumAt(state, (state.dungeon.nodes[forkFloor]?.depth ?? 0) + 1);
  if (span?.alternate === undefined) return undefined;
  const [usual, alternate] = forkRouteTypes(state, forkFloor);
  return [
    { stratum: span.stratum, routeType: usual },
    { stratum: span.alternate, routeType: alternate },
  ];
}

export { signsUnread };

/** `branchSigns` as the player reads them: with Field Gazetteer, each also says who lives there and who guards its end. */
export function shownSigns(state: RunState, forkFloor: FloorId): [BranchSign, BranchSign] | undefined {
  const signs = branchSigns(state, forkFloor);
  if (signs === undefined || state.config.forkScouting !== 2) return signs;
  const full = (sign: BranchSign): BranchSign => {
    if (!STRATA.has(sign.stratum)) return sign;
    const def = STRATA.get(sign.stratum);
    return { ...sign, lives: stratumFamilyKeys(def), ...(def.miniBoss === undefined ? {} : { guard: def.miniBoss.monster }) };
  };
  return [full(signs[0]), full(signs[1])];
}

/**
 * Says the signs of the fork below the stratum that starts at `depth`, with scouting and such a fork (ETH-417). Called
 * when the party first enters that stratum. The event names no floor, as that would give the fork's floor away.
 */
export function announceScouting(state: RunState, depth: number, emit: Emit): void {
  if (state.config.forkScouting === undefined) return;
  const above = stratumAt(state, depth);
  if (above === undefined || stratumAt(state, above.to + 1)?.alternate === undefined) return;
  const signs = branchSigns(state, floorIdAt(above.to));
  if (signs !== undefined) emit({ type: 'forkScouted', usual: signs[0], alternate: signs[1] });
}

/**
 * The signs the party has from scouting while it is in the stratum above the fork and the route is open: what
 * the top bar says (ETH-417). The party is in the stratum of its deepest living member.
 */
export function scoutedAhead(state: RunState): [BranchSign, BranchSign] | undefined {
  if (state.config.forkScouting === undefined) return undefined;
  const depths = state.party.flatMap((id) => {
    const e = state.entities[id];
    const node = e?.actor !== undefined && e.actor.hp > 0 ? state.dungeon.nodes[e.floor] : undefined;
    return node === undefined ? [] : [node.depth];
  });
  const here = stratumAt(state, Math.max(0, ...depths));
  if (here === undefined) return undefined;
  const forkFloor = floorIdAt(here.to);
  if (!scoutedFork(state, forkFloor) || state.dungeon.routes?.[forkFloor] !== undefined) return undefined;
  return shownSigns(state, forkFloor);
}

/** Announces the signs of `floorId`'s fork, if the party's memory holds one of its staircases. */
export function announceSigns(state: RunState, floorId: FloorId, actor: EntityId, emit: Emit): void {
  // Scouted signs were said a stratum ago.
  if (!isForkFloor(state, floorId) || scoutedFork(state, floorId)) return;
  const memory = getMemory(state, floorId);
  const i = seenForkStairs(memory.features);
  const signs = branchSigns(state, floorId);
  if (i === undefined || signs === undefined) return;
  const pos: Pos = { x: i % memory.terrain.width, y: Math.floor(i / memory.terrain.width) };
  emit({ type: 'forkSignsRead', actor, floor: floorId, pos, usual: signs[0], alternate: signs[1] });
}

/**
 * The sign of the staircase `part` on `floorId`: `null` while unread, `undefined` for anything but a
 * staircase down at a fork.
 */
export function stairsSign(state: RunState, floorId: FloorId, part: FeaturePart): StairsSign | null | undefined {
  if (part.kind !== 'stairs' || part.to === undefined || !isForkFloor(state, floorId)) return undefined;
  if (signsUnread(state, floorId)) return null;
  const signs = shownSigns(state, floorId);
  if (signs === undefined) return undefined;
  const mine = state.dungeon.nodes[part.to]?.alternate === true ? 1 : 0;
  // Once the route is settled the other staircase is rubble, so there is nothing left to collapse.
  const [own, other] = mine === 0 ? signs : [signs[1], signs[0]];
  return state.dungeon.routes?.[floorId] === undefined ? { ...own, other } : own;
}
