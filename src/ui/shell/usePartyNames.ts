import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useSimStore } from '../stores/simStore';
import type { PartyName } from './memberNames';

/** The run's party in party order, which gives each name its slot color (ETH-380). */
export function usePartyNames(): PartyName[] {
  const ids = useSimStore(useShallow((s) => s.snapshot?.party.map((m) => m.id) ?? []));
  const names = useSimStore(useShallow((s) => s.snapshot?.party.map((m) => m.name) ?? []));
  return useMemo(() => ids.map((id, i) => ({ id, name: names[i] as string })), [ids, names]);
}
