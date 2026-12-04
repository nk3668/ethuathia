import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMATION,
  DEFAULT_STANCE,
  FOCUS_CASTERS,
  FOCUS_PROTECT_ALLIES,
  FOCUS_WEAKEST,
  FORMATION_LOOSE,
  HABIT_CURIOUS,
  HABIT_FINISHER,
  HABIT_QUICK_TO_QUAFF,
  HABIT_SPARING_WITH_POTIONS,
  HABIT_TREASURE_HUNTER,
  LOADOUT_CAREFUL,
  MAX_LOADOUT_SLOTS,
  RANGE_BACK_LINE,
  RANGE_FRONT_LINE,
  ROLE_DAMAGE,
  ROLE_HEALER,
  ROLE_SCOUT,
  ROLE_TANK,
  SHIPPED_LOADOUT_MAX_HABITS,
  STANCE_CAUTIOUS,
  UPGRADE_FIELD_HABITS,
  UPGRADE_RETREAT_SIGNALS,
  UPGRADE_SHOCK_DOCTRINE,
  UPGRADE_WARDENS_COMPENDIUM,
} from '../../src/content';
import { assertPlainData } from '../../src/core';
import {
  applyAdventurerBuild,
  applyPartyLoadout,
  BASE_HABIT_SLOTS,
  checkProfile,
  decodeSave,
  deleteAdventurerBuild,
  deletePartyLoadout,
  encodeSave,
  formatSkippedOptions,
  MAX_PARTY_SIZE,
  mergeAppliedSlotPicks,
  newProfile,
  partyLoadoutById,
  renameAdventurerBuild,
  renamePartyLoadout,
  resolvePartyLoadoutSlot,
  SAVE_FORMAT,
  savedAdventurerBuilds,
  savedPartyLoadouts,
  saveAdventurerBuild,
  savePartyLoadout,
} from '../../src/meta';
import type { PartyLoadoutRecord, Profile } from '../../src/meta';

describe('loadouts constants and profile schema', () => {
  it('keeps content loadout limits aligned with meta party and starter habit limits', () => {
    expect(MAX_LOADOUT_SLOTS).toBe(MAX_PARTY_SIZE);
    expect(SHIPPED_LOADOUT_MAX_HABITS).toBe(BASE_HABIT_SLOTS);
  });

  it('saves, renames, resolves and deletes adventurer builds and party loadouts cleanly', () => {
    let profile = newProfile();

    const firstBuild = saveAdventurerBuild(profile, {
      name: '  Front   Shield  ',
      role: ROLE_TANK.id,
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_PROTECT_ALLIES.id,
      habits: [HABIT_QUICK_TO_QUAFF.id],
      classId: 'class.vanguard',
    });
    profile = firstBuild.profile;
    expect(firstBuild.record.id).toBe('build.1');
    expect(firstBuild.record.name).toBe('Front Shield');
    expect(firstBuild.record.talents).toEqual({});

    const withTalents = saveAdventurerBuild(profile, {
      name: 'Back Mend',
      role: ROLE_HEALER.id,
      range: RANGE_BACK_LINE.id,
      focus: FOCUS_CASTERS.id,
      habits: [HABIT_QUICK_TO_QUAFF.id],
      talents: { 'talent.lorekeeper.grace': 3 },
      classId: 'class.lorekeeper',
    });
    profile = withTalents.profile;
    expect(withTalents.record.id).toBe('build.2');
    expect(withTalents.record.talents).toEqual({ 'talent.lorekeeper.grace': 3 });

    profile = renameAdventurerBuild(profile, firstBuild.record.id, 'Iron Wall');
    expect(savedAdventurerBuilds(profile).map((b) => b.name)).toEqual(['Iron Wall', 'Back Mend']);

    const savedParty = savePartyLoadout(profile, {
      name: 'Mixed Squad',
      stance: DEFAULT_STANCE,
      formation: DEFAULT_FORMATION,
      slots: [
        { kind: 'ref', buildId: firstBuild.record.id },
        {
          kind: 'inline',
          build: {
            role: ROLE_DAMAGE.id,
            range: RANGE_FRONT_LINE.id,
            focus: FOCUS_WEAKEST.id,
            habits: [HABIT_TREASURE_HUNTER.id],
            talents: {},
          },
        },
      ],
    });
    profile = savedParty.profile;
    expect(savedParty.record.id).toBe('party_loadout.1');
    const [slot0, slot1] = savedParty.record.slots;
    expect(slot0).toBeDefined();
    expect(slot1).toBeDefined();
    if (slot0 === undefined || slot1 === undefined) throw new Error('expected two saved slots');
    expect(resolvePartyLoadoutSlot(profile, slot0)?.role).toBe(ROLE_TANK.id);
    expect(resolvePartyLoadoutSlot(profile, slot1)?.role).toBe(ROLE_DAMAGE.id);

    // Deleting a referenced build converts linked slots in party loadouts into inline copies.
    profile = deleteAdventurerBuild(profile, firstBuild.record.id);
    expect(savedAdventurerBuilds(profile).map((b) => b.id)).toEqual([withTalents.record.id]);
    const afterInline = partyLoadoutById(profile, savedParty.record.id) as PartyLoadoutRecord;
    expect(afterInline.slots[0]).toEqual({
      kind: 'inline',
      build: {
        role: ROLE_TANK.id,
        range: RANGE_FRONT_LINE.id,
        focus: FOCUS_PROTECT_ALLIES.id,
        habits: [HABIT_QUICK_TO_QUAFF.id],
        talents: {},
        classId: 'class.vanguard',
      },
    });
    expect(checkProfile(profile)).toEqual([]);

    profile = renamePartyLoadout(profile, savedParty.record.id, 'Renamed Squad');
    expect(savedPartyLoadouts(profile).map((p) => p.name)).toEqual(['Renamed Squad']);
    profile = deletePartyLoadout(profile, savedParty.record.id);
    expect(savedPartyLoadouts(profile)).toEqual([]);
    assertPlainData(profile);
    expect(checkProfile(profile)).toEqual([]);
  });

  it('rejects dangling build refs and invalid names, and validates schema integrity', () => {
    const p = newProfile();
    expect(() =>
      savePartyLoadout(p, {
        name: 'Broken Ref',
        stance: DEFAULT_STANCE,
        formation: DEFAULT_FORMATION,
        slots: [{ kind: 'ref', buildId: 'build.99' }],
      }),
    ).toThrow(/Unknown saved adventurer build/);
    expect(() =>
      saveAdventurerBuild(p, {
        name: '   ',
        role: ROLE_TANK.id,
        range: RANGE_FRONT_LINE.id,
        focus: FOCUS_WEAKEST.id,
        habits: [],
      }),
    ).toThrow(/must not be empty/);

    const badProfile: Profile = {
      ...p,
      loadouts: {
        nextPartyId: 2,
        nextBuildId: 1,
        builds: {},
        party: {
          'party_loadout.1': {
            id: 'party_loadout.1',
            name: 'Orphan',
            stance: DEFAULT_STANCE,
            formation: DEFAULT_FORMATION,
            slots: [{ kind: 'ref', buildId: 'build.1' }],
          },
        },
      },
    };
    expect(checkProfile(badProfile).some((msg) => msg.includes('unknown adventurer build "build.1"'))).toBe(true);
  });
});

describe('save migration and persistence', () => {
  it('migrates pre-ETH-164 saves missing the loadouts slice cleanly', () => {
    const base = newProfile();
    const raw = JSON.parse(encodeSave(base, 123)) as {
      format: string;
      version: number;
      savedAt: number;
      slices: Record<string, unknown>;
    };
    delete raw.slices.loadouts;
    const decoded = decodeSave(JSON.stringify(raw));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.profile.loadouts).toEqual(newProfile().loadouts);
    expect(decoded.notes.some((n) => n.includes('"loadouts" was not in the save'))).toBe(true);
    expect(checkProfile(decoded.profile)).toEqual([]);
  });

  it('round-trips saved builds (including talents) and ref/inline party loadouts through encodeSave/decodeSave', () => {
    let profile = newProfile();
    const build = saveAdventurerBuild(profile, {
      name: 'Shield Wall',
      role: ROLE_TANK.id,
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_PROTECT_ALLIES.id,
      habits: [HABIT_QUICK_TO_QUAFF.id],
      talents: { 'talent.vanguard.bastion': 2 },
      classId: 'class.vanguard',
    });
    profile = build.profile;
    profile = savePartyLoadout(profile, {
      name: 'Company Alpha',
      stance: DEFAULT_STANCE,
      formation: DEFAULT_FORMATION,
      slots: [
        { kind: 'ref', buildId: build.record.id },
        {
          kind: 'inline',
          build: {
            role: ROLE_HEALER.id,
            range: RANGE_BACK_LINE.id,
            focus: FOCUS_CASTERS.id,
            habits: [HABIT_SPARING_WITH_POTIONS.id],
            talents: {},
          },
        },
      ],
    }).profile;

    const encoded = encodeSave(profile, 500);
    const parsed = JSON.parse(encoded) as { format: string; slices: Record<string, unknown> };
    expect(parsed.format).toBe(SAVE_FORMAT);
    expect(parsed.slices.loadouts).toMatchObject({ version: 1 });

    const decoded = decodeSave(encoded);
    expect(decoded).toEqual({ ok: true, profile, savedAt: 500, notes: [] });
  });
});

describe('applying loadouts and reporting skipped options', () => {
  it('skips locked tactics and over-slot or exclusive habits, naming each option and why', () => {
    const starter = newProfile();
    const res = applyAdventurerBuild(starter, {
      role: ROLE_SCOUT.id, // Library-locked (Scout Manuals)
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_WEAKEST.id,
      habits: [
        HABIT_FINISHER.id, // Library-locked (Shock Doctrine)
        HABIT_QUICK_TO_QUAFF.id, // Kept (slot 1/1)
        HABIT_SPARING_WITH_POTIONS.id, // Exclusive with Quick to quaff
        HABIT_TREASURE_HUNTER.id, // Over 1-slot limit
      ],
    });
    expect(res.picks).toEqual({
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_WEAKEST.id,
      habits: [HABIT_QUICK_TO_QUAFF.id],
    });
    expect(res.skipped.map((s) => ({ id: s.id, reason: s.reason, node: s.unlockedBy?.node }))).toEqual([
      { id: ROLE_SCOUT.id, reason: 'locked', node: 'Scout Manuals' },
      { id: HABIT_FINISHER.id, reason: 'locked', node: 'Shock Doctrine' },
      { id: HABIT_SPARING_WITH_POTIONS.id, reason: 'exclusive', node: undefined },
      { id: HABIT_TREASURE_HUNTER.id, reason: 'overSlots', node: undefined },
    ]);
    const text = formatSkippedOptions(res.skipped);
    expect(text).toContain('Scout (locked: Scout Manuals)');
    expect(text).toContain('Finisher (locked: Shock Doctrine)');
    expect(text).toContain("Sparing with potions (can't pair with Quick to quaff)");
    expect(text).toContain('Treasure hunter (over the 1 habit slot limit)');
  });

  it('keeps extra habits and unlocked stance/formation once upgrades are owned', () => {
    const upgraded: Profile = {
      ...newProfile(),
      upgrades: {
        ...newProfile().upgrades,
        owned: [UPGRADE_RETREAT_SIGNALS.id, UPGRADE_FIELD_HABITS.id, UPGRADE_SHOCK_DOCTRINE.id],
      },
    };
    const loadout: PartyLoadoutRecord = {
      id: 'party_loadout.1',
      name: 'Deep Strike',
      stance: STANCE_CAUTIOUS.id,
      formation: FORMATION_LOOSE.id, // still locked (Open Ranks not owned)
      slots: [
        {
          kind: 'inline',
          build: {
            role: ROLE_DAMAGE.id,
            range: RANGE_FRONT_LINE.id,
            focus: FOCUS_WEAKEST.id,
            habits: [HABIT_QUICK_TO_QUAFF.id, HABIT_FINISHER.id, HABIT_CURIOUS.id],
            talents: {},
          },
        },
        {
          kind: 'inline',
          build: {
            role: ROLE_HEALER.id,
            range: RANGE_BACK_LINE.id,
            focus: FOCUS_CASTERS.id,
            habits: [HABIT_TREASURE_HUNTER.id],
            talents: {},
          },
        },
      ],
    };

    const applied = applyPartyLoadout(upgraded, loadout, { activeSlots: [true, false] });
    expect(applied.stance).toBe(STANCE_CAUTIOUS.id);
    expect(applied.formation).toBeUndefined();
    expect(applied.slots[0]?.applied).toBe(true);
    expect(applied.slots[0]?.picks.habits).toEqual([HABIT_QUICK_TO_QUAFF.id, HABIT_FINISHER.id]);
    expect(applied.slots[1]?.applied).toBe(false);
    expect(formatSkippedOptions(applied.skipped, ['Mira', 'Bram'])).toBe(
      `Loose (locked: Open Ranks); Mira: Curious (locked: ${UPGRADE_WARDENS_COMPENDIUM.name})`,
    );
  });

  it('applies shipped Careful loadout cleanly on a brand new profile with zero skipped options', () => {
    const starter = newProfile();
    const applied = applyPartyLoadout(starter, LOADOUT_CAREFUL);
    expect(applied.stance).toBe(DEFAULT_STANCE);
    expect(applied.formation).toBe(DEFAULT_FORMATION);
    expect(applied.skipped).toEqual([]);
    expect(applied.slots).toHaveLength(4);
    expect(applied.slots[0]?.picks).toEqual({
      role: ROLE_TANK.id,
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_PROTECT_ALLIES.id,
      habits: [HABIT_QUICK_TO_QUAFF.id],
    });
  });

  it('preserves existing playable single-axis picks when merging partial applied picks', () => {
    const starter = newProfile();
    const merged = mergeAppliedSlotPicks(
      starter,
      { role: ROLE_TANK.id, range: RANGE_FRONT_LINE.id, habits: [HABIT_TREASURE_HUNTER.id] },
      { range: RANGE_BACK_LINE.id, focus: FOCUS_CASTERS.id, habits: [] },
    );
    expect(merged).toEqual({
      role: ROLE_TANK.id,
      range: RANGE_BACK_LINE.id,
      focus: FOCUS_CASTERS.id,
      habits: [],
    });
  });
});
