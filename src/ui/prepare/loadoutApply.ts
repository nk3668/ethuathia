/**
 * Shared helper for applying a starter or saved party loadout during Prepare (ETH-164, ETH-384).
 * Used identically by `PartyPanel` (Embark) and `TacticsPanel` (Builds & Talents).
 */
import type { Dispatch, SetStateAction } from 'react';
import { DEFAULT_FORMATION, DEFAULT_STANCE, defName } from '../../content';
import type { ClassDef, LoadoutDef, TacticWielder } from '../../content';
import {
  applyPartyLoadout,
  availableClasses,
  availableRaces,
  effectiveSlotTalents,
  habitSlotsOf,
  mergeAppliedSlotPicks,
  RANDOM_PICK,
  withoutBuild,
} from '../../meta';
import type { PartyChoice, PartyLoadoutRecord, Profile, RunChoiceKey, RunChoices, SkippedOption, TalentRanks } from '../../meta';
import type { PrepareBuildLinks } from './types';

/** `party` with the party-wide `patch` applied; a pick equal to the default is left out, so the saved choice stays small. */
export function withPartyPicks(party: PartyChoice, patch: { stance?: string; formation?: string }): PartyChoice {
  const { stance: oldStance, formation: oldFormation, ...rest } = party;
  const stance = patch.stance ?? oldStance;
  const formation = patch.formation ?? oldFormation;
  return {
    ...rest,
    ...(stance === undefined || stance === DEFAULT_STANCE ? {} : { stance }),
    ...(formation === undefined || formation === DEFAULT_FORMATION ? {} : { formation }),
  };
}

export interface ApplyPreparePartyLoadoutArgs {
  readonly profile: Profile;
  readonly party: PartyChoice;
  readonly loadout: LoadoutDef | PartyLoadoutRecord;
  readonly slotCount: number;
  readonly slotClasses: readonly (ClassDef | undefined)[];
  readonly update: <K extends RunChoiceKey>(key: K, value: RunChoices[K]) => void;
  readonly setLinkedBuilds: Dispatch<SetStateAction<PrepareBuildLinks>>;
}

export function applyPreparePartyLoadout({
  profile,
  party,
  loadout,
  slotCount,
  slotClasses,
  update,
  setLinkedBuilds,
}: ApplyPreparePartyLoadoutArgs): { readonly skipped: readonly SkippedOption[]; readonly note?: string } {
  const slots = habitSlotsOf(profile);
  const roster = 'roster' in loadout ? loadout.roster : undefined;
  const hasRoster = roster !== undefined && roster.length > 0;
  const availClasses = hasRoster ? availableClasses(profile) : [];
  const availRaces = hasRoster ? availableRaces(profile) : [];
  const skippedRoster: string[] = [];

  const baseSlots = Array.from({ length: Math.max(party.slots.length, hasRoster ? Math.min(slotCount, roster.length) : 0) }, (_, j) => party.slots[j] ?? RANDOM_PICK);
  const effectiveClasses: (ClassDef | undefined)[] = Array.from({ length: slotCount }, (_, i) => slotClasses[i]);

  if (hasRoster) {
    const count = Math.min(slotCount, roster.length);
    for (let i = 0; i < count; i++) {
      const desired = roster[i];
      if (desired === undefined) continue;
      const existing = baseSlots[i] ?? RANDOM_PICK;
      let nextClassId = existing.classId;
      if (desired.classId === null) {
        nextClassId = null;
      } else if (availClasses.some((c) => c.id === desired.classId)) {
        nextClassId = desired.classId;
      } else {
        skippedRoster.push(`${defName(desired.classId)} (locked class)`);
      }

      let nextRaceId = existing.raceId;
      if (desired.raceId === null) {
        nextRaceId = null;
      } else if (availRaces.some((r) => r.id === desired.raceId)) {
        nextRaceId = desired.raceId;
      } else {
        skippedRoster.push(`${defName(desired.raceId)} (locked race)`);
      }

      const classChanged = nextClassId !== existing.classId;
      // A loadout names classes, not people: a named adventurer of the class it wants stays, race and all (ETH-068).
      if (!classChanged && existing.recordId !== undefined) nextRaceId = existing.raceId;
      baseSlots[i] = {
        ...(classChanged ? withoutBuild(existing) : existing),
        classId: nextClassId,
        raceId: nextRaceId,
      };
      effectiveClasses[i] = nextClassId === null ? undefined : availClasses.find((c) => c.id === nextClassId);
    }
  }

  const activeSlots = effectiveClasses.map((cls) => cls !== undefined);
  const applied = applyPartyLoadout(profile, loadout, {
    slotCount,
    habitSlots: slots,
    activeSlots,
    slotClasses: effectiveClasses.map((cls) => cls?.id),
    slotTalents: effectiveClasses.map((cls, i) =>
      cls === undefined ? undefined : effectiveSlotTalents(profile, cls.id, baseSlots[i]?.talents),
    ),
  });

  const wielder = (i: number, talents: TalentRanks | undefined): TacticWielder | undefined => {
    const cls = effectiveClasses[i];
    return cls === undefined ? undefined : { classId: cls.id, talents: effectiveSlotTalents(profile, cls.id, talents) };
  };

  const next = Array.from({ length: Math.max(baseSlots.length, applied.slots.length) }, (_, j) => baseSlots[j] ?? RANDOM_PICK);
  for (let i = 0; i < applied.slots.length; i++) {
    const slotRes = applied.slots[i];
    if (slotRes?.applied !== true) continue;
    const existing = next[i] ?? RANDOM_PICK;
    next[i] = {
      ...existing,
      tactics: mergeAppliedSlotPicks(profile, existing.tactics, slotRes.picks, wielder(i, slotRes.talents ?? existing.talents)),
      ...(slotRes.talents === undefined ? {} : { talents: slotRes.talents }),
    };
  }

  update(
    'party',
    withPartyPicks(
      { ...party, slots: next },
      {
        ...(applied.stance === undefined ? {} : { stance: applied.stance }),
        ...(applied.formation === undefined ? {} : { formation: applied.formation }),
      },
    ),
  );

  setLinkedBuilds((prev) => {
    const links = new Map(prev);
    for (let i = 0; i < applied.slots.length; i++) {
      const slotRes = applied.slots[i];
      const cls = effectiveClasses[i];
      if (slotRes?.applied !== true || cls === undefined) continue;
      if (slotRes.buildId !== undefined) links.set(i, { buildId: slotRes.buildId, classId: cls.id });
      else links.delete(i);
    }
    return links;
  });

  const notes: string[] = [];
  if (hasRoster) notes.push('Squad classes & races applied.');
  if (skippedRoster.length > 0) notes.push(`Kept current slot for ${skippedRoster.join(', ')}.`);
  if (applied.slots.some((_, i) => !activeSlots[i])) notes.push('Random slots keep their class default.');
  return {
    skipped: applied.skipped,
    ...(notes.length === 0 ? {} : { note: notes.join(' ') }),
  };
}
