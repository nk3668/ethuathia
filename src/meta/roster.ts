/**
 * The roster (ETH-068): the adventurers who came back. Who can go on a run, how a party slot that
 * names one works, what a finished run does to the slots, the limit of `ROSTER_SIZE`, and keeping
 * and dismissing. Pure: each function returns a new profile and never edits one in place.
 *
 * A named slot has one source, the record. The saved choice holds only who (`recordId`, with their
 * class and race, and the slot's stamp). `resolveSlots` fills in their tactics and talents for
 * everything that reads a slot, and `storePartyChoice` moves an edit back to the record.
 */
import { MAX_HABITS, picksProblems, talentBuildProblems, TACTICS, UPGRADES } from '../content';
import type { AdventurerPicks } from '../content';
import { defaultPicks } from '../sim';
import type { RunResult } from '../sim';
import { idNumber, ROSTER_SIZE, setRecordTactics, setRecordTalents } from './adventurers';
import { isRosterRecord, leavingOrder } from './memorial';
import { availableClasses, availableRaces } from './prepare/available';
import { MAX_PARTY_SIZE } from './prepare/party';
import type { PartyChoice, RecruitPick } from './prepare/party';
import type { Profile } from './profile';
import type { AdventurerId, AdventurerRecord, Adventurers } from './slices/adventurers';

/** The most adventurers that can be marked to keep: `ROSTER_SIZE` less a full party, so someone can always leave. */
export const KEEP_LIMIT = ROSTER_SIZE - MAX_PARTY_SIZE;

const EMPTY_SLOT: RecruitPick = { classId: null, raceId: null };

/** The name of the adventurer a resolved slot names, or `undefined` for a recruit's slot. */
export function adventurerName(profile: Profile, pick: RecruitPick): string | undefined {
  return pick.recordId === undefined ? undefined : profile.adventurers.records[pick.recordId]?.name;
}

/** The roster, in recruit order. */
export function rosterRecords(profile: Profile): AdventurerRecord[] {
  return Object.values(profile.adventurers.records)
    .filter(isRosterRecord)
    .sort((a, b) => idNumber(a.id) - idNumber(b.id));
}

function rosterRecord(profile: Profile, id: string): AdventurerRecord | undefined {
  const records = profile.adventurers.records;
  const record = Object.hasOwn(records, id) ? records[id] : undefined;
  return record !== undefined && isRosterRecord(record) ? record : undefined;
}

/**
 * The names of the upgrades that would unlock what keeps `record` from going: their class, their
 * race, or both. Empty if they can go.
 */
export function lockedBy(profile: Profile, record: AdventurerRecord): string[] {
  const locked = [
    ...(availableClasses(profile).some((c) => c.id === record.classId) ? [] : [record.classId]),
    ...(availableRaces(profile).some((r) => r.id === record.raceId) ? [] : [record.raceId]),
  ];
  return locked.map((id) => UPGRADES.all().find((node) => node.grants.some((g) => g.kind === 'unlock' && g.id === id))?.name ?? 'an upgrade');
}

/** On the roster, with a class and race the guild has open. */
export function canGo(profile: Profile, record: AdventurerRecord): boolean {
  return isRosterRecord(record) && lockedBy(profile, record).length === 0;
}

/** The slot's adventurer, if the slot still means them: on the roster, with the class and race the slot says. */
function slotRecord(profile: Profile, pick: RecruitPick): AdventurerRecord | undefined {
  const record = pick.recordId === undefined ? undefined : rosterRecord(profile, pick.recordId);
  return record !== undefined && record.classId === pick.classId && record.raceId === pick.raceId ? record : undefined;
}

/** `pick` with no adventurer named: a recruit of the same class and race. */
function asRecruit(pick: RecruitPick): RecruitPick {
  const { recordId, ...rest } = pick;
  void recordId;
  return rest;
}

/** `pick` without a build of its own, which for a named slot is the record's. */
function withoutSlotBuild(pick: RecruitPick): RecruitPick {
  const { tactics, talents, ...rest } = pick;
  void tactics;
  void talents;
  return rest;
}

/**
 * `choice` as everything that reads it should see it. A named slot carries its adventurer's own
 * tactics and talents. One whose adventurer can't go (gone, fallen, locked, named twice, or the id
 * is now someone else's) is a recruit of the slot's class and race. Resolving twice changes nothing.
 */
export function resolveSlots(profile: Profile, choice: PartyChoice): PartyChoice {
  if (!choice.slots.some((pick) => pick.recordId !== undefined)) return choice;
  const used = new Set<AdventurerId>();
  const slots = choice.slots.map((pick) => {
    if (pick.recordId === undefined) return pick;
    const record = slotRecord(profile, pick);
    if (record === undefined || used.has(record.id) || !canGo(profile, record)) return asRecruit(pick);
    used.add(record.id);
    return {
      ...withoutSlotBuild(pick),
      ...(record.tactics === undefined ? {} : { tactics: record.tactics }),
      ...(record.talents === undefined ? {} : { talents: record.talents }),
    };
  });
  return { ...choice, slots };
}

/**
 * A slot's tactics as a full record build: axes it leaves open take the class default. `null` with
 * none, and `undefined` if they can't be stored (an option the content no longer has).
 */
function fullPicks(classId: string, tactics: RecruitPick['tactics']): AdventurerPicks | null | undefined {
  if (tactics === undefined) return null;
  const base = defaultPicks(classId);
  const picks: AdventurerPicks = {
    role: tactics.role ?? base.role,
    range: tactics.range ?? base.range,
    focus: tactics.focus ?? base.focus,
    habits: (tactics.habits ?? base.habits).filter((id) => TACTICS.has(id)).slice(0, MAX_HABITS),
  };
  return picksProblems(picks).length === 0 ? picks : undefined;
}

/** The slice with `pick`'s tactics and talents on the record. A part that can't be stored leaves the record's as it was. */
function writeBuild(slice: Adventurers, record: AdventurerRecord, pick: RecruitPick): Adventurers {
  let next = slice;
  const picks = fullPicks(record.classId, pick.tactics);
  if (picks !== undefined) next = setRecordTactics(next, record.id, picks);
  const talents = pick.talents ?? {};
  if (talentBuildProblems(record.classId, talents).length === 0) next = setRecordTalents(next, record.id, talents);
  return next;
}

/**
 * The slice with a slot's build on a record that has none of it yet: what a recruit's slot says goes
 * on them, and what it leaves out is left alone.
 */
export function adoptBuild(slice: Adventurers, id: AdventurerId, pick: RecruitPick): Adventurers {
  const record = slice.records[id];
  if (record === undefined || pick.classId !== record.classId) return slice;
  let next = slice;
  const picks = fullPicks(record.classId, pick.tactics);
  if (picks) next = setRecordTactics(next, id, picks);
  if (pick.talents !== undefined && talentBuildProblems(record.classId, pick.talents).length === 0) {
    next = setRecordTalents(next, id, pick.talents);
  }
  return next;
}

function withSlots(profile: Profile, slots: readonly RecruitPick[]): Profile {
  const party = { ...profile.prepare.choices.party, slots };
  return { ...profile, prepare: { ...profile.prepare, choices: { ...profile.prepare.choices, party } } };
}

/**
 * Saves the party choice. An edit to a named slot's tactics or talents goes to the adventurer, and
 * the slot keeps only who they are. A slot that names them for the first time changes nothing on
 * their record. A second use of the same adventurer, and a name that no longer fits, is a recruit.
 */
export function storePartyChoice(profile: Profile, choice: PartyChoice): Profile {
  const before = profile.prepare.choices.party.slots;
  let adventurers = profile.adventurers;
  const used = new Set<AdventurerId>();
  const slots = choice.slots.map((pick, i) => {
    if (pick.recordId === undefined) return pick;
    const record = slotRecord(profile, pick);
    if (record === undefined) return asRecruit(pick);
    if (used.has(record.id)) return asRecruit(withoutSlotBuild(pick));
    used.add(record.id);
    // The same object as the stored slot is one nobody edited, so it has no build to save.
    if (pick !== before[i] && before[i]?.recordId === record.id) adventurers = writeBuild(adventurers, record, pick);
    return withoutSlotBuild(pick);
  });
  const party = { ...choice, slots };
  return { ...profile, adventurers, prepare: { ...profile.prepare, choices: { ...profile.prepare.choices, party } } };
}

function without(slice: Adventurers, ids: ReadonlySet<AdventurerId>): Adventurers {
  return { ...slice, records: Object.fromEntries(Object.entries(slice.records).filter(([id]) => !ids.has(id))) };
}

/** The ids another record names as kin: they are never removed. */
export function kinNamed(slice: Adventurers): Set<AdventurerId> {
  return new Set(Object.values(slice.records).flatMap((r) => (r.origin?.kin === undefined ? [] : [r.origin.kin])));
}

function runParty(result: RunResult): ({ actor: number; recordId: AdventurerId } | undefined)[] {
  const party = result.extras['run.party'];
  if (!Array.isArray(party)) return [];
  return party.map((m: unknown) => {
    const { actor, recordId } = (m ?? {}) as { actor?: unknown; recordId?: unknown };
    return typeof actor === 'number' && typeof recordId === 'string' ? { actor, recordId } : undefined;
  });
}

function fallenActors(result: RunResult): Set<number> {
  const deaths = result.extras['track.deaths'] as { fallen?: unknown } | undefined;
  const fallen = Array.isArray(deaths?.fallen) ? (deaths.fallen as { actor?: unknown }[]) : [];
  return new Set(fallen.flatMap((f) => (typeof f.actor === 'number' ? [f.actor] : [])));
}

/**
 * What a finished run does to the roster, once every slice has taken it. A survivor takes the slot
 * they went in, unless the player has since put someone else or another class there, or they can't go
 * yet. A named adventurer who fell leaves a recruit of their class and race. Then a roster over
 * `ROSTER_SIZE` loses those who are in no slot and not kept, and the notice names them.
 */
export function settleRoster(profile: Profile, result: RunResult): Profile {
  const party = runParty(result);
  if (party.length === 0) return profile;
  const slots: RecruitPick[] = [...profile.prepare.choices.party.slots];
  const fell = fallenActors(result);
  let adventurers = profile.adventurers;
  const put = (i: number, pick: RecruitPick) => {
    while (slots.length <= i) slots.push(EMPTY_SLOT);
    slots[i] = pick;
  };
  party.forEach((member, i) => {
    if (member === undefined) return;
    const record = adventurers.records[member.recordId];
    if (record === undefined) return;
    const pick = slots[i] ?? EMPTY_SLOT;
    if (fell.has(member.actor)) {
      if (pick.recordId === record.id) put(i, withoutSlotBuild(asRecruit(pick)));
      return;
    }
    if (!canGo(profile, record)) return;
    // A class or race the slot asks for that the guild has open, and this survivor isn't, is a newer wish.
    const asks = (id: string | null, open: readonly { id: string }[], has: string) => id !== null && id !== has && open.some((d) => d.id === id);
    if (asks(pick.classId, availableClasses(profile), record.classId) || asks(pick.raceId, availableRaces(profile), record.raceId)) return;
    const other = slotRecord(profile, pick);
    if (other !== undefined && other.id !== record.id && canGo(profile, other)) return;
    if (slots.some((s, j) => j !== i && s.recordId === record.id)) return;
    // Edits made to a recruit's slot while they were away are theirs now.
    if (pick.recordId === undefined) adventurers = adoptBuild(adventurers, record.id, pick);
    const stamp = pick.stamp === undefined ? {} : { stamp: pick.stamp };
    put(i, { classId: record.classId, raceId: record.raceId, recordId: record.id, ...stamp });
  });

  // A "roster full" notice is about the run that has just been replaced.
  if (adventurers.notice?.reason === 'full') {
    const { notice, ...rest } = adventurers;
    void notice;
    adventurers = rest;
  }
  const roster = Object.values(adventurers.records).filter(isRosterRecord);
  const excess = roster.length - ROSTER_SIZE;
  if (excess > 0) {
    const inSlot = new Set(slots.map((s) => s.recordId));
    const kin = kinNamed(adventurers);
    const leaving = roster
      .filter((r) => !inSlot.has(r.id) && r.keep !== true && !kin.has(r.id))
      .sort(leavingOrder)
      .slice(0, excess);
    if (leaving.length > 0) {
      adventurers = without(adventurers, new Set(leaving.map((r) => r.id)));
      adventurers = { ...adventurers, notice: { reason: 'full', run: profile.history.totals.runs, names: leaving.map((r) => r.name) } };
    }
  }
  return withSlots({ ...profile, adventurers }, slots);
}

/** How many on the roster are marked to keep. */
export function keptCount(profile: Profile): number {
  return rosterRecords(profile).filter((r) => r.keep === true).length;
}

/**
 * Marks an adventurer to keep when the roster is full, or clears the mark. Returns the profile
 * unchanged for anyone not on the roster, or at `KEEP_LIMIT`.
 */
export function setKeep(profile: Profile, id: AdventurerId, keep: boolean): Profile {
  const record = rosterRecord(profile, id);
  if (record === undefined || (record.keep === true) === keep) return profile;
  if (keep && keptCount(profile) >= KEEP_LIMIT) return profile;
  const { keep: _old, ...rest } = record;
  void _old;
  const records = { ...profile.adventurers.records, [id]: keep ? { ...rest, keep: true } : rest };
  return { ...profile, adventurers: { ...profile.adventurers, records } };
}

/**
 * Removes an adventurer from the roster for good, without a grave. Their slot is a recruit of their
 * class and race. Returns the profile unchanged while a run is going, or for anyone not on the roster.
 */
export function dismiss(profile: Profile, id: AdventurerId, { runActive }: { readonly runActive: boolean }): Profile {
  if (runActive || rosterRecord(profile, id) === undefined) return profile;
  const slots = profile.prepare.choices.party.slots.map((s) => (s.recordId === id ? withoutSlotBuild(asRecruit(s)) : s));
  return withSlots({ ...profile, adventurers: without(profile.adventurers, new Set([id])) }, slots);
}

/** The player has read the notice. */
export function closeRosterNotice(profile: Profile): Profile {
  if (profile.adventurers.notice === undefined) return profile;
  const { notice, ...adventurers } = profile.adventurers;
  void notice;
  return { ...profile, adventurers };
}
