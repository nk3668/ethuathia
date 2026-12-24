import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { MAX_HABITS } from '../../content';
import type { AdventurerPicks } from '../../content';
import { isTacticAvailable, ownsTalentTrees } from '../../meta';
import type { AdventurerBuildId } from '../../meta';
import type { EntityId, TacticPicks } from '../../sim';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive } from '../stores/runStore';
import { useSimStore } from '../stores/simStore';
import { intentView } from './intentText';
import type { IntentView } from './intentText';

export interface MemberRow {
  id: EntityId;
  name: string;
  classId: string;
  alive: boolean;
  tactics: TacticPicks | null;
  talents: Record<string, number>;
  intent: IntentView | null;
}

/**
 * The members as the tactics controls need them. The selector returns one string, so they only
 * re-render when a pick or an intent changes, not on every step.
 */
export function useMembers(): MemberRow[] {
  const key = useSimStore((s) =>
    JSON.stringify(
      (s.snapshot?.party ?? []).map((m): MemberRow => ({
        id: m.id,
        name: m.name,
        classId: m.classId,
        alive: m.alive,
        tactics: m.tactics,
        talents: m.talents,
        intent: m.intent === null ? null : intentView(m.intent),
      })),
    ),
  );
  return useMemo(() => JSON.parse(key) as MemberRow[], [key]);
}

/**
 * Which saved build each adventurer's picks came from, so a saved party loadout can point at it.
 * The party view and an adventurer's details share it, so the right panel owns it.
 */
export type BuildLinks = readonly [
  ReadonlyMap<EntityId, AdventurerBuildId>,
  Dispatch<SetStateAction<ReadonlyMap<EntityId, AdventurerBuildId>>>,
];

export function useBuildLinks(): BuildLinks {
  return useState<ReadonlyMap<EntityId, AdventurerBuildId>>(() => new Map());
}

/** The adventurer-scope `setTactics` fields of `picks` (never the party stance or formation), with a mutable copy of the habits. */
export function tacticsFields(picks: Partial<AdventurerPicks>) {
  const { role, range, focus, habits } = picks;
  return {
    ...(role === undefined ? {} : { role }),
    ...(range === undefined ? {} : { range }),
    ...(focus === undefined ? {} : { focus }),
    ...(habits === undefined ? {} : { habits: [...habits] }),
  };
}

/** What both halves of the tactics controls read and send. Nothing here switches tactics by itself. */
export function useTactics() {
  const profile = useProfileStore((s) => s.profile);
  const runActive = useRunActive();
  const slots = useSimStore((s) => s.snapshot?.habitSlots ?? MAX_HABITS);
  const hits = useSimStore((s) => s.optionHits);
  const send = useSimStore((s) => s.send);
  const members = useMembers();
  return {
    profile,
    runActive,
    slots,
    hits,
    send,
    members,
    isLocked: (id: string) => !isTacticAvailable(profile, id),
    saveTalents: ownsTalentTrees(profile),
    setAdventurer: (actor: EntityId, patch: Partial<AdventurerPicks>) => send({ type: 'setTactics', actor, ...tacticsFields(patch) }),
  };
}
