/**
 * The roster (ETH-068): named party slots, what a run does to them, the limit, keeping and
 * dismissing, titles, epitaphs and the upgrade of an older save.
 */
import { describe, expect, it } from 'vitest';
import { UPGRADES } from '../../src/content';
import {
  applyRunResult,
  checkProfile,
  closeRosterNotice,
  decodeSave,
  dismiss,
  encodeSave,
  KEEP_LIMIT,
  lockedBy,
  newProfile,
  newRecord,
  resolveSlots,
  ROSTER_SIZE,
  rosterRecords,
  setKeep,
  setRecordTactics,
  startRun,
  storePartyChoice,
  withoutBuild,
  withoutTactics,
} from '../../src/meta';
import type { AdventurerRecord, Profile, RecruitPick } from '../../src/meta';
import { epitaphFor } from '../../src/meta/memorial';
import { adventurersSlice } from '../../src/meta/slices/adventurers';
import { deathPredicate, emptyRunResult, InlineHost } from '../../src/sim';
import type { AdventurerConfig, Killer, RunConfig, RunReport, RunResult } from '../../src/sim';
import { DEATHS_TRACKER } from '../../src/sim/run/trackers';

const VANGUARD = { classId: 'class.vanguard', raceId: 'race.human' };
const PICKS = { role: 'tactic.damage', range: 'tactic.front_line', focus: 'tactic.weakest', habits: [] };

const nodeGranting = (test: (g: { kind: string; id?: string; key?: string }) => boolean) =>
  UPGRADES.all().find((n) => n.grants.some((g) => test(g as { kind: string; id?: string; key?: string }))) as ReturnType<typeof UPGRADES.all>[number];
const BERTH = nodeGranting((g) => g.kind === 'capacity' && g.key === 'partySize');
const OUTRIDERS = nodeGranting((g) => g.kind === 'unlock' && g.id === 'class.outrider');

const withNodes = (profile: Profile, ...ids: string[]): Profile => ({ ...profile, upgrades: { ...profile.upgrades, owned: ids } });

const slotsOf = (profile: Profile) => profile.prepare.choices.party.slots;
const withSlots = (profile: Profile, ...slots: RecruitPick[]): Profile => ({
  ...profile,
  prepare: { choices: { ...profile.prepare.choices, party: { slots } } },
});
const record = (profile: Profile, id: string): AdventurerRecord => profile.adventurers.records[id] as AdventurerRecord;
const member = (config: RunConfig, i: number) => config.party[i] as AdventurerConfig;

interface Made {
  readonly name?: string;
  readonly classId?: string;
  readonly raceId?: string;
  readonly runs?: number;
  readonly peak?: number;
}

/** `profile` with one more adventurer on the roster (or, with `runs: 0`, a record that never came back). */
function add(profile: Profile, made: Made = {}): { profile: Profile; id: string } {
  const { slice, record: fresh } = newRecord(profile.adventurers, {
    name: made.name ?? `Adventurer ${profile.adventurers.nextId}`,
    classId: made.classId ?? VANGUARD.classId,
    raceId: made.raceId ?? VANGUARD.raceId,
    born: 1,
  });
  const runs = made.runs ?? 1;
  const full = { ...fresh, peakLevel: made.peak ?? 1, history: { ...fresh.history, runs } };
  return { profile: { ...profile, adventurers: { ...slice, records: { ...slice.records, [full.id]: full } } }, id: full.id };
}

const named = (id: string, over: Partial<RecruitPick> = {}): RecruitPick => ({ ...VANGUARD, recordId: id, ...over });

/** A finished run for `config`'s party, with those at `fell` (slot indexes) dead. */
function finished(config: RunConfig, outcome: RunResult['outcome'] = 'retreat', fell: readonly number[] = []): RunResult {
  return {
    ...emptyRunResult(outcome),
    turns: 300,
    deepestDepth: 3,
    extras: {
      'run.party': config.party.map((m, i) => ({ actor: i + 1, name: m.name, classId: m.classId, raceId: m.raceId, recordId: m.recordId })),
      'track.deaths': {
        fallen: fell.map((i) => ({
          actor: i + 1,
          name: member(config, i).name,
          depth: 3,
          turn: 200,
          killer: null,
          how: 'was slain by a slate hound',
          best: { def: 'item.iron_cap', name: '+1 Iron cap' },
        })),
      },
    },
  };
}

/** Starts the remembered run and banks `outcome` for it. */
function go(profile: Profile, seed: number, outcome: RunResult['outcome'] = 'retreat', fell: readonly number[] = [], previous?: RunConfig) {
  const started = startRun(profile, profile.prepare.choices, seed, previous);
  return { config: started.config, profile: applyRunResult(started.profile, finished(started.config, outcome, fell)) };
}

describe('after a run', () => {
  it.each(['victory', 'retreat'] as const)('a survivor of a %s takes their slot and goes again', (outcome) => {
    const first = go(newProfile(), 3, outcome);
    const id = member(first.config, 0).recordId as string;
    expect(slotsOf(first.profile)).toEqual([{ classId: member(first.config, 0).classId, raceId: member(first.config, 0).raceId, recordId: id }]);
    // The next ordinary run, as Descend and auto-restart start it, takes the same adventurer.
    const next = startRun(first.profile, first.profile.prepare.choices, 99);
    expect(next.config.party[0]).toMatchObject({ recordId: id, name: member(first.config, 0).name });
    expect(next.profile.adventurers.nextId).toBe(first.profile.adventurers.nextId);
    expect(checkProfile(first.profile)).toEqual([]);
  });

  it('a real run that retreats leaves its survivor in the slot', () => {
    const started = startRun(newProfile(), newProfile().prepare.choices, 5);
    const host = new InlineHost();
    const reports: RunReport[] = [];
    host.onRunEnded((report) => reports.push(report));
    host.start(started.config, 5);
    host.send({ type: 'retreat' });
    host.run(5000);
    const profile = applyRunResult(started.profile, (reports[0] as RunReport).result);
    expect(slotsOf(profile)[0]?.recordId).toBe(member(started.config, 0).recordId);
    expect(rosterRecords(profile)).toHaveLength(1);
  });

  it('a wiped named adventurer leaves the slot to a recruit of their class and race, and the roster', () => {
    const first = go(newProfile(), 3);
    const id = member(first.config, 0).recordId as string;
    const { classId, raceId } = member(first.config, 0);
    const dead = go(first.profile, 4, 'wipe', [0]);
    expect(slotsOf(dead.profile)).toEqual([{ classId, raceId }]);
    expect(rosterRecords(dead.profile)).toEqual([]);
    expect(record(dead.profile, id)).toMatchObject({ status: 'fallen', best: { def: 'item.iron_cap', name: '+1 Iron cap' } });
    expect(record(dead.profile, id).epitaph).toContain('was slain by a slate hound');
    const next = startRun(dead.profile, dead.profile.prepare.choices, 5);
    expect(next.config.party[0]).toMatchObject({ classId, raceId });
    expect(member(next.config, 0).recordId).not.toBe(id);
  });

  it('a Random or class-picked slot whose new recruit died stays as it was', () => {
    expect(slotsOf(go(newProfile(), 3, 'wipe', [0]).profile)).toEqual([]);
    const picked = withSlots(newProfile(), { classId: VANGUARD.classId, raceId: null });
    expect(slotsOf(go(picked, 3, 'wipe', [0]).profile)).toEqual([{ classId: VANGUARD.classId, raceId: null }]);
  });

  it('a recruit’s slot build goes with them onto the roster', () => {
    const picked = withSlots(newProfile(), { ...VANGUARD, tactics: { focus: 'tactic.weakest' } });
    const first = go(picked, 3);
    const id = member(first.config, 0).recordId as string;
    expect(record(first.profile, id).tactics).toMatchObject({ focus: 'tactic.weakest', range: 'tactic.front_line' });
    expect(slotsOf(first.profile)).toEqual([named(id)]);
    expect(member(go(first.profile, 4).config, 0).tactics).toMatchObject({ focus: 'tactic.weakest' });
  });

  it('keeps an edit made to a recruit’s slot while they were away', () => {
    const picked = withSlots(newProfile(), VANGUARD);
    const started = startRun(picked, picked.prepare.choices, 3);
    const edited = withSlots(started.profile, { ...VANGUARD, tactics: { focus: 'tactic.weakest' } });
    const after = applyRunResult(edited, finished(started.config));
    expect(record(after, member(started.config, 0).recordId as string).tactics).toMatchObject({ focus: 'tactic.weakest' });
  });

  it('leaves a slot the player changed while the run was going', () => {
    const picked = withSlots(newProfile(), VANGUARD);
    const started = startRun(picked, picked.prepare.choices, 3);
    const other = add(started.profile);
    const after = applyRunResult(withSlots(other.profile, named(other.id)), finished(started.config));
    expect(slotsOf(after)).toEqual([named(other.id)]);
    // A class the survivor isn't, picked since they set out, stays too.
    const bought = withNodes(started.profile, OUTRIDERS.id);
    const reclassed = applyRunResult(withSlots(bought, { classId: 'class.outrider', raceId: null }), finished(started.config));
    expect(slotsOf(reclassed)).toEqual([{ classId: 'class.outrider', raceId: null }]);
  });

  it('a Rematch replays open slots by class and race, with a new record for the fallen', () => {
    const two = withNodes(newProfile(), BERTH.id);
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const first = startRun(two, two.prepare.choices, seed);
      const after = applyRunResult(first.profile, finished(first.config, 'retreat', [1]));
      const again = startRun(after, after.prepare.choices, seed, first.config);
      const look = (c: RunConfig) => c.party.map((m) => [m.name, m.classId, m.raceId]);
      expect(look(again.config)).toEqual(look(first.config));
      expect(member(again.config, 0).recordId).toBe(member(first.config, 0).recordId);
      expect(member(again.config, 1).recordId).not.toBe(member(first.config, 1).recordId);
    }
  });

  it('a Rematch still gives the last open slot when the survivor ahead of it stops drawing', () => {
    // A teaser to roll, so a random slot draws more than once and a skipped draw would show.
    const revealed: Profile = { ...withNodes(newProfile(), BERTH.id), milestones: { unlocked: [{ id: OUTRIDERS.id, run: 1 }] } };
    for (let seed = 1; seed <= 30; seed++) {
      const first = startRun(revealed, revealed.prepare.choices, seed);
      const after = applyRunResult(first.profile, finished(first.config, 'retreat', [1]));
      const again = startRun(after, after.prepare.choices, seed, first.config);
      expect(again.config.party[1]).toMatchObject({ name: member(first.config, 1).name, classId: member(first.config, 1).classId });
    }
  });
});

describe('named party slots', () => {
  it('resolve to the adventurer’s own build, and resolving again changes nothing', () => {
    const { profile, id } = add(newProfile());
    const built = { ...profile, adventurers: setRecordTactics(profile.adventurers, id, PICKS) };
    const once = resolveSlots(built, { slots: [named(id)] });
    expect(once.slots[0]).toEqual(named(id, { tactics: PICKS }));
    expect(resolveSlots(built, once)).toEqual(once);
    expect(startRun(withSlots(built, named(id)), withSlots(built, named(id)).prepare.choices, 1).config.party[0]).toMatchObject({
      recordId: id,
      tactics: PICKS,
    });
  });

  const stale: readonly [string, (p: Profile, id: string) => { profile: Profile; pick: RecruitPick }][] = [
    ['is missing', (p) => ({ profile: p, pick: named('adv.99') })],
    ['fell', (p, id) => ({ profile: { ...p, adventurers: { ...p.adventurers, records: { [id]: { ...record(p, id), status: 'fallen' } } } }, pick: named(id) })],
    ['retired', (p, id) => ({ profile: { ...p, adventurers: { ...p.adventurers, records: { [id]: { ...record(p, id), status: 'retired' } } } }, pick: named(id) })],
    ['is someone else now', (p, id) => ({ profile: p, pick: named(id, { raceId: 'race.fenling' }) })],
  ];
  it.each(stale)('is a recruit of the slot’s class and race when the adventurer %s', (_, make) => {
    const added = add(newProfile(), { name: 'Mira' });
    const { profile, pick } = make(added.profile, added.id);
    const slot = resolveSlots(profile, { slots: [pick] }).slots[0] as RecruitPick;
    expect(slot.recordId).toBeUndefined();
    const started = startRun(withSlots(profile, pick), withSlots(profile, pick).prepare.choices, 2);
    expect(member(started.config, 0).recordId).not.toBe(pick.recordId);
    expect(member(started.config, 0).classId).toBe(VANGUARD.classId);
  });

  it('lets nobody be in two slots', () => {
    const { profile, id } = add(withNodes(newProfile(), BERTH.id), { name: 'Mira' });
    const doubled = withSlots(profile, named(id), named(id));
    const party = startRun(doubled, doubled.prepare.choices, 2).config.party;
    expect(party.map((m) => m.recordId === id)).toEqual([true, false]);
    expect(party[1]?.name).not.toBe('Mira');
    expect(slotsOf(storePartyChoice(profile, { slots: [named(id), named(id)] }))).toEqual([named(id), VANGUARD]);
  });

  it('gives no earlier recruit the name of an adventurer in a later slot', () => {
    const two = withNodes(newProfile(), BERTH.id);
    const taken = member(startRun(two, two.prepare.choices, 11).config, 0).name;
    const { profile, id } = add(two, { name: taken });
    const mixed = withSlots(profile, { classId: null, raceId: null }, named(id));
    const party = startRun(mixed, mixed.prepare.choices, 11).config.party;
    expect(party[0]?.name).not.toBe(taken);
    expect(party[1]?.name).toBe(taken);
  });

  it('holds a survivor whose class is locked on the roster, out of the slot', () => {
    const revealed = withSlots(newProfile(), { classId: null, raceId: null });
    const bare: RunConfig = { party: [{ name: 'Wren', classId: 'class.outrider', raceId: 'race.human', recordId: 'adv.1' }] };
    const made = newRecord(revealed.adventurers, { name: 'Wren', classId: 'class.outrider', raceId: 'race.human', born: 1 });
    const after = applyRunResult({ ...revealed, adventurers: made.slice }, finished(bare));
    expect(slotsOf(after)).toEqual([{ classId: null, raceId: null }]);
    expect(rosterRecords(after).map((r) => r.name)).toEqual(['Wren']);
    expect(lockedBy(after, record(after, 'adv.1'))).toEqual([OUTRIDERS.name]);
    const wants = { classId: 'class.outrider', raceId: 'race.human', recordId: 'adv.1' };
    expect(resolveSlots(after, { slots: [wants] }).slots[0]?.recordId).toBeUndefined();
    // Bought, they can be picked again.
    expect(resolveSlots(withNodes(after, OUTRIDERS.id), { slots: [wants] }).slots[0]?.recordId).toBe('adv.1');
  });

  it('saves an edit to the adventurer, and naming them changes nothing of theirs', () => {
    const { profile, id } = add(newProfile());
    const built = { ...profile, adventurers: setRecordTactics(profile.adventurers, id, PICKS) };
    const chosen = storePartyChoice(built, { slots: [named(id)] });
    expect(record(chosen, id).tactics).toEqual(PICKS);
    const edited = storePartyChoice(chosen, { slots: [named(id, { tactics: { focus: 'tactic.nearest' } })] });
    // An axis the slot leaves out is the class default.
    expect(record(edited, id).tactics).toMatchObject({ focus: 'tactic.nearest', role: 'tactic.bulwark' });
    expect(slotsOf(edited)).toEqual([named(id)]);
  });

  it('clears the adventurer’s own tactics on a reset, and ignores one it can’t store', () => {
    const { profile, id } = add(newProfile());
    const chosen = storePartyChoice({ ...profile, adventurers: setRecordTactics(profile.adventurers, id, PICKS) }, { slots: [named(id)] });
    const bad = storePartyChoice(chosen, { slots: [named(id, { tactics: { focus: 'tactic.no_such' } })] });
    expect(record(bad, id).tactics).toEqual(PICKS);
    const shown = resolveSlots(chosen, chosen.prepare.choices.party);
    const reset = storePartyChoice(chosen, { slots: shown.slots.map(withoutTactics) });
    expect(record(reset, id).tactics).toBeUndefined();
  });

  it('leaves the build of an adventurer whose slot changes class', () => {
    const { profile, id } = add(newProfile());
    const chosen = storePartyChoice({ ...profile, adventurers: setRecordTactics(profile.adventurers, id, PICKS) }, { slots: [named(id)] });
    const shown = resolveSlots(chosen, chosen.prepare.choices.party).slots[0] as RecruitPick;
    expect(withoutBuild(shown)).toEqual(VANGUARD);
    const switched = storePartyChoice(chosen, { slots: [{ ...withoutBuild(shown), classId: 'class.outrider' }] });
    expect(record(switched, id).tactics).toEqual(PICKS);
    expect(slotsOf(switched)[0]?.recordId).toBeUndefined();
    // A pick that still names them under another class is a recruit too.
    const kept = storePartyChoice(chosen, { slots: [{ ...shown, classId: 'class.outrider', tactics: {} }] });
    expect(record(kept, id).tactics).toEqual(PICKS);
    expect(slotsOf(kept)[0]?.recordId).toBeUndefined();
  });

  it('clears the records of runs never finished, but not those going', () => {
    const first = startRun(newProfile(), newProfile().prepare.choices, 1);
    const second = startRun(first.profile, first.profile.prepare.choices, 2);
    expect(Object.keys(second.profile.adventurers.records)).toEqual(['adv.2']);
    // A Rematch of it keeps that record.
    const again = startRun(second.profile, second.profile.prepare.choices, 2, second.config);
    expect(Object.keys(again.profile.adventurers.records)).toEqual(['adv.2']);
  });
});

/** A roster of `n`, all with `runs`, and the remembered slot empty. */
function roster(n: number, runs = 2): Profile {
  let profile = newProfile();
  for (let i = 0; i < n; i++) profile = add(profile, { runs }).profile;
  return profile;
}

describe('a full roster', () => {
  it('lets the fewest survived runs leave, then the lower level, then the newer, and names them', () => {
    let profile = roster(ROSTER_SIZE - 3, 3);
    const low = add(profile, { name: 'Low', runs: 1, peak: 2 });
    const high = add(low.profile, { name: 'High', runs: 1, peak: 4 });
    const newer = add(high.profile, { name: 'Newer', runs: 1, peak: 2 });
    profile = newer.profile;
    const after = go(profile, 3).profile;
    expect(rosterRecords(after)).toHaveLength(ROSTER_SIZE);
    expect(after.adventurers.notice).toEqual({ reason: 'full', run: 1, names: ['Newer'] });
    expect(rosterRecords(after).map((r) => r.name)).toContain('High');
    // The notice is the last run's only: a run that takes nobody off clears it.
    expect(go(after, 4).profile.adventurers.notice).toBeUndefined();
    expect(closeRosterNotice(after).adventurers.notice).toBeUndefined();
  });

  it('never takes one who is kept or in a slot, even with the most kept', () => {
    let profile = roster(ROSTER_SIZE, 9);
    for (let i = 1; i <= KEEP_LIMIT; i++) profile = setKeep(profile, `adv.${i}`, true);
    expect(KEEP_LIMIT).toBe(46);
    expect(rosterRecords(profile).filter((r) => r.keep)).toHaveLength(46);
    expect(setKeep(profile, 'adv.47', true)).toBe(profile);
    const full = go(profile, 3).profile;
    expect(rosterRecords(full)).toHaveLength(ROSTER_SIZE);
    // The newcomer is in the slot, so the newest of the four unkept veterans goes.
    expect(full.adventurers.notice?.names).toEqual(['Adventurer 50']);
    expect(slotsOf(full)[0]?.recordId).toBe('adv.51');
    expect(checkProfile(full)).toEqual([]);
  });

  it('dismisses between runs only, without a grave, and frees the slot to a recruit', () => {
    const { profile, id } = add(newProfile(), { name: 'Mira' });
    const chosen = withSlots(profile, named(id));
    expect(dismiss(chosen, id, { runActive: true })).toBe(chosen);
    const gone = dismiss(chosen, id, { runActive: false });
    expect(gone.adventurers.records).toEqual({});
    expect(slotsOf(gone)).toEqual([VANGUARD]);
  });
});

describe('titles, epitaphs and the graveyard', () => {
  it('gives a title on the fifth survived run, and never changes it', () => {
    let profile = newProfile();
    for (let run = 1; run <= 4; run++) profile = go(profile, run).profile;
    const id = slotsOf(profile)[0]?.recordId as string;
    expect(record(profile, id).title).toBeUndefined();
    profile = go(profile, 5).profile;
    const title = record(profile, id).title as string;
    expect(title).toContain(record(profile, id).name);
    profile = go(profile, 6).profile;
    expect(record(profile, id).title).toBe(title);
    const dead = go(profile, 7, 'wipe', [0]).profile;
    expect(record(dead, id).title).toBe(title);
    expect(record(dead, id).epitaph).not.toContain(title);
  });

  it('gives a revived adventurer no grave: they survive and keep their slot', () => {
    const started = startRun(newProfile(), newProfile().prepare.choices, 3);
    const fell = { type: 'fell', turn: 5, actor: 1, name: 'x', floor: 'd1', pos: { x: 1, y: 1 }, depth: 1, killer: null } as const;
    const revived = { type: 'revived', turn: 9, actor: 1, by: 2, name: 'x', hp: 5, maxHp: 10, floor: 'd1', pos: { x: 1, y: 1 }, depth: 1, source: 'x' } as const;
    const deaths = DEATHS_TRACKER.reduce(DEATHS_TRACKER.reduce(DEATHS_TRACKER.init(undefined as never), fell), revived);
    const result = finished(started.config);
    const after = applyRunResult(started.profile, { ...result, extras: { ...result.extras, 'track.deaths': deaths } });
    const id = member(started.config, 0).recordId as string;
    expect(record(after, id)).toMatchObject({ status: 'active' });
    expect(record(after, id).epitaph).toBeUndefined();
    expect(slotsOf(after)[0]?.recordId).toBe(id);
  });

  it('words an epitaph for every kind of death, without a doubled or stray verb', () => {
    const striker = { kind: 'monster', id: 2, def: 'monster.mire_toad', name: 'Mire toad' } as const;
    const killers: (Killer | null)[] = [
      null,
      { kind: 'monster', id: 1, def: 'monster.slate_hound', name: 'Slate hound' },
      { kind: 'monster', id: 1, def: 'monster.ashmite_swarm', name: 'Ashmite swarm', ranged: true },
      { kind: 'monster', id: 1, def: 'monster.mire_toad', name: 'Mire toad', ranged: true, bolt: 'gob of bog-slime' },
      { kind: 'monster', id: 1, def: 'unique.vell', name: 'Vell the Unbowed', proper: true },
      { kind: 'adventurer', id: 1, def: 'adventurer', name: 'Bram' },
      { kind: 'status', id: null, def: 'status.poisoned', name: 'Poisoned' },
      { kind: 'status', id: null, def: 'status.poisoned', name: 'Poisoned', source: striker },
      { kind: 'trap', id: null, def: 'trap.dart', name: 'Dart trap' },
      { kind: 'other', id: null, def: 'item.x', name: 'Burning tallow' },
    ];
    const base = record(add(newProfile(), { name: 'Mira' }).profile, 'adv.1');
    const shapes = new Set<string>();
    for (const killer of killers) {
      const how = deathPredicate(killer);
      for (let n = 1; n <= 40; n++) {
        const text = epitaphFor({ ...base, id: `adv.${n}`, status: 'fallen', death: { run: 1, depth: 3, turn: 10, cause: how } });
        expect(text).toMatch(new RegExp(`Mira, human vanguard, (who )?${how.replace(/[’]/g, '.')} on (the 3rd floor|floor 3)\\. [A-Z][^.]+\\.$`));
        expect(text).not.toMatch(/\b(\w+) \1\b/i);
        expect(text).not.toContain('[?');
        shapes.add(text.startsWith('Here lies') ? 'lies' : text.startsWith('In memory') ? 'memory' : 'plain');
      }
    }
    expect([...shapes].sort()).toEqual(['lies', 'memory', 'plain']);
  });
});

describe('an older save (adventurers version 3)', () => {
  const migrate = (data: unknown) => adventurersSlice.migrations?.[4]?.(data);
  /** `profile`'s save with its adventurers slice written as version 3. */
  const asV3 = (profile: Profile): string => {
    const save = JSON.parse(encodeSave(profile, 1)) as { slices: Record<string, { version: number }> };
    (save.slices.adventurers as { version: number }).version = 3;
    return JSON.stringify(save);
  };
  const load = (text: string): Profile => {
    const decoded = decodeSave(text);
    if (!decoded.ok) throw new Error(decoded.error);
    return decoded.profile;
  };

  it('clears unfinished records, gives the fallen an epitaph and veterans a title', () => {
    const veteran = add(newProfile(), { name: 'Vet', runs: 5 });
    const unfinished = add(veteran.profile, { name: 'Never', runs: 0 });
    const dead = add(unfinished.profile, { name: 'Dead' });
    const old: Profile = {
      ...dead.profile,
      adventurers: {
        ...dead.profile.adventurers,
        records: {
          ...dead.profile.adventurers.records,
          [dead.id]: { ...record(dead.profile, dead.id), status: 'fallen', death: { run: 1, depth: 2, turn: 5, cause: 'fell' } },
        },
      },
    };
    const loaded = load(asV3(old));
    expect(Object.keys(loaded.adventurers.records)).toEqual([veteran.id, dead.id]);
    expect(record(loaded, veteran.id).title).toContain('Vet');
    expect(record(loaded, dead.id).epitaph).toContain('fell on');
    expect(record(loaded, dead.id)).not.toHaveProperty('best');
    expect(loaded.adventurers.notice).toBeUndefined();
    expect(loaded.adventurers.nextId).toBe(4);
  });

  it('keeps the 50 with the most survived runs, then the highest level, and says who left', () => {
    let old = roster(ROSTER_SIZE - 1, 3);
    old = add(old, { name: 'Weak', runs: 1, peak: 2 }).profile;
    old = add(old, { name: 'Strong', runs: 1, peak: 5 }).profile;
    old = add(old, { name: 'Green', runs: 1, peak: 1 }).profile;
    const loaded = load(asV3(old));
    expect(rosterRecords(loaded)).toHaveLength(ROSTER_SIZE);
    expect(loaded.adventurers.notice).toEqual({ reason: 'upgrade', run: 0, names: ['Green', 'Weak'] });
    expect(rosterRecords(loaded).map((r) => r.name)).toContain('Strong');
    // Saved and read again, nothing more happens.
    expect(load(encodeSave(loaded, 2)).adventurers).toEqual(loaded.adventurers);
  });

  it('never drops a record another names as kin', () => {
    let old = roster(ROSTER_SIZE, 3);
    const weak = add(old, { name: 'Elder', runs: 1 });
    old = weak.profile;
    const heir = record(old, 'adv.1');
    old = { ...old, adventurers: { ...old.adventurers, records: { ...old.adventurers.records, 'adv.1': { ...heir, origin: { kind: 'kin', kin: weak.id } } } } };
    expect(rosterRecords(load(asV3(old))).map((r) => r.name)).toContain('Elder');
  });

  it('leaves damaged data to the schema, and a fresh roster reuses no id a slot names', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate({ nextId: 2, records: { 'adv.1': 7 } })).toEqual({ nextId: 2, records: { 'adv.1': 7 } });
    const { profile, id } = add(add(newProfile()).profile);
    const save = JSON.parse(asV3(withSlots(profile, named(id)))) as { slices: Record<string, { data: unknown }> };
    (save.slices.adventurers as { data: unknown }).data = { nextId: 'x', records: 4 };
    const decoded = decodeSave(JSON.stringify(save));
    expect(decoded.ok).toBe(false);
    const recovered = decoded.ok ? undefined : decoded.recovery?.profile;
    expect(recovered?.adventurers.nextId).toBe(3);
    expect(resolveSlots((recovered as Profile), (recovered as Profile).prepare.choices.party).slots[0]?.recordId).toBeUndefined();
  });
});
