import { describe, expect, it } from 'vitest';
import {
  rollRecruitBuild,
  MASTERY_TALENT_CAP,
  TALENT_VANGUARD_BRUTAL_PRECISION,
  TALENT_VANGUARD_HEAVY_HANDS,
  TALENT_VANGUARD_SHIELD_WALL,
} from '../../src/content';
import { Rng } from '../../src/core';
import { tacticsFlags, tacticsReportArgs } from '../../tools/compareFlags';
import {
  buildHeadlessConfig,
  headlessParty,
  parseSimArgs,
  parseTalents,
  setupTalents,
} from '../../tools/headless';

describe('headless --talents (ETH-088)', () => {
  it('parses none, random, random:N, explicit builds, and semicolon multi-slot lists', () => {
    expect(parseTalents(undefined)).toBeNull();
    expect(parseTalents('none')).toEqual([{ kind: 'none' }]);
    expect(parseTalents('random')).toEqual([{ kind: 'random', level: MASTERY_TALENT_CAP }]);
    expect(parseTalents('random:15')).toEqual([{ kind: 'random', level: 15 }]);
    expect(parseTalents('random:50')).toEqual([{ kind: 'random', level: 50 }]);
    expect(
      parseTalents(`${TALENT_VANGUARD_HEAVY_HANDS.id}:2,vanguard_brutal_precision`),
    ).toEqual([
      {
        kind: 'explicit',
        ranks: {
          [TALENT_VANGUARD_HEAVY_HANDS.id]: 2,
          [TALENT_VANGUARD_BRUTAL_PRECISION.id]: 1,
        },
      },
    ]);
    expect(parseTalents('none;random:10;vanguard_heavy_hands:3')).toEqual([
      { kind: 'none' },
      { kind: 'random', level: 10 },
      { kind: 'explicit', ranks: { [TALENT_VANGUARD_HEAVY_HANDS.id]: 3 } },
    ]);
  });

  it('rejects malformed --talents specs with readable errors', () => {
    expect(() => parseTalents('')).toThrow(/must not be empty/);
    expect(() => parseTalents('default')).toThrow(/no default builds/);
    expect(() => parseTalents('default:40')).toThrow(/no default builds/);
    expect(() => parseTalents('none;;random')).toThrow(/empty ;-separated/);
    expect(() => parseTalents('none;none;none;none;none')).toThrow(/at most 4/);
    expect(() => parseTalents('random:-1')).toThrow(/whole number >= 0/);
    expect(() => parseTalents('random:1.5')).toThrow(/whole number >= 0/);
    expect(() => parseTalents('random:abc')).toThrow(/whole number >= 0/);
    expect(() => parseTalents('nonexistent_talent')).toThrow(/not a known talent/);
    expect(() => parseTalents('vanguard_heavy_hands:9')).toThrow(/rank must be 1 to 3/);
    expect(() => parseTalents('vanguard_heavy_hands,vanguard_heavy_hands')).toThrow(/more than once/);
  });

  it('leaves AdventurerConfig untouched when omitted and populates talents/overflow cleanly when set', () => {
    const baseParty = headlessParty(2);
    const untouched = setupTalents(baseParty, {});
    expect(untouched.every((m) => m.talents === undefined && m.masteryOverflow === undefined)).toBe(true);

    const cfgNone = buildHeadlessConfig({ party: headlessParty(1) }, 1);
    expect(cfgNone.party[0]?.talents).toBeUndefined();
    expect(cfgNone.party[0]?.masteryOverflow).toBeUndefined();

    const cfg40 = buildHeadlessConfig({ party: headlessParty(1), talents: 'random:40' }, 1);
    expect(cfg40.party[0]?.talents).toEqual(rollRecruitBuild('class.vanguard', 40, Rng.seeded(1, 'recruit-talents/0')));
    expect(cfg40.party[0]?.masteryOverflow).toBeUndefined();

    const cfg50 = buildHeadlessConfig({ party: headlessParty(1), talents: 'random:50' }, 1);
    expect(cfg50.party[0]?.talents).toEqual(cfg40.party[0]?.talents);
    expect(cfg50.party[0]?.masteryOverflow).toBe(10);

    const multi = setupTalents(baseParty, { talents: 'none;vanguard_heavy_hands:2' });
    expect(multi[0]?.talents).toBeUndefined();
    expect(multi[1]?.talents).toEqual({ [TALENT_VANGUARD_HEAVY_HANDS.id]: 2 });

    expect(() => setupTalents(baseParty, { talents: 'none;random;random:5' })).toThrow(/must have 3 members, not 2/);
    expect(() =>
      setupTalents(headlessParty(1), { talents: TALENT_VANGUARD_SHIELD_WALL.id }),
    ).toThrow(/Brannoc's talents can't be played/);
  });

  it('enforces party-size, --party-sweep, and --tactics-sweep CLI combinations cleanly', () => {
    expect(() => parseSimArgs(['--party', '2', '--talents', 'none;random;random'])).toThrow(/names 3 builds/);
    expect(() => parseSimArgs(['--party-sweep', '--talents', 'none;random'])).toThrow(/--party-sweep/);

    const sweepSingle = parseSimArgs(['--party-sweep', '--talents', 'random:40']);
    expect(sweepSingle.talents).toBe('random:40');

    const tacticsWithTalents = parseSimArgs(['--tactics-sweep', '--talents', 'random:40']);
    expect(tacticsWithTalents.tacticsSweep).toBe(true);
    expect(tacticsWithTalents.talents).toBe('random:40');
  });

  it('forwards --talents through compareFlags helpers', () => {
    const base = { from: 1, seeds: 5, cap: 500, party: 1 };
    expect(tacticsFlags({ ...base, talents: 'random:40' })).toEqual([['--talents', 'random:40']]);
    expect(tacticsFlags(base)).toEqual([]);
    expect(tacticsReportArgs({ ...base, talents: 'random:40' })).toEqual({ talents: 'random:40' });
    expect(tacticsReportArgs(base)).toEqual({});
  });
});
