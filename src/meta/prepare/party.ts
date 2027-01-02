/**
 * The party section (CLAUDE.md §2, step 1): who descends. The party always fills every slot the
 * Guild Hall allows (`capacity(profile, 'partySize', BASE_PARTY_SIZE)`, at most
 * `MAX_PARTY_SIZE`). The player may set a slot's class and race; anything left open is a random
 * recruit from the available classes and races, drawn from the run's seed, with a random name.
 * A slot may instead name an adventurer from the roster (ETH-068, `meta/roster.ts`).
 */
import { z } from 'zod';
import { CLASSES, generateText, GRAMMAR_ADVENTURER_NAME, isStampId, rollRecruitBuild, STAMP_IDS } from '../../content';
import type { AdventurerPicks, StampId } from '../../content';
import type { AdventurerConfig } from '../../sim';
import { idSchema } from '../../content/schema';
import { Rng, textRng } from '../../core';
import { ADVENTURER_ID_PATTERN } from '../adventurers';
import { masteryOf, masteryOverflowLevels } from '../mastery';
import type { Profile } from '../profile';
import type { TalentRanks } from '../slices/loadouts';
import { ownsTalentTrees, playableTalents } from '../talents';
import { capacity, profileGrants } from '../upgrades';
import { availableClasses, availableRaces, teaserClasses, teaserRaces } from './available';
import { defineRunChoice } from './choice';
import type { BuildCtx } from './choice';
import { playablePartyTactic, playablePicks } from './tacticPicks';

/** Party slots before any Guild Hall upgrade. */
export const BASE_PARTY_SIZE = 1;

/** The most adventurers a party can have (CLAUDE.md §2). */
export const MAX_PARTY_SIZE = 4;

/** One slot's wishes. `null` means "random". */
export interface RecruitPick {
  readonly classId: string | null;
  readonly raceId: string | null;
  /** The Forge Stamp (ETH-188) for this slot's kit; `null` is the class's default. Only used once the Smithy's Forge Stamps are owned. */
  readonly stamp?: StampId | null;
  /**
   * This slot's own tactics picks (ETH-196), used only while the slot names a class; any axis left
   * out plays the class's default. Picks the profile can't play are dropped at the run's start.
   */
  readonly tactics?: Partial<AdventurerPicks>;
  /** This slot's own talent build (ETH-088), used while the slot names a class. `{}` clears to 0 spent. */
  readonly talents?: TalentRanks;
  /**
   * The roster adventurer in this slot (ETH-068), with `classId` and `raceId` theirs, so a slot whose
   * adventurer is gone is already a recruit of that class and race. Their build is on their record:
   * read slots through `resolveSlots` (`meta/roster.ts`), which fills it in.
   */
  readonly recordId?: string;
}

export interface PartyChoice {
  /** Slot `i`'s pick. Slots past the end of the list are random recruits. */
  readonly slots: readonly RecruitPick[];
  /** The party's stance and formation (ETH-196). Left out, the neutral defaults. */
  readonly stance?: string;
  readonly formation?: string;
}

export const RANDOM_PICK: RecruitPick = { classId: null, raceId: null };

const pickSchema = z.object({
  classId: idSchema('class').nullable(),
  raceId: idSchema('race').nullable(),
  // A save from before Forge Stamps has no stamp; a stamp that is no longer known reads as the default.
  stamp: z.enum(STAMP_IDS).nullable().optional().catch(null),
  // A save from before the tactics panel has none; a malformed one reads as none.
  tactics: z
    .object({ role: z.string().optional(), range: z.string().optional(), focus: z.string().optional(), habits: z.array(z.string()).optional() })
    .optional()
    .catch(undefined),
  // A save from before talents has none; a malformed one reads as none.
  talents: z.record(z.string(), z.number().int().positive()).optional().catch(undefined),
  recordId: z.string().regex(ADVENTURER_ID_PATTERN).optional().catch(undefined),
});

/** True if the profile owns the Smithy's Forge Stamps (ETH-188): the stamp select shows and stamps are applied. */
export function ownsStamps(profile: Profile): boolean {
  return profileGrants(profile).some(({ grant }) => grant.kind === 'start' && grant.start.perk === 'stamps');
}

/** How many adventurers this profile's runs take. */
export function partySize(profile: Profile): number {
  return Math.min(MAX_PARTY_SIZE, Math.max(1, capacity(profile, 'partySize', BASE_PARTY_SIZE)));
}

/**
 * The chance (ETH-036) that a random class or race pick draws a teaser instead: a class or race
 * a run has revealed but the player hasn't bought. Rolled only while one exists, so a profile
 * with no teasers draws exactly what it did before.
 */
export const TEASER_CHANCE = 0.1;

/** The RNG stream a random recruit's talent roll draws from (`/slot` follows), apart from the `prepare` stream. */
export const RECRUIT_TALENTS_STREAM = 'recruit-talents';

const MAX_NAME_ATTEMPTS = 16;

/**
 * Generates an adventurer name for `slot` not yet in `taken` from `grammar.adventurer_name`,
 * using `textRng(seed, 'recruit-name', slot + '/' + attempt)` so name generation never draws
 * from the `prepare` RNG stream. Falls back to numbering after `MAX_NAME_ATTEMPTS` tries.
 */
export function recruitName(seed: number, slot: number, taken: readonly string[]): string {
  let last = '';
  for (let attempt = 0; attempt < MAX_NAME_ATTEMPTS; attempt++) {
    const name = generateText(GRAMMAR_ADVENTURER_NAME.id, textRng(seed, 'recruit-name', `${slot}/${attempt}`), {}, { strict: true });
    if (!taken.includes(name)) return name;
    last = name;
  }
  return `${last} ${taken.length + 1}`;
}

/**
 * Fills `size` party slots into `ctx.config`: a slot's pick where the profile still allows it,
 * otherwise a random recruit from the available classes and races, with a generated name.
 * `PARTY_CHOICE` applies it with the profile's party size; the sim harness's `--recruits`
 * (ETH-178) applies it through `recruitParty` with the size it was given.
 */
export function fillParty({ profile, seed, rng, config, replay }: BuildCtx, slots: readonly RecruitPick[], size: number): void {
  const classes = availableClasses(profile).map((d) => d.id);
  const races = availableRaces(profile).map((d) => d.id);
  if (classes.length === 0 || races.length === 0) throw new RangeError('No class or race is available to recruit from');
  const teasingClasses = teaserClasses(profile).map((d) => d.id);
  const teasingRaces = teaserRaces(profile).map((d) => d.id);
  /** A random pick: from the teasers with `TEASER_CHANCE` (if there are any), else from the available ones. */
  const randomPick = (open: readonly string[], teasers: readonly string[]) =>
    teasers.length > 0 && rng.chance(TEASER_CHANCE) ? rng.pick(teasers) : rng.pick(open);
  // The roster adventurers going (ETH-068): `slots` come resolved, so each names one who can.
  const named = slots.slice(0, size).map((pick) => (pick.recordId === undefined ? undefined : profile.adventurers.records[pick.recordId]));
  const namedNames = named.flatMap((record) => (record === undefined ? [] : [record.name]));
  for (let i = 0; i < size; i++) {
    const pick = slots[i] ?? RANDOM_PICK;
    const record = named[i];
    // A pick the profile no longer allows is a random recruit instead.
    const classOpen = pick.classId !== null && classes.includes(pick.classId) ? pick.classId : null;
    const raceOpen = pick.raceId !== null && races.includes(pick.raceId) ? pick.raceId : null;
    const drawnClass = classOpen ?? randomPick(classes, teasingClasses);
    const drawnRace = raceOpen ?? randomPick(races, teasingRaces);
    // A Rematch replays who went in an open slot, if the slot still allows them. The draws above
    // are made all the same, so no other draw moves.
    const was = record === undefined ? replay?.[i] : undefined;
    const allowed = was !== undefined && (classOpen ?? was.classId) === was.classId && (raceOpen ?? was.raceId) === was.raceId;
    const again = allowed && !namedNames.includes(was.name) ? was : undefined;
    const classId = again?.classId ?? drawnClass;
    const raceId = again?.raceId ?? drawnRace;
    const name = record?.name ?? again?.name ?? recruitName(seed, i, [...namedNames, ...config.party.map((m) => m.name)]);
    config.party.push(partyMember(profile, pick, { name, classId, raceId }, () => Rng.seeded(seed, `${RECRUIT_TALENTS_STREAM}/${i}`)));
  }
}

/**
 * The config entry for one recruit of a known class and race: the slot's pick decides their stamp,
 * tactics and talents. `talentRng` seeds a random recruit's talent roll; `null` rolls none, for the
 * Prepare screen's stat preview (ETH-397), which can't know the run's seed.
 */
export function partyMember(
  profile: Profile,
  pick: RecruitPick,
  { name, classId, raceId }: Pick<AdventurerConfig, 'name' | 'classId' | 'raceId'>,
  talentRng: (() => Rng) | null,
): AdventurerConfig {
  // Forge Stamps (ETH-188): the slot's pick, else the class's default, resolved here so the sim sees one id. No RNG is drawn.
  const stamp = ownsStamps(profile) ? (isStampId(pick.stamp) ? pick.stamp : CLASSES.get(classId).stamp) : undefined;
  // The slot's own tactics (ETH-196) count only for a class the player chose; a random recruit plays its class default.
  const chosenSlot = pick.classId !== null && classId === pick.classId;
  // Class Mastery budget & overflow (ETH-088): overflow applies past level 40 regardless of Training Grounds;
  // talent spending opens once Training Grounds is owned. There are no class default builds (ETH-217): a
  // chosen slot plays the build it carries (blank for a class newly put in the slot), and a random recruit
  // rolls one from the guild's Mastery points, from a stream of its own so no other draw moves.
  const mastery = CLASSES.has(classId) ? masteryOf(profile, classId) : undefined;
  const budget = mastery?.points ?? 0;
  const overflow = mastery === undefined ? 0 : masteryOverflowLevels(mastery.level);
  const resolvedTalents =
    ownsTalentTrees(profile) && CLASSES.has(classId)
      ? chosenSlot
        ? pick.talents === undefined
          ? {}
          : playableTalents(profile, classId, pick.talents, { budget })
        : budget > 0 && talentRng !== null
          ? rollRecruitBuild(classId, budget, talentRng())
          : {}
      : {};
  // Class-only and talent-gated options (ETH-038) count against the class and the talents the adventurer starts with.
  const tactics = chosenSlot ? playablePicks(profile, pick.tactics, { classId, talents: resolvedTalents }) : undefined;
  return {
    name,
    classId,
    raceId,
    ...(stamp === undefined ? {} : { stamp }),
    ...(tactics === undefined ? {} : { tactics }),
    ...(Object.keys(resolvedTalents).length === 0 ? {} : { talents: resolvedTalents }),
    ...(overflow > 0 ? { masteryOverflow: overflow } : {}),
  };
}

export const PARTY_CHOICE = defineRunChoice<PartyChoice>({
  schema: z.object({
    slots: z.array(pickSchema).max(MAX_PARTY_SIZE),
    stance: z.string().optional().catch(undefined),
    formation: z.string().optional().catch(undefined),
  }),
  init: () => ({ slots: [] }),
  apply: (ctx, choice) => {
    fillParty(ctx, choice.slots, partySize(ctx.profile));
    // The party's stance and formation (ETH-196): an unknown, wrong-axis or locked pick plays the default.
    const stance = playablePartyTactic(ctx.profile, 'stance', choice.stance);
    const formation = playablePartyTactic(ctx.profile, 'formation', choice.formation);
    if (stance !== undefined || formation !== undefined) {
      ctx.config.tactics = { ...(stance === undefined ? {} : { stance }), ...(formation === undefined ? {} : { formation }) };
    }
  },
});

/** `pick` without its own tactics (ETH-196): when the class changes, picks made for the old class no longer apply. */
export function withoutTactics(pick: RecruitPick): RecruitPick {
  const { tactics, ...rest } = pick;
  void tactics;
  return rest;
}

/**
 * `pick` without its own tactics or talents (ETH-088), and without its adventurer (ETH-068): used
 * when a Prepare slot switches class, which makes it a recruit.
 */
export function withoutBuild(pick: RecruitPick): RecruitPick {
  const { tactics, talents, recordId, ...rest } = pick;
  void tactics;
  void talents;
  void recordId;
  return rest;
}
