/** The bounty board (ETH-029): what it offers, what a run takes, Rematch, the history record and the content check. */
import { describe, expect, it } from 'vitest';
import { BOUNTIES, bountySubject, bountyType, checkBounties, checkContent, UPGRADE_SECOND_POSTING } from '../../src/content';
import type { BountyDef } from '../../src/content';
import {
  bountyBoard,
  bountySlots,
  buildRunConfig,
  checkRunConfig,
  completeRunChoices,
  decodeSave,
  defaultRunChoices,
  encodeSave,
  newProfile,
  runRecord,
  startRun,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';

const DELVE = 'dungeon.old_delve';
const FOLD = 'dungeon.underfold';
const FOUNTAINS = 'bounty.delve_fountains';

const own = (profile: Profile, ...ids: string[]): Profile => ({ ...profile, upgrades: { ...profile.upgrades, owned: [...profile.upgrades.owned, ...ids] } });
const afterRuns = (profile: Profile, runs: number): Profile => ({ ...profile, history: { ...profile.history, totals: { ...profile.history.totals, runs } } });
const met = (profile: Profile, ids: readonly string[]): Profile => ({
  ...profile,
  codex: { ...profile.codex, entries: { ...profile.codex.entries, ...Object.fromEntries(ids.map((id) => [id, ['seen' as const]])) } },
});
const SUBJECTS = BOUNTIES.all().flatMap((d) => (['victimDef', 'stratum', 'routeType'] as const).flatMap((f) => bountySubject(d, f) ?? []));
const knowsAll = met(newProfile(), SUBJECTS);
const ids = (profile: Profile, dungeon = DELVE) => bountyBoard(profile, dungeon).map((d) => d.id);
const taking = (bountyIds: string[], extra: object = {}) => completeRunChoices({ bounties: { bountyIds }, ...extra });
/** The first run count whose board offers `id`. */
const runWith = (profile: Profile, id: string): Profile => {
  for (let n = 0; n < 500; n++) if (ids(afterRuns(profile, n)).includes(id)) return afterRuns(profile, n);
  throw new Error(`no board offers ${id}`);
};

describe('the bounty board', () => {
  it('offers three, at most one kill and one route, from the chosen dungeon', () => {
    for (const dungeon of [DELVE, FOLD]) {
      for (let run = 0; run < 60; run++) {
        const board = bountyBoard(afterRuns(knowsAll, run), dungeon);
        expect(board).toHaveLength(3);
        expect(board.every((d) => d.dungeon === dungeon)).toBe(true);
        expect(board.filter((d) => bountyType(d) === 'kill').length).toBeLessThanOrEqual(1);
        expect(board.filter((d) => bountyType(d) === 'route').length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is the same after a reload, and changes after a finished run', () => {
    const profile = afterRuns(knowsAll, 7);
    const loaded = decodeSave(encodeSave(profile, 1));
    expect(loaded.ok && ids(loaded.profile)).toEqual(ids(profile));
    const boards = new Set(Array.from({ length: 10 }, (_, n) => ids(afterRuns(knowsAll, n)).join()));
    expect(boards.size).toBeGreaterThan(5);
  });

  it('never names what the player hasn’t met', () => {
    for (let run = 0; run < 40; run++) {
      const board = bountyBoard(afterRuns(newProfile(), run), DELVE);
      expect(board).toHaveLength(3);
      expect(board.map(bountyType)).toEqual(['other', 'other', 'other']);
    }
    const some = met(newProfile(), ['monster.slate_hound', 'stratum.chandlery']);
    const offered = new Set(Array.from({ length: 80 }, (_, n) => ids(afterRuns(some, n))).flat());
    expect([...offered].filter((id) => bountyType(BOUNTIES.get(id)) !== 'other').sort()).toEqual(['bounty.delve_chandlery', 'bounty.delve_slate_hounds']);
  });
});

describe('what a run takes', () => {
  it('takes one from the board, two with Second Posting', () => {
    const profile = afterRuns(knowsAll, 3);
    const [a, b, c] = ids(profile) as [string, string, string];
    expect(bountySlots(profile)).toBe(1);
    expect(buildRunConfig(profile, taking([a, b, c]), 1).bounties).toEqual([a]);
    const posted = own(profile, UPGRADE_SECOND_POSTING.id);
    expect(bountySlots(posted)).toBe(2);
    expect(buildRunConfig(posted, taking([a, b, c]), 1).bounties).toEqual([a, b]);
  });

  it('takes none by default, and a remembered pick only while it is on offer', () => {
    const profile = afterRuns(knowsAll, 3);
    const plain = buildRunConfig(profile, defaultRunChoices(), 1);
    expect(plain).not.toHaveProperty('bounties');
    const gone = BOUNTIES.all().find((d) => d.dungeon === DELVE && !ids(profile).includes(d.id)) as BountyDef;
    expect(buildRunConfig(profile, taking([gone.id]), 1)).toEqual(plain);
    // Taking one draws nothing: the party and everything else are the same.
    const [a] = ids(profile) as [string];
    expect(buildRunConfig(profile, taking([a]), 1)).toEqual({ ...plain, bounties: [a] });
  });

  it('refuses a fountain bounty under Dry Wells rank 2, not rank 1', () => {
    const profile = runWith(own(knowsAll, 'upgrade.dry_wells'), FOUNTAINS);
    const at = (rank: number) => buildRunConfig(profile, taking([FOUNTAINS], { omens: { ranks: { 'omen.dry_wells': rank } } }), 1).bounties;
    expect(at(1)).toEqual([FOUNTAINS]);
    expect(at(2)).toBeUndefined();
  });

  it('keeps the last run’s bounties on a Rematch, though the board has moved on', () => {
    const profile = afterRuns(knowsAll, 3);
    const [a] = ids(profile) as [string];
    const first = startRun(profile, taking([a]), 5);
    let later = first.profile;
    for (let n = 4; n < 500; n++) {
      later = afterRuns(first.profile, n);
      if (!ids(later).includes(a)) break;
    }
    expect(startRun(later, taking([a]), 5).config).not.toHaveProperty('bounties');
    expect(startRun(later, taking([a]), 5, first.config).config.bounties).toEqual([a]);
    // And a Rematch of a run that took none takes none, whatever is picked now.
    const none = startRun(profile, defaultRunChoices(), 5).config;
    expect(startRun(profile, taking([a]), 5, none).config).not.toHaveProperty('bounties');
  });

  it('flags an unknown, repeated or out-of-dungeon bounty in a config', () => {
    const party = [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }];
    expect(checkRunConfig({ party, bounties: ['bounty.nope'] })).toContain('unknown bounty "bounty.nope"');
    expect(checkRunConfig({ party, bounties: [FOUNTAINS, FOUNTAINS] })).toContain('a bounty is taken twice');
    expect(checkRunConfig({ party, bounties: ['bounty.fold_traps'] })).toContain('bounty "bounty.fold_traps" is not offered in dungeon "dungeon.old_delve"');
  });
});

describe('run history', () => {
  const result = {
    ...emptyRunResult('victory'),
    extras: {
      'track.bounties': [
        { bounty: FOUNTAINS, reward: { renown: 25 }, complete: true },
        { bounty: 'bounty.delve_traps', reward: { renown: 25 }, complete: false },
      ],
    },
  };
  const reward = { renown: 25, trophies: 0, fragments: 0, favor: {} };

  it('keeps each bounty, done or failed, through a save', () => {
    const record = runRecord(1, result);
    expect(record.bounties).toEqual([
      { id: FOUNTAINS, complete: true, reward },
      { id: 'bounty.delve_traps', complete: false, reward },
    ]);
    const profile = newProfile();
    const loaded = decodeSave(encodeSave({ ...profile, history: { ...profile.history, recent: [record] } }, 1));
    expect(loaded.ok && loaded.profile.history.recent[0]?.bounties).toEqual(record.bounties);
  });

  it('leaves them out of a run that took none, and loads a record from before them', () => {
    expect(runRecord(1, emptyRunResult('victory'))).not.toHaveProperty('bounties');
    const profile = newProfile();
    const record = runRecord(1, emptyRunResult('victory'));
    const raw = JSON.parse(encodeSave({ ...profile, history: { ...profile.history, recent: [record] } }, 1)) as { slices: { history: { version: number } } };
    raw.slices.history.version = 10;
    const loaded = decodeSave(JSON.stringify(raw));
    expect(loaded.ok && loaded.profile.history.recent).toHaveLength(1);
  });
});

describe('bounty content', () => {
  it('raises no content problem, its refs included', () => {
    expect(checkContent().filter((p) => p.startsWith('bounty '))).toEqual([]);
  });

  it('refuses a floor the shallowest roll lacks, and a side the dungeon doesn’t fork into', () => {
    const def = (objective: BountyDef['objective']): BountyDef => ({ ...BOUNTIES.get(FOUNTAINS), id: 'bounty.bad', objective });
    expect(checkBounties([def({ kind: 'reach', depth: 10 })])[0]).toContain('asks for floor 10');
    expect(checkBounties([def({ kind: 'count', event: 'branchCrossed', match: { stratum: 'stratum.ash_kilns' }, count: 1 })])[0]).toContain('not a side of a fork');
  });

  it('refuses text that names a town building or node, which a new player may not know of', () => {
    const real = BOUNTIES.get(FOUNTAINS);
    const problems = (text: Partial<BountyDef>) => checkBounties([{ ...real, ...text }]);
    expect(problems({ description: 'One the Tripwire Ledger marks counts.' })[0]).toContain('"Tripwire Ledger"');
    expect(problems({ name: 'For the guild hall' })[0]).toContain('"Guild Hall"');
    expect(problems({ hint: 'Ask after the Stalker’s Ledger.' })[0]).toContain('"Stalker\'s Ledger"');
    expect(problems({})).toEqual([]);
  });
});
