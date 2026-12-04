/**
 * The `loadouts` slice (ETH-164, CLAUDE.md §5.2): player-saved party loadouts and per-adventurer
 * builds, persisted with the profile across runs.
 *
 * - **Party loadouts** (`party_loadout.<n>`) hold `stance`, `formation` and up to
 *   `MAX_LOADOUT_SLOTS` slot entries, each either referencing a saved adventurer build (`ref`) or
 *   carrying an embedded copy (`inline`).
 * - **Adventurer builds** (`build.<n>`) hold `role`, `range`, `focus`, `habits` and a `talents`
 *   rank map (`{}` until M4 ETH-088 populates class talent trees, which save directly into these
 *   records rather than a separate list).
 *
 * Adding a new slice requires no bump to `SAVE_VERSION`: older saves without `loadouts` start
 * cleanly at `init()` with a load note.
 */
import { z } from 'zod';
import { MAX_HABITS, MAX_LOADOUT_SLOTS } from '../../content';
import { defineSlice } from '../slice';

/** A saved party loadout id: `party_loadout.<n>`, issued from `Loadouts.nextPartyId`. */
export type PartyLoadoutId = string;

/** A saved adventurer build id: `build.<n>`, issued from `Loadouts.nextBuildId`. */
export type AdventurerBuildId = string;

export const PARTY_LOADOUT_ID_PATTERN = /^party_loadout\.[1-9][0-9]*$/;
export const ADVENTURER_BUILD_ID_PATTERN = /^build\.[1-9][0-9]*$/;

export const MAX_LOADOUT_NAME = 40;
export const MAX_SAVED_PARTY_LOADOUTS = 50;
export const MAX_SAVED_BUILDS = 100;

/** Spent talent ranks keyed by talent node id (empty `{}` until M4 ETH-088). */
export type TalentRanks = Readonly<Record<string, number>>;

/** One adventurer's saved build: tactics picks plus talent build placeholder. */
export interface AdventurerBuildData {
  readonly role: string;
  readonly range: string;
  readonly focus: string;
  readonly habits: readonly string[];
  readonly talents: TalentRanks;
  /** Optional class id hint for future M4 class-scoped talent trees (`ETH-088`). */
  readonly classId?: string;
}

/** Named per-adventurer build saved on the profile (`build.<n>`). */
export interface AdventurerBuildRecord extends AdventurerBuildData {
  readonly id: AdventurerBuildId;
  readonly name: string;
}

/** One party loadout slot: either a reference to a saved build or an embedded build snapshot. */
export type PartyLoadoutSlot =
  | { readonly kind: 'ref'; readonly buildId: AdventurerBuildId }
  | { readonly kind: 'inline'; readonly build: AdventurerBuildData };

/** Named party loadout saved on the profile (`party_loadout.<n>`). */
export interface PartyLoadoutRecord {
  readonly id: PartyLoadoutId;
  readonly name: string;
  readonly stance: string;
  readonly formation: string;
  readonly slots: readonly PartyLoadoutSlot[];
}

export interface Loadouts {
  readonly nextPartyId: number;
  readonly nextBuildId: number;
  readonly party: Readonly<Record<PartyLoadoutId, PartyLoadoutRecord>>;
  readonly builds: Readonly<Record<AdventurerBuildId, AdventurerBuildRecord>>;
}

export function partyLoadoutId(n: number): PartyLoadoutId {
  return `party_loadout.${n}`;
}

export function partyLoadoutIdNumber(id: string): number {
  return PARTY_LOADOUT_ID_PATTERN.test(id) ? Number(id.slice('party_loadout.'.length)) : 0;
}

export function adventurerBuildId(n: number): AdventurerBuildId {
  return `build.${n}`;
}

export function adventurerBuildIdNumber(id: string): number {
  return ADVENTURER_BUILD_ID_PATTERN.test(id) ? Number(id.slice('build.'.length)) : 0;
}

const nextIdSchema = z.number().int().min(1);
const nameSchema = z.string().trim().min(1).max(MAX_LOADOUT_NAME);
const tacticIdSchema = z.string().trim().min(1);
const talentsSchema = z.record(z.string().min(1), z.number().int().nonnegative());

const buildDataSchema: z.ZodType<AdventurerBuildData> = z.strictObject({
  role: tacticIdSchema,
  range: tacticIdSchema,
  focus: tacticIdSchema,
  habits: z.array(tacticIdSchema).max(MAX_HABITS),
  talents: talentsSchema,
  classId: z.string().trim().min(1).optional(),
});

const buildRecordSchema: z.ZodType<AdventurerBuildRecord> = z.strictObject({
  id: z.string().regex(ADVENTURER_BUILD_ID_PATTERN),
  name: nameSchema,
  role: tacticIdSchema,
  range: tacticIdSchema,
  focus: tacticIdSchema,
  habits: z.array(tacticIdSchema).max(MAX_HABITS),
  talents: talentsSchema,
  classId: z.string().trim().min(1).optional(),
});

const partySlotSchema: z.ZodType<PartyLoadoutSlot> = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('ref'), buildId: z.string().regex(ADVENTURER_BUILD_ID_PATTERN) }),
  z.strictObject({ kind: z.literal('inline'), build: buildDataSchema }),
]);

const partyRecordSchema: z.ZodType<PartyLoadoutRecord> = z.strictObject({
  id: z.string().regex(PARTY_LOADOUT_ID_PATTERN),
  name: nameSchema,
  stance: tacticIdSchema,
  formation: tacticIdSchema,
  slots: z.array(partySlotSchema).max(MAX_LOADOUT_SLOTS),
});

const loadoutsSchema: z.ZodType<Loadouts> = z
  .strictObject({
    nextPartyId: nextIdSchema,
    nextBuildId: nextIdSchema,
    party: z.record(z.string().regex(PARTY_LOADOUT_ID_PATTERN), partyRecordSchema),
    builds: z.record(z.string().regex(ADVENTURER_BUILD_ID_PATTERN), buildRecordSchema),
  })
  .superRefine((slice, ctx) => {
    const problem = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });

    if (Object.keys(slice.builds).length > MAX_SAVED_BUILDS) {
      problem(['builds'], `at most ${MAX_SAVED_BUILDS} saved adventurer builds`);
    }
    if (Object.keys(slice.party).length > MAX_SAVED_PARTY_LOADOUTS) {
      problem(['party'], `at most ${MAX_SAVED_PARTY_LOADOUTS} saved party loadouts`);
    }
    for (const [key, rec] of Object.entries(slice.builds)) {
      if (rec.id !== key) problem(['builds', key, 'id'], `does not match key "${key}"`);
      if (adventurerBuildIdNumber(rec.id) >= slice.nextBuildId) {
        problem(['builds', key, 'id'], `exceeds nextBuildId ${slice.nextBuildId}`);
      }
    }
    for (const [key, rec] of Object.entries(slice.party)) {
      if (rec.id !== key) problem(['party', key, 'id'], `does not match key "${key}"`);
      if (partyLoadoutIdNumber(rec.id) >= slice.nextPartyId) {
        problem(['party', key, 'id'], `exceeds nextPartyId ${slice.nextPartyId}`);
      }
      rec.slots.forEach((slot, i) => {
        if (slot.kind === 'ref' && !Object.hasOwn(slice.builds, slot.buildId)) {
          problem(['party', key, 'slots', i, 'buildId'], `references unknown adventurer build "${slot.buildId}"`);
        }
      });
    }
  });

export const loadoutsSlice = defineSlice<Loadouts>({
  version: 1,
  schema: loadoutsSchema,
  init: () => ({ nextPartyId: 1, nextBuildId: 1, party: {}, builds: {} }),
});
