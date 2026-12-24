/**
 * The Prepare screen's starting stats (ETH-397) against real run starts: `startRun` from the same
 * profile and choices, then `createRun` on a generated floor with a different seed.
 */
import { describe, expect, it } from 'vitest';
import { ATTRIBUTE_IDS, CLASSES, MASTERY_TALENT_CAP, OMENS, RACES, rollRecruitBuild, UPGRADES } from '../../src/content';
import { Rng } from '../../src/core';
import { defaultRunChoices, masteryXpForLevel, newProfile, previewParty, startRun } from '../../src/meta';
import type { PreviewStat, Profile, RecruitPick, RunChoices } from '../../src/meta';
import { createRun, getAttributes, statValue } from '../../src/sim';
import type { Entity } from '../../src/sim';

type Values = Record<PreviewStat, number>;

/** What the party starts with for real: each slot's values, from a run started as the app starts one. */
function realStats(profile: Profile, choices: RunChoices, seed: number): Values[] {
  const { config } = startRun(profile, choices, seed);
  const state = createRun(config, seed);
  return state.party.map((id) => {
    const entity = state.entities[id] as Entity;
    const attributes = getAttributes(entity);
    return {
      ...(Object.fromEntries(ATTRIBUTE_IDS.map((a) => [a, attributes[a].value])) as Omit<Values, 'hp' | 'mp'>),
      hp: statValue(state, entity, 'hp'),
      mp: statValue(state, entity, 'mp'),
    };
  });
}

const exact = (values: Values) => Object.fromEntries(Object.entries(values).map(([id, v]) => [id, { min: v, max: v }]));

function choicesFor(slots: readonly RecruitPick[], extra: Partial<RunChoices> = {}): RunChoices {
  return { ...defaultRunChoices(), ...extra, party: { slots } };
}

/** Every upgrade at its top rank, every class deep in Mastery, every Omen and opt-in available. */
function richProfile(): Profile {
  const profile = newProfile();
  const owned = UPGRADES.all().map((n) => n.id);
  const ranks = Object.fromEntries(UPGRADES.all().map((n) => [n.id, n.ranks?.max ?? 1]));
  const classes = Object.fromEntries(CLASSES.all().map((c) => [c.id, { xp: masteryXpForLevel(MASTERY_TALENT_CAP), runs: 5 }]));
  return { ...profile, upgrades: { owned, ranks }, mastery: { classes } };
}

const everything = (): Partial<RunChoices> => ({
  optIns: { enabled: UPGRADES.all().filter((n) => n.optIn === true).map((n) => n.id) },
  omens: { ranks: Object.fromEntries(OMENS.all().map((o) => [o.id, o.ranks.length])) },
});

const talentsFor = (classId: string, seed: number) => rollRecruitBuild(classId, MASTERY_TALENT_CAP, Rng.seeded(seed, 'test'));

describe('previewParty', () => {
  it('matches a real run start for every class and race on a fresh profile, without race or kit left out', () => {
    const profile = newProfile();
    for (const cls of CLASSES.all()) {
      for (const race of RACES.all()) {
        const choices = choicesFor([{ classId: cls.id, raceId: race.id }]);
        // Locked picks count as random, in the preview and the run alike.
        const [preview] = previewParty(profile, choices);
        if (preview?.stats === null || preview?.stats === undefined) continue;
        const real = realStats(profile, choices, 7)[0] as Values;
        for (const id of Object.keys(real) as PreviewStat[]) {
          expect(real[id], `${cls.id} ${race.id} ${id}`).toBeGreaterThanOrEqual(preview.stats[id].min);
          expect(real[id], `${cls.id} ${race.id} ${id}`).toBeLessThanOrEqual(preview.stats[id].max);
        }
      }
    }
  });

  it('matches exactly with gear, Town upgrades, talents, Omens and opt-ins, for every class and race', () => {
    const profile = richProfile();
    const classes = CLASSES.all();
    const races = RACES.all();
    for (let offset = 0; offset < races.length; offset++) {
      for (let at = 0; at < classes.length; at += 4) {
        // Always four chosen heroes: a random teammate's rolled talents could not be counted.
        const slots = [0, 1, 2, 3].map((i) => {
          const cls = classes[(at + i) % classes.length] as (typeof classes)[number];
          const race = races[(i + at + offset) % races.length] as (typeof races)[number];
          return { classId: cls.id, raceId: race.id, talents: talentsFor(cls.id, i + at) };
        });
        const choices = choicesFor(slots, everything());
        const preview = previewParty(profile, choices);
        const real = realStats(profile, choices, 1000 + offset + at);
        slots.forEach((slot, i) => {
          expect(preview[i]?.stats, `${slot.classId} ${slot.raceId}`).toEqual(exact(real[i] as Values));
          expect(preview[i]?.beforeRolledTalents).toBe(false);
        });
      }
    }
  });

  it('counts what the town and the talents add, so it is not the bare class and race', () => {
    const choices = choicesFor([{ classId: 'class.vanguard', raceId: 'race.human' }]);
    const bare = previewParty(newProfile(), choices)[0]?.stats;
    const rich = previewParty(richProfile(), choices)[0]?.stats;
    expect(rich?.hp.min).toBeGreaterThan(bare?.hp.min ?? Infinity);
  });

  it('gives a range over every race that can be rolled for a random race', () => {
    const profile = richProfile();
    const choices = choicesFor([{ classId: 'class.vanguard', raceId: null }], everything());
    const stats = previewParty(profile, choices)[0]?.stats;
    const real = RACES.all().map((race) => realStats(profile, choicesFor([{ classId: 'class.vanguard', raceId: race.id }], everything()), 3)[0] as Values);
    for (const id of Object.keys(real[0] as Values) as PreviewStat[]) {
      const values = real.map((r) => r[id]);
      expect(stats?.[id], id).toEqual({ min: Math.min(...values), max: Math.max(...values) });
    }
  });

  it('gives a range over classes for a random class, and nothing when both are random', () => {
    // Class unlocks but no Mastery, so random recruits roll no talents.
    const profile = { ...richProfile(), mastery: newProfile().mastery };
    const [byRace, random] = [choicesFor([{ classId: null, raceId: 'race.human' }]), choicesFor([])].map((c) => previewParty(profile, c)[0]);
    expect(random?.stats).toBeNull();
    expect(byRace?.stats?.hp.min).toBeLessThan(byRace?.stats?.hp.max ?? 0);
    for (let seed = 1; seed <= 20; seed++) {
      const real = realStats(profile, choicesFor([{ classId: null, raceId: 'race.human' }]), seed)[0] as Values;
      expect(real.hp).toBeGreaterThanOrEqual(byRace?.stats?.hp.min ?? Infinity);
      expect(real.hp).toBeLessThanOrEqual(byRace?.stats?.hp.max ?? 0);
    }
  });

  it('says so when a random recruit rolls talents it cannot count', () => {
    const [preview] = previewParty(richProfile(), choicesFor([{ classId: null, raceId: 'race.human' }]));
    expect(preview?.beforeRolledTalents).toBe(true);
  });

  it('changes nothing in the profile and issues no record', () => {
    const profile = richProfile();
    const before = JSON.stringify(profile);
    previewParty(profile, choicesFor([{ classId: 'class.vanguard', raceId: null }], everything()));
    expect(JSON.stringify(profile)).toBe(before);
  });
});
