import { bossTrophyOf } from '../../content/bossTrophies';
import type { RunTracker } from '../domain';
import { floorNode } from '../floors/dungeon';
import type { FloorId, RunState } from '../state';
import type { PartyMemberRecord } from './end';

interface BossKill {
  readonly monster: string;
  readonly floor: FloorId;
}

export const BOSS_TROPHIES_TRACKER: RunTracker<readonly BossKill[] | undefined> = {
  id: 'track.bossTrophies',
  // Old expeditions may have no story for kills made before the tracker existed.
  init: () => undefined,
  reduce: (kills, event) => {
    if (event.type !== 'killed' || !event.byParty || event.threat <= 0 || bossTrophyOf(event.victimDef) === undefined) return kills;
    if (kills?.some((kill) => kill.monster === event.victimDef)) return kills;
    return [...(kills ?? []), { monster: event.victimDef, floor: event.floor }];
  },
};

export function bossTrophyStories(state: RunState, party: readonly PartyMemberRecord[]) {
  const kills = state.domains.run.trackers[BOSS_TROPHIES_TRACKER.id] as readonly BossKill[] | undefined;
  if (kills === undefined) return undefined;
  const names = party.map((member) => member.name);
  const survivors = party.filter(({ actor }) => (state.entities[actor]?.actor?.hp ?? 0) > 0).map(({ name }) => name);
  return kills.map(({ monster, floor }) => ({ monster, depth: floorNode(state, floor).depth, party: names, survivors }));
}
