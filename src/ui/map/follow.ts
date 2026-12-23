/**
 * Who the map follows (ETH-381), with no React, timers or sim state involved: each call takes the
 * last answer and what the party and selection look like now. `followStore` drives it.
 *
 * - A selected adventurer who is alive is always followed.
 * - When the followed adventurer dies, the map holds on that floor for `FOLLOW_HOLD_MS` of
 *   unpaused time, then clears the selection and follows the possessed member if one lives, else
 *   the first living one.
 * - With nobody selected it stays with the member it follows, but goes with the first one to
 *   change floors off the shown one. Floors are compared between snapshots, which can skip turns.
 * - A member already dead when selected is shown where they fell, with no timer.
 */
import { floorIdAt } from '../../sim';
import type { EntityId, FloorId } from '../../sim';

/** How long the map stays where the followed adventurer fell, in milliseconds of unpaused time. */
export const FOLLOW_HOLD_MS = 2000;

/** What following needs to know of a party member. */
export interface FollowMember {
  id: EntityId;
  floor: FloorId;
  alive: boolean;
  possessed: boolean;
}

export interface FollowState {
  /** Whose floor the map shows, or `null` before there is a party. */
  followed: EntityId | null;
  /** Milliseconds left on the floor where the followed member just fell, or `null`. */
  hold: number | null;
  /** True when the hold just ran out on the selected adventurer: the selection is to be cleared. */
  clearSelection: boolean;
  /** The selection and party this answer was made from, to tell what changed since. */
  selected: EntityId | null;
  party: readonly FollowMember[];
}

export const NO_FOLLOW: FollowState = { followed: null, hold: null, clearSelection: false, selected: null, party: [] };

/**
 * The next follow state. `elapsed` is the unpaused time since the last call. An empty or missing
 * party (between runs) forgets everything.
 */
export function followStep(
  prev: FollowState,
  party: readonly FollowMember[] | null,
  selection: EntityId | null,
  elapsed: number,
): FollowState {
  if (party === null || party.length === 0) return NO_FOLLOW;
  const pick = party.find((m) => m.id === selection);
  const selected = pick?.id ?? null;
  const next = (followed: EntityId, hold: number | null = null): FollowState => ({
    followed,
    hold,
    clearSelection: false,
    selected,
    party,
  });
  // A living selection, or one just made (of the fallen, too), is the answer at once.
  if (pick !== undefined && (pick.alive || pick.id !== prev.selected)) return next(pick.id);

  // Who the map moves on to: whoever the player is playing, else the first living member.
  const living = party.find((m) => m.alive && m.possessed) ?? party.find((m) => m.alive);
  const current = party.find((m) => m.id === prev.followed);
  if (current === undefined) return next((living ?? (party[0] as FollowMember)).id);

  const before = (id: EntityId) => prev.party.find((m) => m.id === id);
  if (current.alive) {
    const shown = before(current.id)?.floor;
    // Someone the player controls is as good as selected: never leave them.
    if (current.possessed || shown === undefined) return next(current.id);
    const leaver = party.find((m) => m.alive && before(m.id)?.floor === shown && m.floor !== shown);
    return next((leaver ?? current).id);
  }

  // Nobody left to move on to: stay where the last one fell.
  if (living === undefined) return next(current.id);
  if (before(current.id)?.alive === true) return next(current.id, FOLLOW_HOLD_MS);
  if (prev.hold !== null) {
    const left = prev.hold - elapsed;
    if (left > 0) return next(current.id, left);
    return { ...next(living.id), selected: null, clearSelection: selected !== null };
  }
  // A fallen member the player is looking at stays; once deselected, the map returns to the party.
  return next(selected === null ? living.id : current.id);
}

/**
 * The depth of a member's floor, or `null` if it can't be told: the shown floor's own depth, else
 * found among the floors the party has reached.
 */
export function floorDepthOf(floor: FloorId, shown: { id: FloorId; depth: number }, deepest: number): number | null {
  if (floor === shown.id) return shown.depth;
  for (let depth = 1; depth <= deepest; depth++) if (floorIdAt(depth) === floor) return depth;
  return null;
}
