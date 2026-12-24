import { useShallow } from 'zustand/react/shallow';
import { isAvailable } from '../../meta';
import { NEAR_DEATH_FRACTION, optionName } from '../../sim';
import type { EntityId } from '../../sim';
import { floorDepthOf } from '../map/follow';
import { useProfileStore } from '../stores/profileStore';
import { useSimStore } from '../stores/simStore';
import { intentView } from '../tactics/intentText';

/** What a card or the details header shows, all primitives, so it only re-renders when one changes. */
export function useMember(id: EntityId) {
  return useSimStore(
    useShallow((s) => {
      const m = s.snapshot?.party.find((member) => member.id === id);
      if (!m) return null;
      const statuses = s.snapshot?.domains.stats.members[id]?.statuses ?? [];
      let ward = 0;
      for (const st of statuses) {
        if (st.shield !== undefined && st.shield > 0) ward += st.shield;
      }
      // A floor is shown only while some living member is on another one: for the living, while they
      // are split; for the fallen, while the others are elsewhere.
      const snap = s.snapshot;
      const split = snap?.party.some((other) => other.alive && other.floor !== m.floor) ?? false;
      return {
        depth: split && snap !== null ? floorDepthOf(m.floor, snap.floor, snap.domains.floors.deepest) : null,
        onMap: m.floor === snap?.floor.id,
        name: m.name,
        raceId: m.raceId,
        classId: m.classId,
        alive: m.alive,
        hp: m.hp,
        maxHp: m.maxHp,
        ward,
        statusCount: statuses.length,
        lowHp: m.alive && m.maxHp > 0 && m.hp / m.maxHp < NEAR_DEATH_FRACTION,
        mp: m.mp,
        maxMp: m.maxMp,
        intent: m.intent === null ? null : intentView(m.intent).text,
        rule: m.intent === null ? null : intentView(m.intent).via,
        role: m.tactics === null ? null : optionName(m.tactics.role),
        possessed: m.possessed,
        awaitingInput: m.awaitingInput,
      };
    }),
  );
}

export type Member = NonNullable<ReturnType<typeof useMember>>;

/** A class or race the guild hasn't bought yet came as a teaser recruit (ETH-036). */
export function useUntrained(member: Member | null): boolean {
  return useProfileStore((s) => member !== null && !(isAvailable(s.profile, member.classId) && isAvailable(s.profile, member.raceId)));
}
