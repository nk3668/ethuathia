/**
 * Tactics on the Prepare screen (ETH-196): a slot's own picks and the party's stance and formation
 * reach the run config, stored picks the profile can't play are dropped rather than failing the
 * run, and default choices build the config they always did.
 */
import { describe, expect, it } from 'vitest';
import { defineUpgrade, FORMATION_SPREAD_OUT, FORMATION_STICK_TOGETHER, UPGRADE_SKIRMISH_TREATISE } from '../../src/content';
import { availableTactics, buildRunConfig, defaultRunChoices, isTacticAvailable, newProfile, playablePicks, startRun } from '../../src/meta';
import type { Profile, RunChoices } from '../../src/meta';
import { createRun, snapshot } from '../../src/sim';

// A fixture node that locks Finisher until it is bought (the Library does this for real in ETH-163).
const LOCK_NODE = defineUpgrade({
  id: 'upgrade.test_finisher_lock',
  name: 'Test Finisher Lock',
  description: 'A fixture node.',
  tags: [],
  building: 'building.guild_hall',
  tier: 1,
  column: 0,
  cost: { renown: 1 },
  requires: [],
  grants: [{ kind: 'unlock', id: 'tactic.finisher' }],
});

const own = (profile: Profile, ids: readonly string[], ranks: Record<string, number> = {}): Profile => ({
  ...profile,
  upgrades: { ...profile.upgrades, owned: [...profile.upgrades.owned, ...ids], ranks: { ...profile.upgrades.ranks, ...ranks } },
});
const withParty = (extra: Partial<RunChoices['party']>, tactics?: RunChoices['party']['slots'][number]['tactics']): RunChoices => ({
  ...defaultRunChoices(),
  party: { slots: [{ classId: 'class.vanguard', raceId: 'race.human', ...(tactics === undefined ? {} : { tactics }) }], ...extra },
});

describe('tactics locks', () => {
  it('lock an option some node unlocks until the node is owned', () => {
    expect(isTacticAvailable(newProfile(), 'tactic.finisher')).toBe(false);
    expect(availableTactics(newProfile(), 'habit').map((d) => d.id)).not.toContain('tactic.finisher');
    const owned = own(newProfile(), [LOCK_NODE.id]);
    expect(isTacticAvailable(owned, 'tactic.finisher')).toBe(true);
    expect(isTacticAvailable(newProfile(), 'tactic.steady')).toBe(true);
    expect(isTacticAvailable(newProfile(), 'tactic.no_such_option')).toBe(false);
  });
});

describe('playablePicks', () => {
  const profile = own(newProfile(), ['upgrade.rule_clerk']); // two habit slots

  it('keeps playable picks and drops unknown, wrong-axis and locked ones', () => {
    expect(playablePicks(profile, { role: 'tactic.healer', range: 'tactic.healer', focus: 'tactic.nope' })).toEqual({ role: 'tactic.healer' });
    // Every habit dropped: the class default applies, so habits is left out.
    expect(playablePicks(profile, { habits: ['tactic.finisher'] })).toBeUndefined();
    expect(playablePicks(profile, { role: 'tactic.healer', habits: ['tactic.finisher', 'tactic.nope'] })).toEqual({ role: 'tactic.healer' });
    // An empty list the player chose is kept: no habits at all.
    expect(playablePicks(profile, { habits: [] })).toEqual({ habits: [] });
  });

  it('cuts habits to the slots and drops repeats and exclusive pairs, in pick order', () => {
    const picks = { habits: ['tactic.quick_to_quaff', 'tactic.sparing_with_potions', 'tactic.treasure_hunter', 'tactic.finisher'] };
    expect(playablePicks(profile, picks)).toEqual({ habits: ['tactic.quick_to_quaff', 'tactic.treasure_hunter'] });
    expect(playablePicks(newProfile(), { habits: ['tactic.treasure_hunter', 'tactic.treasure_hunter'] })).toEqual({ habits: ['tactic.treasure_hunter'] });
  });

  it('gives nothing back when nothing is picked', () => {
    expect(playablePicks(profile, undefined)).toBeUndefined();
    expect(playablePicks(profile, {})).toBeUndefined();
  });
});

describe('buildRunConfig with tactics', () => {
  it('builds the same config as before for default choices', () => {
    const config = buildRunConfig(newProfile(), defaultRunChoices(), 9);
    expect(config.tactics).toBeUndefined();
    expect(config.party.every((m) => m.tactics === undefined)).toBe(true);
    const plain = buildRunConfig(newProfile(), withParty({}), 9);
    expect(plain.tactics).toBeUndefined();
    expect(plain.party[0]?.tactics).toBeUndefined();
    expect(JSON.stringify(plain)).toBe(JSON.stringify(buildRunConfig(newProfile(), withParty({}), 9)));
  });

  it('passes a slot’s picks and the party’s stance and formation to the config', () => {
    const profile = own(newProfile(), ['upgrade.rule_clerk', UPGRADE_SKIRMISH_TREATISE.id]);
    const choices = withParty({ stance: 'tactic.steady', formation: 'tactic.stick_together' }, { role: 'tactic.healer', habits: ['tactic.treasure_hunter'] });
    const config = buildRunConfig(profile, choices, 9);
    expect(config.tactics).toEqual({ stance: 'tactic.steady', formation: 'tactic.stick_together' });
    expect(config.party[0]?.tactics).toEqual({ role: 'tactic.healer', habits: ['tactic.treasure_hunter'] });
  });

  it('starts in Spread out if a saved Stick together choice is locked', () => {
    const choices = withParty({ formation: FORMATION_STICK_TOGETHER.id });
    const run = startRun(newProfile(), choices, 9);
    expect(run.config.tactics).toBeUndefined();
    expect(snapshot(createRun(run.config, 9)).party[0]?.tactics?.formation).toBe(FORMATION_SPREAD_OUT.id);
  });

  it('ignores picks the profile can’t play, so a stored choice never fails a run start', () => {
    const choices = withParty({ stance: 'tactic.healer', formation: 'tactic.nope' }, { role: 'tactic.healer', habits: ['tactic.finisher', 'tactic.treasure_hunter'] });
    const config = buildRunConfig(newProfile(), choices, 9);
    expect(config.tactics).toBeUndefined();
    expect(config.party[0]?.tactics).toEqual({ role: 'tactic.healer', habits: ['tactic.treasure_hunter'] });
    expect(() => startRun(newProfile(), choices, 9)).not.toThrow();
  });

  it('applies a slot’s picks only when the slot names a class', () => {
    const choices: RunChoices = { ...defaultRunChoices(), party: { slots: [{ classId: null, raceId: null, tactics: { role: 'tactic.healer' } }] } };
    expect(buildRunConfig(newProfile(), choices, 9).party[0]?.tactics).toBeUndefined();
  });

  it('keeps the slot’s picks over a roster record’s', () => {
    const choices = withParty({}, { role: 'tactic.healer' });
    expect(startRun(newProfile(), choices, 9).config.party[0]?.tactics).toEqual({ role: 'tactic.healer' });
  });
});
