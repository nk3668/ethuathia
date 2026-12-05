import { describe, expect, it } from 'vitest';
import {
  defaultTalentBuild,
  MASTERY_TALENT_CAP,
  TALENT_VANGUARD_IRON_SKIN,
  TALENT_VANGUARD_SHIELD_SLAM,
  TALENT_VANGUARD_STEADFAST,
} from '../../src/content';
import { tacticsFlags, tacticsReportArgs } from '../../tools/compareFlags';
import {
  buildHeadlessConfig,
  headlessParty,
  parseSimArgs,
  parseTalents,
  setupTalents,
} from '../../tools/headless';

describe('headless --talents (ETH-088)', () => {
  it('parses none, default, default:N, explicit builds, and semicolon multi-slot lists', () => {
    expect(parseTalents(undefined)).toBeNull();
    expect(parseTalents('none')).toEqual([{ kind: 'none' }]);
    expect(parseTalents('default')).toEqual([{ kind: 'default', level: MASTERY_TALENT_CAP }]);
    expect(parseTalents('default:15')).toEqual([{ kind: 'default', level: 15 }]);
    expect(parseTalents('default:50')).toEqual([{ kind: 'default', level: 50 }]);
    expect(
      parseTalents(`${TALENT_VANGUARD_IRON_SKIN.id}:2,vanguard_steadfast`),
    ).toEqual([
      {
        kind: 'explicit',
        ranks: {
          [TALENT_VANGUARD_IRON_SKIN.id]: 2,
          [TALENT_VANGUARD_STEADFAST.id]: 1,
        },
      },
    ]);
    expect(parseTalents('none;default:10;vanguard_iron_skin:3')).toEqual([
      { kind: 'none' },
      { kind: 'default', level: 10 },
      { kind: 'explicit', ranks: { [TALENT_VANGUARD_IRON_SKIN.id]: 3 } },
    ]);
  });

  it('rejects malformed --talents specs with readable errors', () => {
    expect(() => parseTalents('')).toThrow(/must not be empty/);
    expect(() => parseTalents('none;;default')).toThrow(/empty ;-separated/);
    expect(() => parseTalents('none;none;none;none;none')).toThrow(/at most 4/);
    expect(() => parseTalents('default:-1')).toThrow(/whole number >= 0/);
    expect(() => parseTalents('default:1.5')).toThrow(/whole number >= 0/);
    expect(() => parseTalents('default:abc')).toThrow(/whole number >= 0/);
    expect(() => parseTalents('nonexistent_talent')).toThrow(/not a known talent/);
    expect(() => parseTalents('vanguard_iron_skin:9')).toThrow(/rank must be 1 to 3/);
    expect(() => parseTalents('vanguard_iron_skin,vanguard_iron_skin')).toThrow(/more than once/);
  });

  it('leaves AdventurerConfig untouched when omitted and populates talents/overflow cleanly when set', () => {
    const baseParty = headlessParty(2);
    const untouched = setupTalents(baseParty, {});
    expect(untouched.every((m) => m.talents === undefined && m.masteryOverflow === undefined)).toBe(true);

    const cfgNone = buildHeadlessConfig({ party: headlessParty(1) }, 1);
    expect(cfgNone.party[0]?.talents).toBeUndefined();
    expect(cfgNone.party[0]?.masteryOverflow).toBeUndefined();

    const cfg40 = buildHeadlessConfig({ party: headlessParty(1), talents: 'default:40' }, 1);
    expect(cfg40.party[0]?.talents).toEqual(defaultTalentBuild('class.vanguard', 40));
    expect(cfg40.party[0]?.masteryOverflow).toBeUndefined();

    const cfg50 = buildHeadlessConfig({ party: headlessParty(1), talents: 'default:50' }, 1);
    expect(cfg50.party[0]?.talents).toEqual(defaultTalentBuild('class.vanguard', 40));
    expect(cfg50.party[0]?.masteryOverflow).toBe(10);

    const multi = setupTalents(baseParty, { talents: 'none;vanguard_iron_skin:2' });
    expect(multi[0]?.talents).toBeUndefined();
    expect(multi[1]?.talents).toEqual({ [TALENT_VANGUARD_IRON_SKIN.id]: 2 });

    expect(() => setupTalents(baseParty, { talents: 'none;default;default:5' })).toThrow(/must have 3 members, not 2/);
    expect(() =>
      setupTalents(headlessParty(1), { talents: TALENT_VANGUARD_SHIELD_SLAM.id }),
    ).toThrow(/Brannoc's talents can't be played/);
  });

  it('enforces party-size, --party-sweep, and --tactics-sweep CLI combinations cleanly', () => {
    expect(() => parseSimArgs(['--party', '2', '--talents', 'none;default;default'])).toThrow(/names 3 builds/);
    expect(() => parseSimArgs(['--party-sweep', '--talents', 'none;default'])).toThrow(/--party-sweep/);

    const sweepSingle = parseSimArgs(['--party-sweep', '--talents', 'default:40']);
    expect(sweepSingle.talents).toBe('default:40');

    const tacticsWithTalents = parseSimArgs(['--tactics-sweep', '--talents', 'default:40']);
    expect(tacticsWithTalents.tacticsSweep).toBe(true);
    expect(tacticsWithTalents.talents).toBe('default:40');
  });

  it('forwards --talents through compareFlags helpers', () => {
    const base = { from: 1, seeds: 5, cap: 500, party: 1 };
    expect(tacticsFlags({ ...base, talents: 'default:40' })).toEqual([['--talents', 'default:40']]);
    expect(tacticsFlags(base)).toEqual([]);
    expect(tacticsReportArgs({ ...base, talents: 'default:40' })).toEqual({ talents: 'default:40' });
    expect(tacticsReportArgs(base)).toEqual({});
  });
});
