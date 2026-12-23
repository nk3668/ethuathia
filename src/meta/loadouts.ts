/**
 * Pure read, save, rename, delete and apply API for party loadouts and per-adventurer builds
 * (ETH-164, CLAUDE.md §5.2).
 *
 * - Shipped loadouts come from `LOADOUTS` (`src/content/loadouts.ts`).
 * - Saved party loadouts (`party_loadout.<n>`) and saved adventurer builds (`build.<n>`) live in
 *   `profile.loadouts` (`src/meta/slices/loadouts.ts`).
 * - Deleting a saved adventurer build automatically converts any `{ kind: 'ref', buildId }` slot
 *   in saved party loadouts into an `{ kind: 'inline', build }` copy so no party loadout breaks.
 * - Applying a build or party loadout filters out options that are currently locked, unknown, on
 *   the wrong axis, exclusive with an already-kept habit, or past the active habit-slot limit,
 *   returning a structured `SkippedOption[]` list and a human-readable `formatSkippedOptions` summary.
 */
import {
  BUILDINGS,
  tacticFitProblem,
  classTalentTrees,
  LOADOUTS,
  MAX_HABITS,
  TACTICS,
  TALENTS,
  UPGRADES,
  pointsSpent,
} from '../content';
import type { AdventurerPicks, LoadoutDef, TacticAxis, TacticWielder } from '../content';
import { habitSlotsOf } from './prepare/habits';
import { MAX_PARTY_SIZE } from './prepare/party';
import { isTacticAvailable, SINGLE_PICK_AXES } from './prepare/tacticPicks';
import type { Profile } from './profile';
import { ownsTalentTrees, playableTalents, talentBudget } from './talents';
import {
  adventurerBuildId,
  adventurerBuildIdNumber,
  MAX_LOADOUT_NAME,
  MAX_SAVED_BUILDS,
  MAX_SAVED_PARTY_LOADOUTS,
  partyLoadoutId,
  partyLoadoutIdNumber,
} from './slices/loadouts';
import type {
  AdventurerBuildData,
  AdventurerBuildId,
  AdventurerBuildRecord,
  Loadouts,
  PartyLoadoutId,
  PartyLoadoutRecord,
  PartyLoadoutRosterSlot,
  PartyLoadoutSlot,
  TalentRanks,
} from './slices/loadouts';

export type SkipReason =
  | 'locked'
  | 'overSlots'
  | 'exclusive'
  | 'unknown'
  | 'wrongAxis'
  | 'duplicate'
  | 'missingBuild'
  | 'wrongClass'
  | 'needsTalent'
  | 'overBudget'
  | 'inRun';

export interface SkippedOption {
  readonly axis: TacticAxis | 'build' | 'talent';
  readonly id: string;
  readonly name: string;
  readonly reason: SkipReason;
  /** 0-based party slot index when skipped on a party loadout slot; omitted for party-wide or single-build applies. */
  readonly slot?: number;
  /** For `reason === 'locked'`, the Library/Town upgrade node and building that unlock this option. */
  readonly unlockedBy?: { readonly node: string; readonly building: string };
  /** For `reason === 'exclusive'`, the kept habit name it clashed with. */
  readonly clashesWith?: string;
  /** For `reason === 'overSlots'`, the habit slot limit that was exceeded. */
  readonly habitSlots?: number;
  /** For a tactic option skipped as `wrongClass` or `needsTalent` (ETH-038), the short reason: "Reaver only" or "needs the Bulwark talent". */
  readonly fitLabel?: string;
}

export interface AppliedBuild {
  /** Accepted picks; any skipped single-axis option is omitted so the caller keeps the existing playable option. */
  readonly picks: Partial<AdventurerPicks> & { readonly habits: readonly string[] };
  /** Accepted talent ranks when a build carries talents and they apply; omitted otherwise. */
  readonly talents?: TalentRanks;
  readonly skipped: readonly SkippedOption[];
}

export interface AppliedPartySlot extends AppliedBuild {
  /** False when the slot was inactive at apply time (Random recruit in Prepare, or fallen/non-tactical member in run). */
  readonly applied: boolean;
  /** Set when the slot resolved from a `{ kind: 'ref', buildId }` link so the UI can preserve the link. */
  readonly buildId?: AdventurerBuildId;
}

export interface AppliedPartyLoadout {
  readonly stance?: string;
  readonly formation?: string;
  readonly slots: readonly AppliedPartySlot[];
  readonly skipped: readonly SkippedOption[];
}

export interface SaveAdventurerBuildInput extends AdventurerBuildData {
  readonly name: string;
}

export interface SavePartyLoadoutInput {
  readonly name: string;
  readonly stance: string;
  readonly formation: string;
  readonly slots: readonly PartyLoadoutSlot[];
  readonly roster?: readonly PartyLoadoutRosterSlot[];
}

export interface ApplyBuildOptions {
  readonly habitSlots?: number;
  /** Target adventurer's class id, needed when the build includes talents; also what class-only options are checked against (ETH-038). */
  readonly classId?: string;
  /** The target adventurer's current talent ranks: what a talent-gated option (ETH-038) is checked against when the build brings none. */
  readonly talents?: TalentRanks;
  /** False during an active run: tactics apply, while any non-empty talents report `inRun`. */
  readonly allowTalents?: boolean;
}

export interface ApplyPartyLoadoutOptions {
  /** Number of party slots to apply (clamped to `loadout.slots.length`). Defaults to `loadout.slots.length`. */
  readonly slotCount?: number;
  /** Habit slot limit to enforce (defaults to `habitSlotsOf(profile)`). */
  readonly habitSlots?: number;
  /** Per-slot active mask (`false` skips applying that slot cleanly). */
  readonly activeSlots?: readonly boolean[];
  /** Per-slot target class id for talent matching and class-only options. */
  readonly slotClasses?: readonly (string | undefined)[];
  /** Per-slot current talent ranks, for talent-gated options (ETH-038). */
  readonly slotTalents?: readonly (TalentRanks | undefined)[];
  /** False during an active run: tactics apply, while any non-empty talents report `inRun`. */
  readonly allowTalents?: boolean;
}

/** Normalizes and validates a loadout or build display name. */
export function normalizeLoadoutName(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, ' ');
  if (clean.length === 0) throw new RangeError('Loadout name must not be empty.');
  if (clean.length > MAX_LOADOUT_NAME) {
    throw new RangeError(`Loadout name must be at most ${MAX_LOADOUT_NAME} characters.`);
  }
  return clean;
}

function cloneBuildData(
  build: Pick<AdventurerPicks, 'role' | 'range' | 'focus' | 'habits'> & {
    readonly talents?: TalentRanks;
    readonly classId?: string;
  },
): AdventurerBuildData {
  const classId = build.classId?.trim();
  return {
    role: build.role,
    range: build.range,
    focus: build.focus,
    habits: [...build.habits],
    ...(build.talents === undefined ? {} : { talents: { ...build.talents } }),
    ...(classId !== undefined && classId.length > 0 ? { classId } : {}),
  };
}

function cloneSlot(profile: Profile, slot: PartyLoadoutSlot): PartyLoadoutSlot {
  if (slot.kind === 'ref') {
    if (!Object.hasOwn(profile.loadouts.builds, slot.buildId)) {
      throw new RangeError(`Unknown saved adventurer build "${slot.buildId}".`);
    }
    return { kind: 'ref', buildId: slot.buildId };
  }
  return { kind: 'inline', build: cloneBuildData(slot.build) };
}

function withLoadouts(profile: Profile, loadouts: Loadouts): Profile {
  return { ...profile, loadouts };
}

/** All saved party loadouts on `profile`, in creation order. */
export function savedPartyLoadouts(profile: Profile): PartyLoadoutRecord[] {
  return Object.values(profile.loadouts.party).sort((a, b) => partyLoadoutIdNumber(a.id) - partyLoadoutIdNumber(b.id));
}

/** All saved adventurer builds on `profile`, in creation order. */
export function savedAdventurerBuilds(profile: Profile): AdventurerBuildRecord[] {
  return Object.values(profile.loadouts.builds).sort((a, b) => adventurerBuildIdNumber(a.id) - adventurerBuildIdNumber(b.id));
}

/** True when `id` belongs to a shipped starter loadout in `LOADOUTS`. */
export function isShippedLoadoutId(id: string): boolean {
  return LOADOUTS.has(id);
}

/** Looks up either a shipped loadout (`loadout.*`) or a player-saved party loadout (`party_loadout.*`). */
export function partyLoadoutById(profile: Profile, id: string): LoadoutDef | PartyLoadoutRecord | undefined {
  if (LOADOUTS.has(id)) return LOADOUTS.get(id);
  return Object.hasOwn(profile.loadouts.party, id) ? profile.loadouts.party[id] : undefined;
}

/** Resolves a `PartyLoadoutSlot` to its `AdventurerBuildData`, or `undefined` if a referenced build is missing. */
export function resolvePartyLoadoutSlot(profile: Profile, slot: PartyLoadoutSlot): AdventurerBuildData | undefined {
  if (slot.kind === 'inline') return slot.build;
  return Object.hasOwn(profile.loadouts.builds, slot.buildId) ? profile.loadouts.builds[slot.buildId] : undefined;
}

/** Saves a new named adventurer build to `profile.loadouts.builds`. */
export function saveAdventurerBuild(
  profile: Profile,
  input: SaveAdventurerBuildInput,
): { readonly profile: Profile; readonly record: AdventurerBuildRecord } {
  const slice = profile.loadouts;
  if (Object.keys(slice.builds).length >= MAX_SAVED_BUILDS) {
    throw new RangeError(`You can save at most ${MAX_SAVED_BUILDS} adventurer builds.`);
  }
  const id = adventurerBuildId(slice.nextBuildId);
  const record: AdventurerBuildRecord = {
    id,
    name: normalizeLoadoutName(input.name),
    ...cloneBuildData(input),
  };
  return {
    profile: withLoadouts(profile, {
      ...slice,
      nextBuildId: slice.nextBuildId + 1,
      builds: { ...slice.builds, [id]: record },
    }),
    record,
  };
}

/** Renames an existing saved adventurer build. */
export function renameAdventurerBuild(profile: Profile, id: AdventurerBuildId, name: string): Profile {
  const slice = profile.loadouts;
  const existing = Object.hasOwn(slice.builds, id) ? slice.builds[id] : undefined;
  if (existing === undefined) throw new RangeError(`No saved adventurer build "${id}".`);
  const updated: AdventurerBuildRecord = { ...existing, name: normalizeLoadoutName(name) };
  return withLoadouts(profile, { ...slice, builds: { ...slice.builds, [id]: updated } });
}

function sameTalentRanks(left: TalentRanks | undefined, right: TalentRanks | undefined): boolean {
  if (left === undefined || right === undefined) return left === right;
  const entries = Object.entries(left);
  return entries.length === Object.keys(right).length && entries.every(([id, rank]) => rank === right[id]);
}

/** Replaces a named build's snapshot in place so saved party references keep their target. */
export function updateAdventurerBuild(profile: Profile, id: AdventurerBuildId, input: AdventurerBuildData): Profile {
  const slice = profile.loadouts;
  const existing = Object.hasOwn(slice.builds, id) ? slice.builds[id] : undefined;
  if (existing === undefined) throw new RangeError(`No saved adventurer build "${id}".`);
  const data = cloneBuildData(input);
  if (existing.classId !== undefined && existing.classId !== data.classId) {
    throw new RangeError(`"${existing.name}" belongs to another class.`);
  }
  if (existing.classId === data.classId && existing.role === data.role && existing.range === data.range &&
      existing.focus === data.focus && existing.habits.length === data.habits.length &&
      existing.habits.every((habit, i) => habit === data.habits[i]) && sameTalentRanks(existing.talents, data.talents)) {
    return profile;
  }
  const updated: AdventurerBuildRecord = { id, name: existing.name, ...data };
  return withLoadouts(profile, { ...slice, builds: { ...slice.builds, [id]: updated } });
}

/**
 * Deletes a saved adventurer build. Any party loadout slot pointing to `id` via `{ kind: 'ref' }`
 * is converted to an `{ kind: 'inline' }` copy of the deleted build so existing party loadouts
 * keep working.
 */
export function deleteAdventurerBuild(profile: Profile, id: AdventurerBuildId): Profile {
  const slice = profile.loadouts;
  const deleted = Object.hasOwn(slice.builds, id) ? slice.builds[id] : undefined;
  if (deleted === undefined) return profile;

  const fallback = cloneBuildData(deleted);
  const remainingBuilds: Record<AdventurerBuildId, AdventurerBuildRecord> = {};
  for (const [buildId, rec] of Object.entries(slice.builds)) {
    if (buildId !== id) remainingBuilds[buildId] = rec;
  }

  const nextParty: Record<PartyLoadoutId, PartyLoadoutRecord> = {};
  for (const [partyId, rec] of Object.entries(slice.party)) {
    const hasRef = rec.slots.some((slot) => slot.kind === 'ref' && slot.buildId === id);
    nextParty[partyId] = hasRef
      ? {
          ...rec,
          slots: rec.slots.map((slot) =>
            slot.kind === 'ref' && slot.buildId === id ? { kind: 'inline', build: cloneBuildData(fallback) } : slot,
          ),
        }
      : rec;
  }

  return withLoadouts(profile, { ...slice, party: nextParty, builds: remainingBuilds });
}

/** Saves a new named party loadout to `profile.loadouts.party`. */
export function savePartyLoadout(
  profile: Profile,
  input: SavePartyLoadoutInput,
): { readonly profile: Profile; readonly record: PartyLoadoutRecord } {
  const slice = profile.loadouts;
  if (Object.keys(slice.party).length >= MAX_SAVED_PARTY_LOADOUTS) {
    throw new RangeError(`You can save at most ${MAX_SAVED_PARTY_LOADOUTS} party loadouts.`);
  }
  if (input.slots.length > MAX_PARTY_SIZE) {
    throw new RangeError(`A party loadout may hold at most ${MAX_PARTY_SIZE} slots.`);
  }
  if (input.roster !== undefined && input.roster.length > MAX_PARTY_SIZE) {
    throw new RangeError(`A party loadout roster may hold at most ${MAX_PARTY_SIZE} slots.`);
  }
  const cleanRoster =
    input.roster === undefined
      ? undefined
      : input.roster.map((entry): PartyLoadoutRosterSlot => {
          const classId = entry.classId === null ? null : entry.classId.trim() || null;
          const raceId = entry.raceId === null ? null : entry.raceId.trim() || null;
          return { classId, raceId };
        });
  const id = partyLoadoutId(slice.nextPartyId);
  const record: PartyLoadoutRecord = {
    id,
    name: normalizeLoadoutName(input.name),
    stance: input.stance,
    formation: input.formation,
    slots: input.slots.map((slot) => cloneSlot(profile, slot)),
    ...(cleanRoster === undefined ? {} : { roster: cleanRoster }),
  };
  return {
    profile: withLoadouts(profile, {
      ...slice,
      nextPartyId: slice.nextPartyId + 1,
      party: { ...slice.party, [id]: record },
    }),
    record,
  };
}

/** Renames an existing saved party loadout. */
export function renamePartyLoadout(profile: Profile, id: PartyLoadoutId, name: string): Profile {
  const slice = profile.loadouts;
  const existing = Object.hasOwn(slice.party, id) ? slice.party[id] : undefined;
  if (existing === undefined) throw new RangeError(`No saved party loadout "${id}".`);
  const updated: PartyLoadoutRecord = { ...existing, name: normalizeLoadoutName(name) };
  return withLoadouts(profile, { ...slice, party: { ...slice.party, [id]: updated } });
}

/** Deletes a saved party loadout. */
export function deletePartyLoadout(profile: Profile, id: PartyLoadoutId): Profile {
  const slice = profile.loadouts;
  if (!Object.hasOwn(slice.party, id)) return profile;
  const remaining: Record<PartyLoadoutId, PartyLoadoutRecord> = {};
  for (const [partyId, rec] of Object.entries(slice.party)) {
    if (partyId !== id) remaining[partyId] = rec;
  }
  return withLoadouts(profile, { ...slice, party: remaining });
}

// --- Applying loadouts & builds --------------------------------------------------------------

function unlockSourceInfo(id: string): { readonly node: string; readonly building: string } | undefined {
  const node = UPGRADES.all().find((n) => n.grants.some((g) => g.kind === 'unlock' && g.id === id));
  if (node === undefined) return undefined;
  return {
    node: node.name,
    building: BUILDINGS.has(node.building) ? BUILDINGS.get(node.building).name : node.building,
  };
}

/** The skip for an option `who` can't take (class-only or talent-gated, ETH-038), or `undefined` if they can. */
function fitSkip(axis: TacticAxis, id: string, who: TacticWielder | undefined): SkippedOption | undefined {
  if (who === undefined || !TACTICS.has(id)) return undefined;
  const def = TACTICS.get(id);
  const problem = tacticFitProblem(def, who);
  return problem === null ? undefined : { axis, id, name: def.name, reason: problem.reason, fitLabel: problem.label };
}

function checkSingleAxis(
  profile: Profile,
  axis: Exclude<TacticAxis, 'habit'>,
  id: string,
  who?: TacticWielder,
): { readonly ok: true; readonly id: string } | { readonly ok: false; readonly skip: SkippedOption } {
  if (!TACTICS.has(id)) return { ok: false, skip: { axis, id, name: id, reason: 'unknown' } };
  const def = TACTICS.get(id);
  if (def.axis !== axis) return { ok: false, skip: { axis, id, name: def.name, reason: 'wrongAxis' } };
  if (!isTacticAvailable(profile, id)) {
    const unlockedBy = unlockSourceInfo(id);
    return {
      ok: false,
      skip: { axis, id, name: def.name, reason: 'locked', ...(unlockedBy === undefined ? {} : { unlockedBy }) },
    };
  }
  const unfit = fitSkip(axis, id, who);
  if (unfit !== undefined) return { ok: false, skip: unfit };
  return { ok: true, id };
}

function resolveBuildTalents(
  profile: Profile,
  raw: TalentRanks | undefined,
  buildClassId: string | undefined,
  options: ApplyBuildOptions | undefined,
  skipped: SkippedOption[],
): TalentRanks | undefined {
  if (raw === undefined) return undefined;
  const rawEntries = Object.entries(raw);
  if (rawEntries.length === 0) {
    return options?.allowTalents !== false && buildClassId !== undefined && buildClassId === options?.classId && ownsTalentTrees(profile)
      ? {}
      : undefined;
  }
  const entries = rawEntries.filter(([, rank]) => rank > 0);
  if (entries.length === 0) return undefined;
  if (options?.allowTalents === false) {
    skipped.push({ axis: 'talent', id: 'talents', name: 'Talents', reason: 'inRun' });
    return undefined;
  }
  if (!ownsTalentTrees(profile)) {
    skipped.push({ axis: 'talent', id: 'talents', name: 'Talents', reason: 'locked', unlockedBy: { node: 'Training Grounds', building: 'Guild Hall' } });
    return undefined;
  }
  const targetClass = options?.classId;
  if (targetClass === undefined || (buildClassId !== undefined && buildClassId !== targetClass)) {
    skipped.push({ axis: 'talent', id: 'talents', name: 'Talents', reason: 'wrongClass' });
    return undefined;
  }

  const classTrees = new Set(classTalentTrees(targetClass).map((t) => t.id));
  const budget = talentBudget(profile, targetClass);
  const kept = playableTalents(profile, targetClass, raw, { budget });
  for (const [id, want] of entries) {
    if (!TALENTS.has(id)) {
      skipped.push({ axis: 'talent', id, name: id, reason: 'unknown' });
      continue;
    }
    const def = TALENTS.get(id);
    if (!classTrees.has(def.tree)) {
      skipped.push({ axis: 'talent', id, name: def.name, reason: 'wrongClass' });
      continue;
    }
    if ((kept[id] ?? 0) >= want) continue;
    const clash = def.exclusiveGroup === undefined ? undefined : TALENTS.all().find((o) => o.id !== id && o.exclusiveGroup === def.exclusiveGroup && (kept[o.id] ?? 0) > 0);
    if (clash !== undefined) {
      skipped.push({ axis: 'talent', id, name: def.name, reason: 'exclusive', clashesWith: clash.name });
    } else if (pointsSpent(kept) >= budget) {
      skipped.push({ axis: 'talent', id, name: def.name, reason: 'overBudget' });
    } else {
      skipped.push({ axis: 'talent', id, name: def.name, reason: 'locked' });
    }
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}

/**
 * Resolves a single adventurer build against what `profile` (and optional `habitSlots`) currently
 * allows. Locked, unknown, wrong-axis, duplicate, exclusive, over-limit or unplayable talent
 * options are omitted and returned in `skipped`.
 */
export function applyAdventurerBuild(
  profile: Profile,
  build: Pick<AdventurerPicks, 'role' | 'range' | 'focus' | 'habits'> & {
    readonly talents?: TalentRanks;
    readonly classId?: string;
  },
  options?: ApplyBuildOptions,
): AppliedBuild {
  const picks: { role?: string; range?: string; focus?: string; habits: string[] } = { habits: [] };
  const skipped: SkippedOption[] = [];
  // Talents first, so a talent-gated option is judged against the talents the adventurer will have; their skips are listed last.
  const talentSkips: SkippedOption[] = [];
  const talents = resolveBuildTalents(profile, build.talents, build.classId, options, talentSkips);
  const classId = options?.classId ?? build.classId;
  const who: TacticWielder | undefined = classId === undefined ? undefined : { classId, talents: talents ?? options?.talents ?? {} };

  for (const axis of SINGLE_PICK_AXES) {
    const res = checkSingleAxis(profile, axis, build[axis], who);
    if (res.ok) picks[axis] = res.id;
    else skipped.push(res.skip);
  }

  const limit = Math.max(0, Math.min(MAX_HABITS, options?.habitSlots ?? habitSlotsOf(profile)));
  const kept: string[] = [];
  for (const id of build.habits) {
    if (!TACTICS.has(id)) {
      skipped.push({ axis: 'habit', id, name: id, reason: 'unknown' });
      continue;
    }
    const def = TACTICS.get(id);
    if (def.axis !== 'habit') {
      skipped.push({ axis: 'habit', id, name: def.name, reason: 'wrongAxis' });
      continue;
    }
    if (kept.includes(id)) {
      skipped.push({ axis: 'habit', id, name: def.name, reason: 'duplicate' });
      continue;
    }
    if (!isTacticAvailable(profile, id)) {
      const unlockedBy = unlockSourceInfo(id);
      skipped.push({
        axis: 'habit',
        id,
        name: def.name,
        reason: 'locked',
        ...(unlockedBy === undefined ? {} : { unlockedBy }),
      });
      continue;
    }
    const unfit = fitSkip('habit', id, who);
    if (unfit !== undefined) {
      skipped.push(unfit);
      continue;
    }
    const clashId = kept.find((otherId) => {
      const other = TACTICS.get(otherId);
      return (def.exclusiveWith ?? []).includes(otherId) || (other.exclusiveWith ?? []).includes(id);
    });
    if (clashId !== undefined) {
      skipped.push({ axis: 'habit', id, name: def.name, reason: 'exclusive', clashesWith: TACTICS.get(clashId).name });
      continue;
    }
    if (kept.length >= limit) {
      skipped.push({ axis: 'habit', id, name: def.name, reason: 'overSlots', habitSlots: limit });
      continue;
    }
    kept.push(id);
  }
  picks.habits = kept;
  skipped.push(...talentSkips);

  return { picks, ...(talents === undefined ? {} : { talents }), skipped };
}

/**
 * Merges `appliedPicks` onto a slot's existing stored `tactics` on the Prepare screen:
 * any single-axis field skipped on apply keeps the existing value only if it is still playable;
 * `habits` always takes `appliedPicks.habits`. With `who` (ETH-038) a kept pick must also be one they can take.
 */
export function mergeAppliedSlotPicks(
  profile: Profile,
  existing: Partial<AdventurerPicks> | undefined,
  applied: Partial<AdventurerPicks> & { readonly habits: readonly string[] },
  who?: TacticWielder,
): Partial<AdventurerPicks> {
  const out: { role?: string; range?: string; focus?: string; habits: string[] } = { habits: [...applied.habits] };
  for (const axis of SINGLE_PICK_AXES) {
    const next = applied[axis];
    if (next !== undefined) {
      out[axis] = next;
    } else {
      const prev = existing?.[axis];
      if (prev !== undefined && TACTICS.has(prev) && TACTICS.get(prev).axis === axis && isTacticAvailable(profile, prev) && fitSkip(axis, prev, who) === undefined) {
        out[axis] = prev;
      }
    }
  }
  return out;
}

/**
 * Resolves a shipped `LoadoutDef` or saved `PartyLoadoutRecord` against `profile` (and optional
 * `slotCount`, `habitSlots`, and `activeSlots` mask).
 */
export function applyPartyLoadout(
  profile: Profile,
  loadout: LoadoutDef | PartyLoadoutRecord,
  options?: ApplyPartyLoadoutOptions,
): AppliedPartyLoadout {
  const skipped: SkippedOption[] = [];
  const stanceCheck = checkSingleAxis(profile, 'stance', loadout.stance);
  if (!stanceCheck.ok) skipped.push(stanceCheck.skip);
  const formationCheck = checkSingleAxis(profile, 'formation', loadout.formation);
  if (!formationCheck.ok) skipped.push(formationCheck.skip);

  const count = Math.max(0, Math.min(options?.slotCount ?? loadout.slots.length, loadout.slots.length));
  const slots: AppliedPartySlot[] = [];

  for (let i = 0; i < count; i++) {
    if (options?.activeSlots?.[i] === false) {
      slots.push({ applied: false, picks: { habits: [] }, skipped: [] });
      continue;
    }
    const rawSlot = loadout.slots[i];
    if (rawSlot === undefined) continue;

    let build:
      | (Pick<AdventurerPicks, 'role' | 'range' | 'focus' | 'habits'> & {
          readonly talents?: TalentRanks;
          readonly classId?: string;
        })
      | undefined;
    let buildId: AdventurerBuildId | undefined;
    if ('kind' in rawSlot) {
      if (rawSlot.kind === 'ref') {
        buildId = rawSlot.buildId;
        build = Object.hasOwn(profile.loadouts.builds, rawSlot.buildId)
          ? profile.loadouts.builds[rawSlot.buildId]
          : undefined;
      } else {
        build = rawSlot.build;
      }
    } else {
      build = rawSlot;
    }

    if (build === undefined) {
      const missing: SkippedOption = {
        axis: 'build',
        id: buildId ?? '',
        name: buildId ?? 'Referenced build',
        reason: 'missingBuild',
        slot: i,
      };
      skipped.push(missing);
      slots.push({ applied: false, picks: { habits: [] }, skipped: [missing] });
      continue;
    }

    const slotClass = options?.slotClasses?.[i];
    const slotOptions: ApplyBuildOptions | undefined =
      slotClass === undefined
        ? options
        : {
            ...(options?.habitSlots === undefined ? {} : { habitSlots: options.habitSlots }),
            ...(options?.allowTalents === undefined ? {} : { allowTalents: options.allowTalents }),
            ...(options?.slotTalents?.[i] === undefined ? {} : { talents: options.slotTalents[i] }),
            classId: slotClass,
          };
    const res = applyAdventurerBuild(profile, build, slotOptions);
    const taggedSkips = res.skipped.map((s): SkippedOption => ({ ...s, slot: i }));
    skipped.push(...taggedSkips);
    slots.push({
      applied: true,
      picks: res.picks,
      ...(res.talents === undefined ? {} : { talents: res.talents }),
      skipped: taggedSkips,
      ...(buildId === undefined ? {} : { buildId }),
    });
  }

  return {
    ...(stanceCheck.ok ? { stance: stanceCheck.id } : {}),
    ...(formationCheck.ok ? { formation: formationCheck.id } : {}),
    slots,
    skipped,
  };
}

function skipDetail(s: SkippedOption): string {
  switch (s.reason) {
    case 'locked':
      return `${s.name} (locked${s.unlockedBy === undefined ? '' : `: ${s.unlockedBy.node}`})`;
    case 'overSlots': {
      const n = s.habitSlots ?? 1;
      return `${s.name} (over the ${n} habit ${n === 1 ? 'slot' : 'slots'} limit)`;
    }
    case 'exclusive':
      return `${s.name} (can't pair with ${s.clashesWith ?? 'another habit'})`;
    case 'unknown':
      return `${s.name} (unknown option)`;
    case 'wrongAxis':
      return `${s.name} (wrong axis)`;
    case 'duplicate':
      return `${s.name} (duplicate)`;
    case 'missingBuild':
      return `${s.name} (missing build)`;
    case 'wrongClass':
    case 'needsTalent':
      return `${s.name} (${s.fitLabel ?? (s.reason === 'wrongClass' ? 'wrong class' : 'needs a talent')})`;
    case 'overBudget':
      return `${s.name} (not enough Mastery points)`;
    case 'inRun':
      return 'Talents cannot be changed during a run';
  }
}

/** Formats `skipped` items into a concise player-facing list naming every skipped option and why. */
export function formatSkippedOptions(skipped: readonly SkippedOption[], slotNames?: readonly string[]): string {
  if (skipped.length === 0) return '';
  const partyItems: string[] = [];
  const bySlot = new Map<number, string[]>();
  const slotOrder: number[] = [];

  for (const s of skipped) {
    const text = skipDetail(s);
    if (s.slot === undefined) {
      partyItems.push(text);
    } else {
      let bucket = bySlot.get(s.slot);
      if (bucket === undefined) {
        bucket = [];
        bySlot.set(s.slot, bucket);
        slotOrder.push(s.slot);
      }
      bucket.push(text);
    }
  }

  const parts: string[] = [];
  if (partyItems.length > 0) parts.push(partyItems.join(', '));
  for (const slot of slotOrder) {
    const label = slotNames?.[slot] ?? `Slot ${slot + 1}`;
    parts.push(`${label}: ${(bySlot.get(slot) ?? []).join(', ')}`);
  }
  return parts.join('; ');
}
