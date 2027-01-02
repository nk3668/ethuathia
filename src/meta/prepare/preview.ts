/**
 * The stats each party slot would start the run with (ETH-397), for the Prepare screen. There is no
 * formula here: the party is configured as `buildRunConfig` configures it, started with `createRun`
 * on a tiny hand-written room, and read back from the sim. Race, gear, Town upgrades, talents,
 * Omens and opt-ins all count because the real run start counts them.
 *
 * Pure: no record ids are issued (that is `startRun`) and the profile is not changed.
 */
import { ATTRIBUTE_IDS } from '../../content';
import type { AttributeId } from '../../content';
import { createRun, getAttributes, statValue } from '../../sim';
import type { AdventurerConfig, Entity, RunConfig, RunState } from '../../sim';
import { masteryOf } from '../mastery';
import { resolveSlots } from '../roster';
import type { Profile } from '../profile';
import { ownsTalentTrees } from '../talents';
import { availableClasses, availableRaces, teaserClasses, teaserRaces } from './available';
import { buildRunConfig } from './build';
import type { RunChoices } from './index';
import { partyMember, partySize, RANDOM_PICK } from './party';
import type { RecruitPick } from './party';

export type PreviewStat = AttributeId | 'hp' | 'mp';

/** A starting value; `min` and `max` differ where a random class or race could give either. */
export interface StatRange {
  readonly min: number;
  readonly max: number;
}

export interface HeroPreview {
  /** `null` while both class and race are random, or if the run could not be set up. */
  readonly stats: Readonly<Record<PreviewStat, StatRange>> | null;
  /** True if a random recruit's rolled talents could change these numbers; they are not counted. */
  readonly beforeRolledTalents: boolean;
}

/** Any seed will do: nothing the preview reads depends on it (the tests check this against real runs). */
const PREVIEW_SEED = 1;

/** A room for up to four adventurers. */
const PREVIEW_FLOOR = ['######', '#@@@@#', '######'];

/** `config` cut down to what shapes the party's stats, on the preview room. */
function previewConfig(config: RunConfig, party: AdventurerConfig[]): RunConfig {
  const rest: RunConfig = { ...config };
  delete rest.contracts;
  delete rest.openSections;
  delete rest.bonusSections;
  delete rest.startCrate;
  delete rest.townSupplies;
  delete rest.supplyRoom;
  return { ...rest, party, floorText: PREVIEW_FLOOR, monsters: false };
}

function readStats(state: RunState, slot: number): Record<PreviewStat, number> {
  const entity = state.entities[state.party[slot] as number] as Entity;
  const attributes = getAttributes(entity);
  return {
    ...(Object.fromEntries(ATTRIBUTE_IDS.map((id) => [id, attributes[id].value])) as Record<AttributeId, number>),
    hp: statValue(state, entity, 'hp'),
    mp: statValue(state, entity, 'mp'),
  };
}

function widen(into: Record<PreviewStat, StatRange> | null, values: Record<PreviewStat, number>): Record<PreviewStat, StatRange> {
  return Object.fromEntries(
    (Object.keys(values) as PreviewStat[]).map((id) => {
      const value = values[id];
      const had = into?.[id];
      return [id, had === undefined ? { min: value, max: value } : { min: Math.min(had.min, value), max: Math.max(had.max, value) }];
    }),
  ) as Record<PreviewStat, StatRange>;
}

/** One preview per unlocked party slot. */
export function previewParty(profile: Profile, remembered: RunChoices): HeroPreview[] {
  const choices: RunChoices = { ...remembered, party: resolveSlots(profile, remembered.party) };
  const size = partySize(profile);
  const openClasses = availableClasses(profile).map((d) => d.id);
  const openRaces = availableRaces(profile).map((d) => d.id);
  // What a random pick can roll, teasers included (ETH-036). Only numbers leave here, never names.
  const rollClasses = [...openClasses, ...teaserClasses(profile).map((d) => d.id)];
  const rollRaces = [...openRaces, ...teaserRaces(profile).map((d) => d.id)];
  const slots = Array.from({ length: size }, (_, i) => {
    const pick: RecruitPick = choices.party.slots[i] ?? RANDOM_PICK;
    // As in `fillParty`: a pick the profile no longer allows is a random one.
    const classId = pick.classId !== null && openClasses.includes(pick.classId) ? pick.classId : null;
    const raceId = pick.raceId !== null && openRaces.includes(pick.raceId) ? pick.raceId : null;
    return { pick: { ...pick, classId, raceId }, classes: classId === null ? rollClasses : [classId], races: raceId === null ? rollRaces : [raceId] };
  });
  const beforeRolledTalents =
    ownsTalentTrees(profile) && slots.some((s) => s.pick.classId === null && s.classes.some((id) => masteryOf(profile, id).points > 0));
  const unknown = slots.map(() => ({ stats: null, beforeRolledTalents }));
  if (openClasses.length === 0 || openRaces.length === 0) return unknown;

  const member = (slot: number, classId: string, raceId: string) =>
    partyMember(profile, (slots[slot] as (typeof slots)[number]).pick, { name: `Recruit ${slot + 1}`, classId, raceId }, null);

  try {
    const base = buildRunConfig(profile, choices, PREVIEW_SEED);
    // Teammates matter (a party aura talent raises everyone's HP), so the whole party starts together.
    const party = slots.map((s, i) => member(i, s.classes[0] as string, s.races[0] as string));
    return slots.map((s, i) => {
      if (s.pick.classId === null && s.pick.raceId === null) return { stats: null, beforeRolledTalents };
      let stats: Record<PreviewStat, StatRange> | null = null;
      for (const classId of s.classes) {
        for (const raceId of s.races) {
          const tried = party.map((m, j) => (j === i ? member(i, classId, raceId) : m));
          stats = widen(stats, readStats(createRun(previewConfig(base, tried), PREVIEW_SEED), i));
        }
      }
      return { stats, beforeRolledTalents };
    });
  } catch {
    // A choice the run can't start with: Descend says why. The preview just has no numbers.
    return unknown;
  }
}
