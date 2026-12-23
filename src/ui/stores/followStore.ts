/**
 * `followStore` (ETH-381): who the map follows, for the camera and the chip on the map, and
 * `watchFollow`, which keeps it up to date from the snapshot and the selection and points the
 * host's view at that adventurer's floor.
 */
import { create } from 'zustand';
import type { EntityId, SimHost, Unsubscribe } from '../../sim';
import { followStep, NO_FOLLOW } from '../map/follow';
import type { FollowState } from '../map/follow';
import { useSimStore } from './simStore';
import { useUiStore } from './uiStore';

export interface FollowStoreState {
  /** The adventurer the map follows, or `null` before there is a party. */
  followed: EntityId | null;
  /** True while the map lingers where the followed adventurer just fell. */
  holding: boolean;
}

export const useFollowStore = create<FollowStoreState>()(() => ({ followed: null, holding: false }));

/**
 * Follows along until the returned function is called. `setView` is sent only when the followed
 * adventurer changes, so the snapshot it brings back changes nothing.
 */
export function watchFollow(host: SimHost): Unsubscribe {
  let state: FollowState = NO_FOLLOW;
  /** What the host was last told, or `undefined` when it must be told again. */
  let sent: EntityId | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = performance.now();
  /** Whether the time since `last` counts towards a hold: it doesn't while paused. */
  let running = false;

  const update = (): void => {
    const { snapshot, speed } = useSimStore.getState();
    const now = performance.now();
    const elapsed = running ? now - last : 0;
    last = now;
    running = speed !== 0;
    const next = followStep(state, snapshot?.party ?? null, useUiStore.getState().selected, elapsed);
    state = next;

    // A hold ends by its own timer, since no snapshot may come to end it.
    clearTimeout(timer);
    timer = next.hold !== null && running ? setTimeout(update, next.hold) : undefined;

    const { followed, holding } = useFollowStore.getState();
    if (followed !== next.followed || holding !== (next.hold !== null)) {
      useFollowStore.setState({ followed: next.followed, holding: next.hold !== null });
    }
    // Not `select`, which would also drop a highlight the player is looking at.
    if (next.clearSelection) useUiStore.setState({ selected: null });

    // With no run to show there is nothing to ask for: a view sent now would bring the last run's
    // snapshot back.
    if (snapshot === null) sent = undefined;
    else if (state.followed !== sent) {
      sent = state.followed;
      host.setView(sent === null ? {} : { follow: sent });
    }
  };

  const offSim = useSimStore.subscribe((s, before) => {
    // A new run starts with nobody selected.
    if (s.snapshot === null && before.snapshot !== null) useUiStore.setState({ selected: null });
    if (s.snapshot !== before.snapshot || s.speed !== before.speed) update();
  });
  const offUi = useUiStore.subscribe((s, before) => {
    if (s.selected !== before.selected) update();
  });
  update();

  return () => {
    offSim();
    offUi();
    clearTimeout(timer);
    useFollowStore.setState({ followed: null, holding: false });
  };
}
