/**
 * First sight of a status (ETH-345). One put on a creature out of the party's sight discovers
 * nothing when it lands, and a quiet refresh emits nothing at all, so each step ends by looking at
 * what is in view: `statusSighted` announces each status the run's Codex doesn't hold yet. It reads
 * only saved state, draws no randomness and writes no log line.
 */
import { STATUSES } from '../../content';
import { getFloor } from '../entities';
import type { StepCtx } from '../domain';
import { hiddenKeeperEvent } from '../floors/groveWitness';
import { partyVisible } from '../perception';
import type { CodexDiscoveries } from '../run/codex';

export function noticeStatuses({ state, emit, events }: StepCtx): void {
  const found = state.domains.run.trackers['track.codex'] as CodexDiscoveries | undefined;
  /** Met already, or by a public event of this step, which the tracker hasn't reduced yet. */
  const known = new Set(
    events.flatMap((e) => (e.type === 'statusApplied' && e.visible !== false && !hiddenKeeperEvent(state, e) ? [e.status] : [])),
  );
  const floors = new Set(state.party.map((id) => state.entities[id]?.floor));
  for (const floorId of floors) {
    if (floorId === undefined) continue;
    const floor = getFloor(state, floorId);
    const holders = floor.entities.flatMap((id) => {
      const e = state.entities[id];
      if (e?.actor === undefined || e.actor.hp <= 0 || state.party.includes(id)) return [];
      const fresh = (e.stats?.statuses ?? []).filter((s) => STATUSES.has(s.status) && found?.[s.status]?.includes('seen') !== true);
      return fresh.length === 0 ? [] : [{ entity: e, fresh }];
    });
    if (holders.length === 0) continue;
    // What the snapshot shows: a grove keeper also needs two-way sight.
    const visible = partyVisible(state, floorId);
    const keeperSight = floor.section?.grove === undefined ? null : partyVisible(state, floorId, true);
    for (const { entity, fresh } of holders) {
      const { x, y } = entity.pos;
      if (visible.get(x, y) !== 1 || (entity.groveKeeper !== undefined && keeperSight?.get(x, y) !== 1)) continue;
      for (const { status } of fresh) {
        if (known.has(status)) continue;
        known.add(status);
        emit({ type: 'statusSighted', actor: entity.id, status });
      }
    }
  }
}
