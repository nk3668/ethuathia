/**
 * Encounters that stay locked while a monster keeping them lives (ETH-312): `EncounterDef.lock` and
 * `MonsterPart.guards`. The keeper is read from the monsters themselves, so whatever kills it, wherever
 * it stands, opens the lock, and a run without monsters has nothing to keep it shut.
 */
import type { EncounterDef } from '../../content';
import type { RunState } from '../state';

/** "The quench anvil is locked while its Guardian lives", or `null` for one that can be used. */
export function lockReason(state: RunState, def: EncounterDef): string | null {
  if (def.lock === undefined) return null;
  const kept = Object.values(state.entities).some((e) => e.monster?.guards === def.id && (e.actor?.hp ?? 0) > 0);
  return kept ? `The ${def.name.toLowerCase()} ${def.lock.reason}` : null;
}
