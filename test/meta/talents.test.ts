import { describe, expect, it } from 'vitest';
import {
  MASTERY_OVERFLOW_HP,
  MASTERY_TALENT_CAP,
  applyAdventurerBuild,
  applyPartyLoadout,
  buildRunConfig,
  checkProfile,
  decodeSave,
  defaultRunChoices,
  encodeSave,
  formatSkippedOptions,
  masteryOf,
  masteryOverflowHp,
  masteryOverflowLevels,
  masteryPoints,
  masteryXpForLevel,
  newProfile,
  ownsTalentTrees,
  playableTalents,
  recordOf,
  saveAdventurerBuild,
  savePartyLoadout,
  setRecordTalents,
  startRun,
  withoutBuild,
} from '../../src/meta';
import type { Profile } from '../../src/meta';
import { fillParty } from '../../src/meta/prepare/party';
import { adventurersSlice } from '../../src/meta/slices/adventurers';
import type { RunConfig } from '../../src/sim';
import { NEUTRAL_PICKS, TALENT_VANGUARD_BRUTAL_PRECISION, TALENT_VANGUARD_HEAVY_HANDS, TALENT_VANGUARD_OVERPOWER } from '../../src/content';
import { Rng } from '../../src/core';

function withMastery(level: number, withTrainingGrounds = true): Profile {
  const base = newProfile();
  return {
    ...base,
    upgrades: withTrainingGrounds ? { owned: ['upgrade.training_grounds'], ranks: {} } : base.upgrades,
    mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(level), runs: 1 } } },
  };
}

describe('Mastery budget cap and overflow (ETH-088)', () => {
  it('caps spendable talent points at 40 and grants +1 max HP per level above 40', () => {
    expect(masteryPoints(0)).toBe(0);
    expect(masteryPoints(25)).toBe(25);
    expect(masteryPoints(40)).toBe(MASTERY_TALENT_CAP);
    expect(masteryPoints(55)).toBe(MASTERY_TALENT_CAP);
    expect(masteryOverflowLevels(40)).toBe(0);
    expect(masteryOverflowLevels(52)).toBe(12);
    expect(masteryOverflowHp(52)).toBe(12 * MASTERY_OVERFLOW_HP);

    const p52 = withMastery(52);
    expect(masteryOf(p52, 'class.vanguard')).toMatchObject({ level: 52, points: 40, overflowHp: 12 });
  });
});

describe('ownsTalentTrees, playableTalents, and prepare/startRun integration', () => {
  it('gates talent builds on Training Grounds while applying Mastery overflow past 40 regardless', () => {
    const profileLocked = withMastery(45, false);
    expect(ownsTalentTrees(profileLocked)).toBe(false);
    expect(
      playableTalents(profileLocked, 'class.vanguard', {
        [TALENT_VANGUARD_HEAVY_HANDS.id]: 3,
      }),
    ).toEqual({});

    const cfgLocked: RunConfig = { party: [] };
    fillParty(
      { profile: profileLocked, seed: 1, rng: Rng.seeded(1, 't'), config: cfgLocked },
      [{ classId: 'class.vanguard', raceId: 'race.human' }],
      1,
    );
    expect(cfgLocked.party[0]?.talents).toBeUndefined();
    expect(cfgLocked.party[0]?.masteryOverflow).toBe(5);
  });

  it('leaves a class newly put in a slot blank and keeps a slot build as it was (ETH-217)', () => {
    const profile = withMastery(6, true);
    expect(ownsTalentTrees(profile)).toBe(true);
    const choices = {
      ...defaultRunChoices(),
      party: { slots: [{ classId: 'class.vanguard', raceId: 'race.human' }] },
    };
    // A chosen slot with no build of its own plays blank: Mastery points stay unspent.
    expect(buildRunConfig(profile, choices, 1).party[0]?.talents).toBeUndefined();

    // A slot's own build is kept, and more Mastery points leave it unchanged (nothing is spent for the player).
    const own = {
      ...defaultRunChoices(),
      party: { slots: [{ classId: 'class.vanguard', raceId: 'race.human', talents: { [TALENT_VANGUARD_HEAVY_HANDS.id]: 3 } }] },
    };
    expect(buildRunConfig(profile, own, 1).party[0]?.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 3 });
    expect(buildRunConfig(withMastery(9, true), own, 1).party[0]?.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 3 });

    // Explicit reset (`{}`) on Prepare keeps 0 spent points.
    const explicitEmpty = {
      ...defaultRunChoices(),
      party: { slots: [{ classId: 'class.vanguard', raceId: 'race.human', talents: {} }] },
    };
    expect(buildRunConfig(profile, explicitEmpty, 1).party[0]?.talents).toBeUndefined();

    // `withoutBuild` strips both tactics and talents on class change.
    expect(
      withoutBuild({
        classId: 'class.vanguard',
        raceId: 'race.human',
        tactics: { role: 'tactic.role_tank' },
        talents: { [TALENT_VANGUARD_HEAVY_HANDS.id]: 2 },
      }),
    ).toEqual({ classId: 'class.vanguard', raceId: 'race.human' });
  });

  it('filters invalid, over-budget, or locked-gate talents deterministically', () => {
    const profile = withMastery(6, true);
    const messy = {
      'talent.unknown': 2,
      [TALENT_VANGUARD_HEAVY_HANDS.id]: 99,
      [TALENT_VANGUARD_BRUTAL_PRECISION.id]: 2,
      [TALENT_VANGUARD_OVERPOWER.id]: 1,
    };
    expect(playableTalents(profile, 'class.vanguard', messy)).toEqual({
      [TALENT_VANGUARD_HEAVY_HANDS.id]: 3,
      [TALENT_VANGUARD_BRUTAL_PRECISION.id]: 2,
      [TALENT_VANGUARD_OVERPOWER.id]: 1,
    });
    // Budget 4 unlocks Overpower only if row 1 sums to 4, so budget 3 drops Overpower cleanly.
    expect(playableTalents(profile, 'class.vanguard', messy, { budget: 3 })).toEqual({
      [TALENT_VANGUARD_HEAVY_HANDS.id]: 3,
    });
  });

  it('persists record talents through adventurersSlice v3 and saves, and carries returning records across rematch', () => {
    const v2 = {
      nextId: 2,
      records: {
        'adv.1': {
          id: 'adv.1',
          name: 'Brannoc',
          classId: 'class.vanguard',
          raceId: 'race.human',
          peakLevel: 1,
          traits: [],
          status: 'active',
          born: 1,
          history: { runs: 0, victories: 0, deepest: 0, kills: 0, turns: 0 },
        },
      },
    };
    expect(adventurersSlice.version).toBe(3);
    expect(adventurersSlice.migrations?.[3]?.(v2)).toEqual(v2);

    const p0 = withMastery(5, true);
    const choices = {
      ...defaultRunChoices(),
      party: { slots: [{ classId: 'class.vanguard', raceId: 'race.human' }] },
    };
    const first = startRun(p0, choices, 1);
    const recordId = first.config.party[0]?.recordId as string;
    const build = { [TALENT_VANGUARD_HEAVY_HANDS.id]: 3, [TALENT_VANGUARD_BRUTAL_PRECISION.id]: 1 };
    const updated = { ...first.profile, adventurers: setRecordTalents(first.profile.adventurers, recordId, build) };
    expect(checkProfile(updated)).toEqual([]);

    const decoded = decodeSave(encodeSave(updated, 12));
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(recordOf(decoded.profile, recordId)?.talents).toEqual(build);
      const started = startRun(decoded.profile, choices, 1, first.config);
      expect(started.config.party[0]?.talents).toEqual(build);
    }

    const cleared = setRecordTalents(updated.adventurers, recordId, null);
    expect(cleared.records[recordId]?.talents).toBeUndefined();
  });
});

describe('loadouts and builds with talents (ETH-088)', () => {
  it('applies talents on matching class between runs and skips on inRun, locked, wrongClass, or overBudget', () => {
    const profile = withMastery(3, true);
    const buildData = {
      name: 'Shield Front',
      ...NEUTRAL_PICKS,
      classId: 'class.vanguard',
      talents: {
        [TALENT_VANGUARD_HEAVY_HANDS.id]: 3,
        [TALENT_VANGUARD_BRUTAL_PRECISION.id]: 2,
      },
    };
    const saved = saveAdventurerBuild(profile, buildData);

    // Prepare, matching class, budget 3: Heavy Hands fits (3), Brutal Precision skipped as overBudget.
    const resOk = applyAdventurerBuild(saved.profile, saved.record, { classId: 'class.vanguard' });
    expect(resOk.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 3 });
    expect(resOk.skipped.map((s) => s.reason)).toEqual(['overBudget']);

    // Wrong class rejects talent block cleanly without disturbing tactics.
    const resClass = applyAdventurerBuild(saved.profile, saved.record, { classId: 'class.outrider' });
    expect(resClass.talents).toBeUndefined();
    expect(resClass.skipped.map((s) => s.reason)).toEqual(['wrongClass']);

    // Mid-run (`allowTalents: false`) keeps tactics and reports inRun.
    const resRun = applyAdventurerBuild(saved.profile, saved.record, { classId: 'class.vanguard', allowTalents: false });
    expect(resRun.talents).toBeUndefined();
    expect(formatSkippedOptions(resRun.skipped)).toBe('Talents cannot be changed during a run');

    // Without Training Grounds owned, talents report locked by Training Grounds.
    const lockedProfile = withMastery(5, false);
    const resLocked = applyAdventurerBuild(lockedProfile, saved.record, { classId: 'class.vanguard' });
    expect(resLocked.talents).toBeUndefined();
    expect(formatSkippedOptions(resLocked.skipped)).toContain('Training Grounds');

    // Empty talents on a build emit no skips even mid-run or without Training Grounds.
    const plain = saveAdventurerBuild(lockedProfile, { name: 'Plain', ...NEUTRAL_PICKS, talents: {} });
    expect(applyAdventurerBuild(lockedProfile, plain.record, { allowTalents: false }).skipped).toEqual([]);

    // Party loadout forwards `slotClasses` cleanly.
    const partySaved = savePartyLoadout(saved.profile, {
      name: 'Party',
      stance: 'tactic.stance_steady',
      formation: 'tactic.form_tight',
      slots: [{ kind: 'ref', buildId: saved.record.id }],
    });
    const partyRes = applyPartyLoadout(partySaved.profile, partySaved.record, {
      slotClasses: ['class.vanguard'],
    });
    expect(partyRes.slots[0]?.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 3 });
  });
});

describe('random recruit talent rolls (ETH-217)', () => {
  const recruits = (profile: Profile, seed: number) => buildRunConfig(profile, defaultRunChoices(), seed).party;
  const heavyHands2 = { ...defaultRunChoices(), party: { slots: [{ classId: 'class.vanguard', raceId: 'race.human', talents: { [TALENT_VANGUARD_HEAVY_HANDS.id]: 2 } }] } };

  it('spends exactly the guild Mastery points, only with Training Grounds, and repeats for a seed', () => {
    const profile = withMastery(9, true);
    let seen = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const member = recruits(profile, seed)[0];
      if (member?.classId !== 'class.vanguard') {
        expect(member?.talents).toBeUndefined();
        continue;
      }
      seen++;
      expect(Object.values(member.talents ?? {}).reduce((a, b) => a + b, 0)).toBe(9);
      expect(recruits(profile, seed)[0]?.talents).toEqual(member.talents);
    }
    expect(seen).toBeGreaterThan(0);
    expect(recruits(withMastery(9, false), 1)[0]?.talents).toBeUndefined();
  });

  it('draws the roll from a stream of its own, so classes, races and names do not move', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const strip = (profile: Profile) => recruits(profile, seed).map(({ talents: _t, ...rest }) => rest);
      expect(strip(withMastery(9, true))).toEqual(strip(withMastery(9, false)));
    }
  });

  it('keeps a slot build from run to run and stores a recruit roll on its record', () => {
    const profile = withMastery(9, true);
    const first = startRun(profile, heavyHands2, 1);
    const second = startRun(first.profile, heavyHands2, 2);
    expect(first.config.party[0]?.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 2 });
    expect(second.config.party[0]?.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 2 });

    let found = false;
    for (let seed = 1; seed <= 40 && !found; seed++) {
      const started = startRun(profile, defaultRunChoices(), seed);
      const member = started.config.party[0];
      if (member?.classId !== 'class.vanguard') continue;
      found = true;
      const record = member.recordId === undefined ? undefined : started.profile.adventurers.records[member.recordId];
      expect(record?.talents).toEqual(member.talents);
      // Rematch: the same adventurer comes back with the same build.
      expect(startRun(started.profile, defaultRunChoices(), seed, started.config).config.party[0]?.talents).toEqual(member.talents);
    }
    expect(found).toBe(true);
  });

  it('keeps the slot build through a save and load', () => {
    const saved = encodeSave({ ...withMastery(9, true), prepare: { choices: heavyHands2 } }, 0);
    const loaded = decodeSave(saved);
    if (!loaded.ok) throw new Error(loaded.error);
    expect(startRun(loaded.profile, loaded.profile.prepare.choices, 3).config.party[0]?.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 2 });
  });
});
