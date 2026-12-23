/** Who the map follows (ETH-381): the rules of `follow.ts`, with no app around them. */
import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../src/sim';
import { floorDepthOf, FOLLOW_HOLD_MS, followStep, NO_FOLLOW } from '../../src/ui/map/follow';
import type { FollowMember, FollowState } from '../../src/ui/map/follow';

const member = (id: EntityId, floor = 'd1', alive = true, possessed = false): FollowMember => ({ id, floor, alive, possessed });
const START = [member(1), member(2), member(3)];

/** Feeds the states in order, returning the last answer. */
function run(...steps: [readonly FollowMember[] | null, EntityId | null, number?][]): FollowState {
  return steps.reduce((state, [party, selected, elapsed]) => followStep(state, party, selected, elapsed ?? 0), NO_FOLLOW);
}

describe('followStep', () => {
  it('starts on the first living member, or the first if none lives', () => {
    expect(run([START, null]).followed).toBe(1);
    expect(run([[member(1, 'd1', false), member(2)], null]).followed).toBe(2);
    expect(run([[member(1, 'd1', false), member(2, 'd1', false)], null]).followed).toBe(1);
    expect(run([[], null])).toBe(NO_FOLLOW);
  });

  it('always follows a living selection, whoever changes floors', () => {
    const state = run([START, 2], [[member(1, 'd2'), member(2), member(3, 'd2')], 2]);
    expect(state.followed).toBe(2);
    expect(run([START, 2], [[member(1), member(2, 'd2'), member(3)], 2]).followed).toBe(2);
  });

  it('with nobody selected, goes with the first to leave the shown floor, ties in party order', () => {
    expect(run([START, null], [[member(1), member(2), member(3, 'd2')], null]).followed).toBe(3);
    expect(run([START, null], [[member(1), member(2, 'd2'), member(3, 'd2')], null]).followed).toBe(2);
  });

  it('ignores a member changing floors elsewhere', () => {
    const split = [member(1), member(2, 'd2'), member(3)];
    expect(run([split, null], [[member(1), member(2, 'd3'), member(3)], null]).followed).toBe(1);
    // Arriving on the shown floor is not leaving it either.
    expect(run([split, null], [START, null]).followed).toBe(1);
  });

  it('keeps the followed member when a selection is cleared', () => {
    expect(run([START, 3], [START, null]).followed).toBe(3);
  });

  it('never leaves a possessed member, selected or not', () => {
    const party = [member(1, 'd1', true, true), member(2)];
    expect(run([party, 1], [party, null], [[party[0] as FollowMember, member(2, 'd2')], null]).followed).toBe(1);
  });

  const dead1 = [member(1, 'd1', false), member(2, 'd2'), member(3, 'd2')];

  it('holds where the followed member fell, then moves to the first living one', () => {
    let state = run([START, null], [dead1, null]);
    expect(state).toMatchObject({ followed: 1, hold: FOLLOW_HOLD_MS });
    state = followStep(state, dead1, null, FOLLOW_HOLD_MS - 1);
    expect(state).toMatchObject({ followed: 1, hold: 1, clearSelection: false });
    state = followStep(state, dead1, null, 1);
    expect(state).toMatchObject({ followed: 2, hold: null, clearSelection: false });
  });

  it('moves to a living possessed member when the hold ends, ahead of party order', () => {
    const party = [member(1, 'd1', false), member(2, 'd2'), member(3, 'd3', true, true)];
    const before = [member(1), member(2, 'd2'), member(3, 'd3', true, true)];
    expect(run([before, 1], [party, 1], [party, 1, FOLLOW_HOLD_MS])).toMatchObject({ followed: 3, clearSelection: true });
  });

  it('clears the selection when the hold on a selected member ends', () => {
    const state = run([START, 1], [dead1, 1], [dead1, 1, FOLLOW_HOLD_MS]);
    expect(state).toMatchObject({ followed: 2, selected: null, clearSelection: true });
    expect(followStep(state, dead1, null, 0)).toMatchObject({ followed: 2, clearSelection: false });
  });

  it('does not run the hold down while no time passes', () => {
    const state = run([START, 1], [dead1, 1], [dead1, 1, 0], [dead1, 1, 0]);
    expect(state).toMatchObject({ followed: 1, hold: FOLLOW_HOLD_MS });
  });

  it('lets a selection during the hold take effect at once, the fallen included', () => {
    expect(run([START, 1], [dead1, 1], [dead1, 3])).toMatchObject({ followed: 3, hold: null });
    const two = [member(1, 'd1', false), member(2, 'd2', false), member(3, 'd2')];
    expect(run([START, 1], [dead1, 1], [two, 1], [two, 2])).toMatchObject({ followed: 2, hold: null });
  });

  it('keeps the hold running when the selection is cleared during it', () => {
    expect(run([START, 1], [dead1, 1], [dead1, null, 10])).toMatchObject({ followed: 1, hold: FOLLOW_HOLD_MS - 10 });
  });

  it('shows where an already fallen selection lies, with no timer, until it is cleared', () => {
    let state = run([dead1, null], [dead1, 1]);
    expect(state).toMatchObject({ followed: 1, hold: null });
    state = followStep(state, dead1, 1, 60_000);
    expect(state).toMatchObject({ followed: 1, hold: null, clearSelection: false });
    expect(followStep(state, dead1, null, 0).followed).toBe(2);
  });

  it('follows a member raised during the hold', () => {
    expect(run([START, null], [dead1, null], [START, null, 10])).toMatchObject({ followed: 1, hold: null });
  });

  it('stays put when the whole party falls, also partway through a hold', () => {
    const all = [member(1, 'd1', false), member(2, 'd2', false), member(3, 'd2', false)];
    expect(run([START, null], [all, null])).toMatchObject({ followed: 1, hold: null });
    expect(run([START, 1], [dead1, 1], [all, 1, FOLLOW_HOLD_MS])).toMatchObject({ followed: 1, hold: null, clearSelection: false });
  });

  it('forgets everything between runs', () => {
    expect(run([START, 3], [null, null])).toBe(NO_FOLLOW);
    expect(run([START, 3], [null, null], [START, null]).followed).toBe(1);
  });
});

describe('floorDepthOf', () => {
  it('reads the shown floor, else finds it among the floors reached', () => {
    expect(floorDepthOf('f1', { id: 'f1', depth: 4 }, 1)).toBe(4);
    expect(floorDepthOf('d3', { id: 'd1', depth: 1 }, 3)).toBe(3);
    expect(floorDepthOf('d3', { id: 'd1', depth: 1 }, 2)).toBeNull();
  });
});
