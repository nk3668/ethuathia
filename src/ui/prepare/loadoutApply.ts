/**
 * Shared helper for applying a starter or saved party loadout during Prepare (ETH-164, ETH-384).
 * Used identically by `PartyPanel` (Embark) and `TacticsPanel` (Builds & Talents).
 */
import type { Dispatch, SetStateAction } from 'react';
import { DEFAULT_FORMATION, DEFAULT_STANCE } from '../../content';
import type { ClassDef, LoadoutDef, TacticWielder } from '../../content';
import {
  applyPartyLoadout,
  effectiveSlotTalents,
  habitSlotsOf,
  mergeAppliedSlotPicks,
  RANDOM_PICK,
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
  const activeSlots = slotClasses.map((cls) => cls !== undefined);
  const applied = applyPartyLoadout(profile, loadout, {
    slotCount,
    habitSlots: slots,
    activeSlots,
    slotClasses: slotClasses.map((cls) => cls?.id),
    slotTalents: slotClasses.map((cls, i) =>
      cls === undefined ? undefined : effectiveSlotTalents(profile, cls.id, party.slots[i]?.talents),
    ),
  });

  const wielder = (i: number, talents: TalentRanks | undefined): TacticWielder | undefined => {
    const cls = slotClasses[i];
    return cls === undefined ? undefined : { classId: cls.id, talents: effectiveSlotTalents(profile, cls.id, talents) };
  };

  const next = Array.from({ length: Math.max(party.slots.length, applied.slots.length) }, (_, j) => party.slots[j] ?? RANDOM_PICK);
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
      const cls = slotClasses[i];
      if (slotRes?.applied !== true || cls === undefined) continue;
      if (slotRes.buildId !== undefined) links.set(i, { buildId: slotRes.buildId, classId: cls.id });
      else links.delete(i);
    }
    return links;
  });

  const anyRandom = applied.slots.some((_, i) => !activeSlots[i]);
  return {
    skipped: applied.skipped,
    ...(anyRandom ? { note: 'Random slots keep their class default.' } : {}),
  };
}
