import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { checkProfile, decodeSave, decodeSaveWith, defineSlice, encodeSave, newProfile } from '../../src/meta';
import type { Profile, ProfileSliceKey } from '../../src/meta';
import { SLICE_ENTRIES } from '../../src/meta/profile';
import { playRun, richProfile } from './richProfile';

const rich = richProfile();
const fresh = newProfile();
const KEYS = SLICE_ENTRIES.map(([key]) => key);

interface Envelope {
  version: number;
  slices: Record<string, unknown>;
}

/** The rich save with its envelope changed by `change`. */
function changed(change: (envelope: Envelope) => void, profile: Profile = rich): string {
  const envelope = JSON.parse(encodeSave(profile, 9)) as Envelope;
  change(envelope);
  return JSON.stringify(envelope);
}

const entry = (envelope: Envelope, key: string) => envelope.slices[key] as { version: number; data: unknown };

/** Ways one slice can be damaged. */
const DAMAGE: Readonly<Record<string, (envelope: Envelope, key: ProfileSliceKey) => void>> = {
  'fails its schema': (e, key) => void (entry(e, key).data = 'nonsense'),
  'is not a slice entry': (e, key) => void (e.slices[key] = 17),
  'has a bad version': (e, key) => void (entry(e, key).version = 0),
};

function recoveryOf(text: string) {
  const decoded = decodeSave(text);
  if (decoded.ok) throw new Error('the save loaded');
  return { error: decoded.error, recovery: decoded.recovery };
}

describe('the rich profile', () => {
  it('is sound, and differs from a new one in every slice', () => {
    expect(checkProfile(rich)).toEqual([]);
    for (const key of KEYS) expect(rich[key], key).not.toEqual(fresh[key]);
    expect(KEYS).toHaveLength(13);
    expect(decodeSave(encodeSave(rich, 9))).toEqual({ ok: true, profile: rich, savedAt: 9, notes: [] });
  });
});

describe('a save with one damaged slice (ETH-309)', () => {
  describe.each(Object.keys(DAMAGE))('that %s', (how) => {
    it.each(KEYS)('%s: the other twelve can be recovered', (key) => {
      const { error, recovery } = recoveryOf(changed((e) => DAMAGE[how]?.(e, key)));
      expect(error).toContain(`"${key}"`);
      expect(recovery?.damaged).toEqual([key]);
      expect(recovery?.savedAt).toBe(9);
      for (const other of KEYS) {
        if (other !== key) expect(recovery?.profile[other], other).toEqual(rich[other]);
      }
      if (key === 'adventurers') expect(recovery?.profile.adventurers.records).toEqual({});
      else expect(recovery?.profile[key]).toEqual(fresh[key]);
    });
  });

  it.each(KEYS)('%s: the recovered profile plays on, banks a run and saves', (key) => {
    const { recovery } = recoveryOf(changed((e) => void (entry(e, key).data = null)));
    if (!recovery) throw new Error('no recovery');
    const after = playRun(recovery.profile, 7);
    expect(checkProfile(after)).toEqual([]);
    expect(after.history.totals.runs).toBe(recovery.profile.history.totals.runs + 1);
    expect(decodeSave(encodeSave(after, 10))).toMatchObject({ ok: true, profile: after });
  });

  it('counts a failed or missing migration step as damage', () => {
    const slice = (migrations: Record<number, (old: unknown) => unknown>) =>
      defineSlice<number>({ version: 2, schema: z.number(), init: () => 0, migrations });
    const slices = {
      good: slice({ 2: (old) => old }),
      throws: slice({
        2: () => {
          throw new Error('boom');
        },
      }),
      gap: slice({}),
    };
    const text = JSON.stringify({
      format: 'ethuathia.save',
      version: 2,
      savedAt: 1,
      slices: { good: { version: 1, data: 5 }, throws: { version: 1, data: 5 }, gap: { version: 1, data: 5 } },
    });
    expect(decodeSaveWith(text, slices)).toMatchObject({
      ok: false,
      recovery: { damaged: ['throws', 'gap'], profile: { good: 5, throws: 0, gap: 0 } },
    });
  });

  it('gives a roster started fresh no id the run history still names', () => {
    const named = rich.history.recent.flatMap((run) => run.party.map((m) => m.recordId));
    // The first run's survivor takes the slot and goes again (ETH-068).
    expect(named).toContain('adv.1');
    const { recovery } = recoveryOf(changed((e) => void (entry(e, 'adventurers').data = null)));
    expect(recovery?.profile.adventurers.nextId).toBe(2);
  });

  it('issues from 1 again when the history is lost with the roster', () => {
    const { recovery } = recoveryOf(
      changed((e) => {
        entry(e, 'adventurers').data = null;
        entry(e, 'history').data = null;
      }),
    );
    expect(recovery?.damaged).toEqual(['history', 'adventurers']);
    expect(recovery?.profile.adventurers).toEqual(fresh.adventurers);
  });

  it('lets a slice missing from the save start fresh without calling it damaged', () => {
    const { recovery } = recoveryOf(
      changed((e) => {
        delete e.slices.goal;
        entry(e, 'codex').data = null;
      }),
    );
    expect(recovery?.damaged).toEqual(['codex']);
    expect(recovery?.notes).toEqual(['"goal" was not in the save and starts fresh.']);
  });
});

describe('a save that cannot be recovered in part (ETH-309)', () => {
  const none = (text: string, error: RegExp) => {
    const result = recoveryOf(text);
    expect(result.error).toMatch(error);
    expect(result.recovery).toBeUndefined();
  };

  it('is not a save: bad JSON, an empty file, another format, too large', () => {
    none(encodeSave(rich, 9).slice(0, 200), /not valid save text/);
    none('', /not valid save text/);
    none('{"format":"other"}', /not an Ethuathia save/);
    none(`{"x":"${'a'.repeat(17 * 1024 * 1024)}"}`, /too large/);
  });

  it('has a broken envelope: a bad or newer version, no slices, a failed upgrade', () => {
    none(changed((e) => void (e.version = 0)), /no valid version/);
    none(changed((e) => void (e.version = 99)), /newer version/);
    none(changed((e) => void Object.assign(e, { slices: 3 })), /no profile data/);
    const failing = decodeSaveWith(
      changed((e) => void (e.version = 1)),
      Object.fromEntries(SLICE_ENTRIES),
      {
        2: () => {
          throw new Error('boom');
        },
      },
    );
    expect(failing).toEqual({ ok: false, error: 'Upgrading the save format to 2 failed: boom', reason: 'notSave' });
  });

  it.each(KEYS)('has %s from a newer version, even with another slice damaged', (key) => {
    none(changed((e) => void (entry(e, key).version = 99)), /newer version/);
    const other = key === 'currencies' ? 'goal' : 'currencies';
    none(
      changed((e) => {
        entry(e, key).version = 99;
        entry(e, other).data = null;
      }),
      new RegExp(`"${key}" data is from a newer version`),
    );
  });

  it('says what kind of fault it is', () => {
    const reason = (text: string) => {
      const decoded = decodeSave(text);
      return decoded.ok ? null : decoded.reason;
    };
    expect(reason(changed((e) => void (entry(e, 'codex').data = null)))).toBe('damaged');
    expect(reason(changed((e) => KEYS.forEach((key) => void (entry(e, key).data = null))))).toBe('damaged');
    expect(reason(changed((e) => void (entry(e, 'codex').version = 99)))).toBe('newer');
    expect(reason(changed((e) => void (e.version = 99)))).toBe('newer');
    expect(reason('nope')).toBe('notSave');
    expect(reason('{"format":"other"}')).toBe('notSave');
    expect(reason(changed((e) => void (e.version = 0)))).toBe('notSave');
    expect(reason(changed((e) => void Object.assign(e, { slices: 3 })))).toBe('notSave');
  });

  it('has nothing left to read', () => {
    none(changed((e) => KEYS.forEach((key) => void (entry(e, key).data = null))), /currencies/);
    none(changed((e) => void (e.slices = { currencies: 4 })), /currencies/);
  });
});
