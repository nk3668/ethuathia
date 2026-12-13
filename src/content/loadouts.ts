/**
 * Shipped starter tactics loadouts (ETH-164, CLAUDE.md §5.2): named party formations the player
 * can apply right from the first run. Each holds the party's stance and formation plus up to
 * `MAX_LOADOUT_SLOTS` per-slot builds (`role`, `range`, `focus`, `habits`).
 *
 * Every shipped loadout uses only starter tactics (never locked behind a Library upgrade) and at
 * most `SHIPPED_LOADOUT_MAX_HABITS` habit per slot (`BASE_HABIT_SLOTS = 1`), enforced at content
 * load time by `checkLoadouts`.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind, ContentRef } from './kind';
import { defShape, idSchema } from './schema';
import {
  DEFAULT_FORMATION,
  DEFAULT_STANCE,
  FOCUS_WEAKEST,
  picksProblems,
  picksRefs,
  picksSchema,
  RANGE_BACK_LINE,
  RANGE_FRONT_LINE,
  ROLE_DAMAGE,
  ROLE_HEALER,
  TACTICS,
} from './tactics';
import type { AdventurerPicks, TacticAxis } from './tactics';
import { HABIT_QUICK_TO_QUAFF, HABIT_SPARING_WITH_POTIONS, HABIT_TREASURE_HUNTER } from './tacticsHabits';
import { FOCUS_CASTERS, FOCUS_NEAREST, FOCUS_PROTECT_ALLIES, ROLE_TANK } from './tacticsRoles';
import { UPGRADES } from './upgrades';
import type { UpgradeNodeDef } from './upgrades';

/** Most party slots a shipped loadout defines (`MAX_PARTY_SIZE` in meta checks alignment). */
export const MAX_LOADOUT_SLOTS = 4;

/** Habit cap enforced on shipped loadouts so every option fits on run 1 (`BASE_HABIT_SLOTS`). */
export const SHIPPED_LOADOUT_MAX_HABITS = 1;

export interface LoadoutDef extends Def {
  readonly stance: string;
  readonly formation: string;
  readonly slots: readonly AdventurerPicks[];
}

export const LOADOUTS = new Registry<LoadoutDef>('loadout');

/** Shared tooltip and Codex help copy for loadouts and builds (ETH-164). */
export const LOADOUT_HELP = {
  party: {
    name: 'Party loadouts',
    about:
      'Applies a saved or starter party setup: stance, formation and one adventurer build per slot. ' +
      'Options still locked in the Library or past your habit slots are skipped cleanly and listed for you.',
  },
  build: {
    name: 'Adventurer builds',
    about:
      'Stores one adventurer’s role, range, focus, habits and talent choices once Training Grounds is owned. ' +
      'Update Build in Prepare replaces a named build after confirmation. Party loadouts can link to it or keep their own copy.',
  },
  linked: {
    name: 'Linked build',
    about:
      'This slot is linked to a saved adventurer build. Saving a party loadout keeps the link. ' +
      'Editing tactics or talents makes the slot custom. Deleting a linked build leaves an embedded copy inside any ' +
      'party loadout that used it.',
  },
  codex:
    'Starter loadouts use only tactics unlocked from run 1 so any fresh company can apply them. You can also save, ' +
    'rename and delete your own party loadouts and per-adventurer builds (which link cleanly to party loadouts or ' +
    'stay embedded, with talent choices once Training Grounds is owned). Locked or over-limit options are skipped on apply ' +
    'and named clearly.',
} as const satisfies Record<string, string | { readonly name: string; readonly about: string }>;

const loadoutSchema = z.strictObject({
  ...defShape('loadout'),
  stance: idSchema('tactic'),
  formation: idSchema('tactic'),
  slots: z.array(picksSchema).min(1, 'must define at least 1 slot').max(MAX_LOADOUT_SLOTS, `at most ${MAX_LOADOUT_SLOTS} slots`),
});

function loadoutRefs(def: LoadoutDef): ContentRef[] {
  return [
    { path: 'stance', kind: 'tactic', id: def.stance },
    { path: 'formation', kind: 'tactic', id: def.formation },
    ...def.slots.flatMap((slot, i) => picksRefs(`slots[${i}]`, slot)),
  ];
}

function axisProblem(defId: string, path: string, expectedAxis: TacticAxis, tacticId: string, locked: ReadonlySet<string>): string | null {
  if (!TACTICS.has(tacticId)) return `loadout "${defId}": ${path}: unknown ${expectedAxis} tactic "${tacticId}"`;
  const tactic = TACTICS.get(tacticId);
  if (tactic.axis !== expectedAxis) {
    return `loadout "${defId}": ${path}: "${tacticId}" is a ${tactic.axis} tactic, not a ${expectedAxis} tactic`;
  }
  if (locked.has(tacticId)) {
    return `loadout "${defId}": ${path}: uses Library-locked tactic "${tacticId}" (shipped loadouts must use starter tactics only)`;
  }
  return null;
}

/**
 * Checks that every shipped loadout uses valid stance/formation/slot tactics, at most
 * `SHIPPED_LOADOUT_MAX_HABITS` per slot, and only starter tactics not locked by `upgrades`.
 */
export function checkLoadouts(defs: readonly LoadoutDef[], upgrades: readonly UpgradeNodeDef[] = UPGRADES.all()): string[] {
  const locked = new Set<string>();
  for (const node of upgrades) {
    for (const grant of node.grants) {
      if (grant.kind === 'unlock' && grant.id.startsWith('tactic.')) locked.add(grant.id);
    }
  }

  const problems: string[] = [];
  for (const def of defs) {
    const stanceErr = axisProblem(def.id, 'stance', 'stance', def.stance, locked);
    if (stanceErr !== null) problems.push(stanceErr);
    const formationErr = axisProblem(def.id, 'formation', 'formation', def.formation, locked);
    if (formationErr !== null) problems.push(formationErr);

    def.slots.forEach((slot, i) => {
      for (const p of picksProblems(slot, undefined, SHIPPED_LOADOUT_MAX_HABITS)) {
        problems.push(`loadout "${def.id}": slots[${i}]: ${p}`);
      }
      for (const id of [slot.role, slot.range, slot.focus, ...slot.habits]) {
        if (locked.has(id)) {
          problems.push(`loadout "${def.id}": slots[${i}]: uses Library-locked tactic "${id}" (shipped loadouts must use starter tactics only)`);
        }
      }
    });
  }
  return problems;
}

export const LOADOUT_KIND: ContentKind<LoadoutDef> = {
  registry: LOADOUTS,
  schema: loadoutSchema,
  refs: loadoutRefs,
  check: checkLoadouts,
};

/** Registers a shipped loadout definition and returns it. */
export function defineLoadout(def: LoadoutDef): LoadoutDef {
  return LOADOUTS.register(def);
}

// --- Shipped starter loadouts ----------------------------------------------------------------

export const LOADOUT_CAREFUL = defineLoadout({
  id: 'loadout.careful',
  name: 'Careful',
  description:
    'Keeps the party guarded: shields step ahead to intercept, casters mend early at 60% HP, and everyone keeps a healing flask ready.',
  tags: ['starter', 'defensive'],
  stance: DEFAULT_STANCE,
  formation: DEFAULT_FORMATION,
  slots: [
    { role: ROLE_TANK.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_PROTECT_ALLIES.id, habits: [HABIT_QUICK_TO_QUAFF.id] },
    { role: ROLE_HEALER.id, range: RANGE_BACK_LINE.id, focus: FOCUS_CASTERS.id, habits: [HABIT_QUICK_TO_QUAFF.id] },
    { role: ROLE_DAMAGE.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_PROTECT_ALLIES.id, habits: [HABIT_QUICK_TO_QUAFF.id] },
    { role: ROLE_HEALER.id, range: RANGE_BACK_LINE.id, focus: FOCUS_WEAKEST.id, habits: [HABIT_QUICK_TO_QUAFF.id] },
  ],
});

export const LOADOUT_BOLD = defineLoadout({
  id: 'loadout.bold',
  name: 'Bold',
  description:
    'Fights to finish foes fast: two damage dealers burst down weak and casting foes behind a tank, and everyone saves healing potions until HP drops critical.',
  tags: ['starter', 'aggressive'],
  stance: DEFAULT_STANCE,
  formation: DEFAULT_FORMATION,
  slots: [
    { role: ROLE_DAMAGE.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_WEAKEST.id, habits: [HABIT_SPARING_WITH_POTIONS.id] },
    { role: ROLE_DAMAGE.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_CASTERS.id, habits: [HABIT_SPARING_WITH_POTIONS.id] },
    { role: ROLE_TANK.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_PROTECT_ALLIES.id, habits: [HABIT_SPARING_WITH_POTIONS.id] },
    { role: ROLE_HEALER.id, range: RANGE_BACK_LINE.id, focus: FOCUS_CASTERS.id, habits: [HABIT_SPARING_WITH_POTIONS.id] },
  ],
});

export const LOADOUT_GREEDY = defineLoadout({
  id: 'loadout.greedy',
  name: 'Greedy',
  description:
    'Detours for every item in sight with Treasure hunter on every adventurer, covered by a steady tank and healer.',
  tags: ['starter', 'loot'],
  stance: DEFAULT_STANCE,
  formation: DEFAULT_FORMATION,
  slots: [
    { role: ROLE_TANK.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_WEAKEST.id, habits: [HABIT_TREASURE_HUNTER.id] },
    { role: ROLE_DAMAGE.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_WEAKEST.id, habits: [HABIT_TREASURE_HUNTER.id] },
    { role: ROLE_HEALER.id, range: RANGE_BACK_LINE.id, focus: FOCUS_CASTERS.id, habits: [HABIT_TREASURE_HUNTER.id] },
    { role: ROLE_DAMAGE.id, range: RANGE_BACK_LINE.id, focus: FOCUS_NEAREST.id, habits: [HABIT_TREASURE_HUNTER.id] },
  ],
});
