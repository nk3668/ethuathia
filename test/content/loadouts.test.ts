import { describe, expect, it } from 'vitest';
import {
  checkLoadouts,
  DEFAULT_FORMATION,
  DEFAULT_STANCE,
  FOCUS_CASTERS,
  FOCUS_WEAKEST,
  FORMATION_LOOSE,
  HABIT_FINISHER,
  HABIT_QUICK_TO_QUAFF,
  HABIT_TREASURE_HUNTER,
  LOADOUT_CAREFUL,
  LOADOUT_BOLD,
  LOADOUT_KIND,
  LOADOUT_GREEDY,
  LOADOUTS,
  RANGE_FRONT_LINE,
  ROLE_DAMAGE,
  ROLE_SCOUT,
  STANCE_CAUTIOUS,
  tacticsOn,
  UPGRADES,
} from '../../src/content';
import type { LoadoutDef } from '../../src/content';

describe('shipped loadouts (ETH-164)', () => {
  it('ships Careful, Bold and Greedy with valid descriptions and zero problems', () => {
    expect(LOADOUTS.all().map((d) => d.id)).toEqual([
      LOADOUT_CAREFUL.id,
      LOADOUT_BOLD.id,
      LOADOUT_GREEDY.id,
    ]);
    for (const def of LOADOUTS.all()) {
      expect(LOADOUT_KIND.schema.safeParse(def).success, def.id).toBe(true);
      expect(def.description.trim().length, def.id).toBeGreaterThan(20);
    }
    expect(checkLoadouts(LOADOUTS.all())).toEqual([]);
  });

  it('uses only starter tactics (none unlocked by any upgrade node)', () => {
    const lockedByUpgrades = new Set(
      UPGRADES.all().flatMap((node) => node.grants.filter((g) => g.kind === 'unlock').map((g) => g.id)),
    );
    for (const def of LOADOUTS.all()) {
      expect(lockedByUpgrades.has(def.stance), `${def.id} stance`).toBe(false);
      expect(lockedByUpgrades.has(def.formation), `${def.id} formation`).toBe(false);
      for (const slot of def.slots) {
        for (const id of [slot.role, slot.range, slot.focus, ...slot.habits]) {
          expect(lockedByUpgrades.has(id), `${def.id} tactic ${id}`).toBe(false);
        }
      }
    }
  });

  it('names no shipped loadout after a stance it does not use (Delver/Plunderer ran Steady)', () => {
    for (const def of LOADOUTS.all()) {
      for (const stance of tacticsOn('stance')) {
        if (stance.id === def.stance) continue;
        expect(def.name.toLowerCase().startsWith(stance.name.toLowerCase()), `${def.id} vs ${stance.id}`).toBe(false);
      }
    }
  });

  it('rejects shipped loadouts that use Library-locked tactics, wrong axes or > 1 habit', () => {
    const withLocked: LoadoutDef = {
      id: 'loadout.bad',
      name: 'Bad',
      description: 'Contains locked options and too many habits.',
      tags: [],
      stance: STANCE_CAUTIOUS.id,
      formation: FORMATION_LOOSE.id,
      slots: [
        {
          role: ROLE_SCOUT.id,
          range: RANGE_FRONT_LINE.id,
          focus: FOCUS_WEAKEST.id,
          habits: [HABIT_QUICK_TO_QUAFF.id, HABIT_TREASURE_HUNTER.id],
        },
        {
          role: ROLE_DAMAGE.id,
          range: RANGE_FRONT_LINE.id,
          focus: FOCUS_CASTERS.id,
          habits: [HABIT_FINISHER.id],
        },
      ],
    };
    const problems = checkLoadouts([withLocked]);
    expect(problems.some((p) => p.includes(STANCE_CAUTIOUS.id))).toBe(true);
    expect(problems.some((p) => p.includes(FORMATION_LOOSE.id))).toBe(true);
    expect(problems.some((p) => p.includes(ROLE_SCOUT.id))).toBe(true);
    expect(problems.some((p) => p.includes('2 habits, but only 1 habit slot'))).toBe(true);
    expect(problems.some((p) => p.includes(HABIT_FINISHER.id))).toBe(true);

    const wrongAxis: LoadoutDef = {
      id: 'loadout.wrong_axis',
      name: 'Wrong Axis',
      description: 'Stance points at formation.',
      tags: [],
      stance: DEFAULT_FORMATION,
      formation: DEFAULT_STANCE,
      slots: [{ role: ROLE_DAMAGE.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_WEAKEST.id, habits: [] }],
    };
    expect(checkLoadouts([wrongAxis])).toEqual([
      `loadout "loadout.wrong_axis": stance: "${DEFAULT_FORMATION}" is a formation tactic, not a stance tactic`,
      `loadout "loadout.wrong_axis": formation: "${DEFAULT_STANCE}" is a stance tactic, not a formation tactic`,
    ]);
  });
});
