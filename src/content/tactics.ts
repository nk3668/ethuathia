/**
 * Tactics (ETH-162, CLAUDE.md §5.2): the named options the player picks and swaps instead of
 * writing behavior rules. Each option sits on one of six axes. The party picks a **stance** and a
 * **formation**; each adventurer picks a **role**, a **range**, a **focus** and some **habits**.
 *
 * An option is content. What it does comes in one of two ways:
 *
 * - **Rule rows** (stance, role and habit options): condition -> rule action rows the sim puts
 *   ahead of the baseline, in the fixed order stance, then habits, then role (`buildTacticRules`,
 *   `src/sim/ai/tactics.ts`). Rows name conditions and rule actions by id, and a row that needs a
 *   kind of help asks for an ability tag (`act.use_ability { tag: 'heal' }`), never for a class, a
 *   spell or an item.
 * - **Parameters** (range, focus and formation options): fixed numbers or words that rule actions
 *   read from `AiCtx` (an engagement distance, a target preference, a leash). The player picks the
 *   option; the numbers are never set by hand.
 *
 * An option with neither is neutral: it changes nothing, so the baseline plays as it always has.
 * The starter defaults below are all neutral, which is why a run with default picks is identical
 * to one with tactics off. Roles, ranges, focuses, habits, stances and formations arrive with
 * ETH-193, ETH-194, ETH-071 and ETH-151; this file ships a small set that exercises every axis.
 *
 * `requires` (class-only options) and `favors` (a small bonus for a good fit) are read through
 * `tacticFit.ts` (ETH-038). An option that names no class and that no talent grants is for everyone.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind, ContentRef } from './kind';
import { DAMAGE_GEAR_WEIGHTS, gearWeightProblems, HEALER_GEAR_WEIGHTS, ROLE_WEIGHED_STATS } from './gearWeights';
import type { GearWeights } from './gearWeights';
import {
  LOOSE_CLOSE,
  LOOSE_LEASH,
  RALLY_GIVE_UP_TURNS,
  RALLY_RADIUS,
  RALLY_STANDOFF,
  SPREAD_OUT_CLOSE,
  SPREAD_OUT_LEASH,
  STICK_TOGETHER_CLOSE,
  STICK_TOGETHER_LEASH,
} from './formations';
import { modifierSchema } from './bundles';
import type { Modifier } from './bundles';
import { defShape, idSchema } from './schema';

/** The six axes, in the order the panel lists them. */
export const TACTIC_AXES = ['stance', 'formation', 'role', 'range', 'focus', 'habit'] as const;
export type TacticAxis = (typeof TACTIC_AXES)[number];

/** The axes the party picks on (one pick each), and the ones each adventurer picks on. */
export const PARTY_AXES = ['stance', 'formation'] as const;
export const ADVENTURER_AXES = ['role', 'range', 'focus', 'habit'] as const;

/** Axes whose options contribute rule rows, and axes whose options carry parameters. */
export const ROW_AXES: readonly TacticAxis[] = ['stance', 'role', 'habit'];
export const PARAM_AXES: readonly TacticAxis[] = ['formation', 'range', 'focus'];

/** One rule row of an option: when `condition` holds and `action` can be done, do it. */
export interface TacticRow {
  readonly condition: { readonly id: string; readonly params?: unknown };
  readonly action: { readonly id: string; readonly params?: unknown };
}

/** Who may take an option (ETH-038): only an adventurer of one of these classes. */
export interface TacticFit {
  /** Class ids. */
  readonly classes?: readonly string[];
}

/** Who gets a bonus for taking an option (ETH-038), and what they get. */
export interface TacticFavors {
  /** Class ids. */
  readonly classes: readonly string[];
  /** Flat stat modifiers (`add` only) while the option is picked, small. The tooltip shows them as "Good fit: +1 accuracy". */
  readonly bonus: readonly Modifier[];
}

/** The most good-fit modifiers one option may carry, and the largest one's size (a flat `add`). */
export const MAX_FIT_BONUS_MODIFIERS = 2;
export const MAX_FIT_BONUS_VALUE = 3;

/** The target preferences a focus option can have. */
export const FOCUS_PREFERENCES = ['weakest', 'strongest', 'nearest', 'casters', 'melee', 'ranged', 'protect'] as const;
export type FocusPreference = (typeof FOCUS_PREFERENCES)[number];

/**
 * How a focus reads in the trace (ETH-193): its name, and what it looked for when nothing matched
 * ("Casters: no caster next to me, striking the weakest"). Weakest, Strongest and Nearest always
 * have a target, so they have no `none`.
 */
export const FOCUS_INFO: Readonly<Record<FocusPreference, { readonly label: string; readonly none?: string }>> = {
  weakest: { label: 'Weakest' },
  strongest: { label: 'Strongest' },
  nearest: { label: 'Nearest' },
  casters: { label: 'Casters', none: 'no caster' },
  melee: { label: 'Melee', none: 'no melee foe' },
  ranged: { label: 'Ranged', none: 'no ranged foe' },
  protect: { label: 'Protect allies', none: 'no foe is hitting an ally' },
};

/**
 * An option's parameters. The keys depend on the axis: formation `{ leash, close, rally? }` (tiles the party
 * may drift apart, the distance a straggler walks back to, and `rally: 1` to gather before a boss or a tier 2+ elite), range `{ engage }` (preferred
 * distance to an enemy in tiles, 1 is adjacent) and focus `{ prefer }` (`FOCUS_PREFERENCES`).
 */
export type TacticParams = Readonly<Record<string, number | string>>;

export interface TacticDef extends Def {
  readonly axis: TacticAxis;
  /** Rule rows, for stance, role and habit options. Leave out (or empty) for a neutral option. */
  readonly rows?: readonly TacticRow[];
  /** Parameters, for formation, range and focus options. */
  readonly params?: TacticParams;
  /** Habit options only: habits that can't be picked together with this one. Must be mutual. */
  readonly exclusiveWith?: readonly string[];
  /** Who may take it: a class-only option (ETH-038). A talent that grants the option gates it too (`tacticFit.ts`). */
  readonly requires?: TacticFit;
  /** Who gets a bonus for taking it (ETH-038). */
  readonly favors?: readonly TacticFavors[];
  /** Role options only: stat weights that override `BASE_GEAR_WEIGHTS` when the adventurer weighs gear with a tradeoff (ETH-211). */
  readonly gearWeights?: GearWeights;
}

export const TACTICS = new Registry<TacticDef>('tactic');

/** The baseline's own party leash and close distance (PARTY_LEASH, PARTY_CLOSE in the sim, checked by checkGame): what the default formation must say. */
export const NEUTRAL_LEASH = SPREAD_OUT_LEASH;
export const NEUTRAL_CLOSE = SPREAD_OUT_CLOSE;

const ruleRef = (prefix: string) => z.strictObject({ id: idSchema(prefix), params: z.unknown().optional() });
const rowSchema = z.strictObject({ condition: ruleRef('cond'), action: ruleRef('act') });
const fitSchema = z.strictObject({ classes: z.array(idSchema('class')).min(1).optional() });
const favorsSchema = z.strictObject({
  classes: z.array(idSchema('class')).min(1),
  bonus: z.array(modifierSchema).min(1).max(MAX_FIT_BONUS_MODIFIERS),
});
const paramValue = z.union([z.number(), z.string()]);

/**
 * The optional keys a habit may carry (ETH-194), each a whole number within `[min, max]`. A habit
 * with `healBelow` replaces the baseline's 35% for quaffing healing (Quick to quaff 60, Sparing 20).
 * `identifyGearOnly` (1) makes the baseline read Scrolls of Identify on gear only (Gear first, ETH-155).
 * `stealthBonus` adds that many points of stealth for waking sleepers, and makes the adventurer's routes skirt them (Light-footed, ETH-097).
 */
export const HABIT_PARAM_LIMITS = { healBelow: { min: 1, max: 99 }, identifyGearOnly: { min: 1, max: 1 }, stealthBonus: { min: 1, max: 95 } } as const;

/** Why `params` are wrong for a habit option, as problem lines. */
export function habitParamProblems(params: TacticParams | undefined): string[] {
  const problems: string[] = [];
  for (const [key, value] of Object.entries(params ?? {})) {
    const limit = (HABIT_PARAM_LIMITS as Record<string, { min: number; max: number } | undefined>)[key];
    if (limit === undefined) problems.push(`params.${key} is not a habit parameter`);
    else if (typeof value !== 'number' || !Number.isInteger(value) || value < limit.min || value > limit.max) {
      problems.push(`params.${key} must be a whole number from ${limit.min} to ${limit.max}`);
    }
  }
  return problems;
}

// --- Stance parameters (ETH-071) --------------------------------------------------------------

/**
 * The optional keys a stance option may carry, each a whole number within `[min, max]`. A stance
 * without a key plays the baseline's own constant for it, so Steady (no params) is the baseline.
 * `fleeBelow` / `fleeRelease`: HP percent to start / stop fleeing. `pickupDetour`: tiles walked for
 * an item. `floorCapPercent`: share of the per-floor turn cap. `leashPercent`: share of the formation's leash and close
 * the stance allows (ETH-151). `avoidCache` (1 or 0): steers around the room of a guarded cache it has seen (ETH-045).
 * `lootFirst` (1 or 0): picks up wanted loot within its pickup detour before its stairs rows head down (ETH-389).
 */
export const STANCE_PARAM_LIMITS = {
  fleeBelow: { min: 1, max: 99 },
  fleeRelease: { min: 1, max: 99 },
  pickupDetour: { min: 0, max: 200 },
  floorCapPercent: { min: 50, max: 400 },
  leashPercent: { min: 25, max: 400 },
  avoidCache: { min: 0, max: 1 },
  lootFirst: { min: 0, max: 1 },
} as const;
export type StanceParamKey = keyof typeof STANCE_PARAM_LIMITS;

/** Why `params` are wrong for a stance option, as problem lines. */
export function stanceParamProblems(params: TacticParams | undefined): string[] {
  const problems: string[] = [];
  for (const [key, value] of Object.entries(params ?? {})) {
    const limit = (STANCE_PARAM_LIMITS as Record<string, { min: number; max: number } | undefined>)[key];
    if (limit === undefined) problems.push(`params.${key} is not a stance parameter`);
    else if (typeof value !== 'number' || !Number.isInteger(value) || value < limit.min || value > limit.max) {
      problems.push(`params.${key} must be a whole number from ${limit.min} to ${limit.max}`);
    }
  }
  if (params !== undefined && typeof params.fleeBelow === 'number' && typeof params.fleeRelease === 'number' && params.fleeRelease <= params.fleeBelow) {
    problems.push('params.fleeRelease must be above params.fleeBelow');
  }
  return problems;
}

/** Why `params` are wrong for `axis`, as problem lines (keys, types and ranges). */
export function tacticParamProblems(axis: TacticAxis, params: TacticParams | undefined): string[] {
  if (axis === 'habit') return habitParamProblems(params);
  if (axis === 'stance') return stanceParamProblems(params);
  // A formation may also carry `rally: 1` (ETH-238), which makes the party gather before a boss or a tier 2+ elite.
  if (axis === 'formation' && params?.rally !== undefined && params.rally !== 1) return ['params.rally must be 1'];
  const keys = { formation: ['leash', 'close'], range: ['engage'], focus: ['prefer'] }[axis as 'formation' | 'range' | 'focus'];
  if (keys === undefined) return params === undefined ? [] : [`a ${axis} option takes no params`];
  if (params === undefined) return [`a ${axis} option needs params (${keys.join(', ')})`];
  const problems: string[] = [];
  for (const key of Object.keys(params)) if (!keys.includes(key) && !(axis === 'formation' && key === 'rally')) problems.push(`params.${key} is not a ${axis} parameter`);
  for (const key of keys) {
    const value = params[key];
    if (value === undefined) problems.push(`params.${key} is required`);
    else if (key === 'prefer') {
      if (!(FOCUS_PREFERENCES as readonly unknown[]).includes(value)) problems.push(`params.prefer must be one of ${FOCUS_PREFERENCES.join(', ')}`);
    } else if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) problems.push(`params.${key} must be a whole number of 1 or more`);
  }
  if (axis === 'formation' && typeof params.leash === 'number' && typeof params.close === 'number' && params.close > params.leash) {
    problems.push('params.close must not exceed params.leash');
  }
  return problems;
}

export const TACTIC_KIND: ContentKind<TacticDef> = {
  registry: TACTICS,
  schema: z
    .strictObject({
      ...defShape('tactic'),
      axis: z.enum(TACTIC_AXES),
      rows: z.array(rowSchema).optional(),
      params: z.record(z.string(), paramValue).optional(),
      exclusiveWith: z.array(idSchema('tactic')).optional(),
      requires: fitSchema.optional(),
      favors: z.array(favorsSchema).min(1).optional(),
      gearWeights: z.partialRecord(z.enum(ROLE_WEIGHED_STATS), z.number()).optional(),
    })
    .superRefine((def, ctx) => {
      const problem = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (def.rows !== undefined && !ROW_AXES.includes(def.axis)) problem('rows', `a ${def.axis} option takes parameters, not rows`);
      if (def.gearWeights !== undefined && def.axis !== 'role') problem('gearWeights', 'only role options weigh gear');
      for (const message of gearWeightProblems(def.gearWeights)) problem('gearWeights', message);
      if (def.exclusiveWith !== undefined && def.axis !== 'habit') problem('exclusiveWith', 'only habit options can be exclusive');
      if (def.exclusiveWith?.includes(def.id) === true) problem('exclusiveWith', 'must not list itself');
      for (const message of tacticParamProblems(def.axis, def.params)) problem('params', message);
      for (const m of (def.favors ?? []).flatMap((f) => f.bonus)) {
        if (m.op !== 'add' || Math.abs(m.value) > MAX_FIT_BONUS_VALUE) problem('favors', `a good-fit bonus is a flat add of at most ${MAX_FIT_BONUS_VALUE}`);
      }
      const favoredClasses = new Set<string>();
      for (const f of def.favors ?? []) {
        for (const id of f.classes) {
          if (favoredClasses.has(id)) problem('favors', `class "${id}" appears more than once`);
          favoredClasses.add(id);
        }
      }
    }),
  refs: (def) => [
    ...(def.rows ?? []).flatMap((row, i): ContentRef[] => [
      { path: `rows[${i}].condition.id`, kind: 'rule condition', id: row.condition.id },
      { path: `rows[${i}].action.id`, kind: 'rule action', id: row.action.id },
    ]),
    ...(def.exclusiveWith ?? []).map((id, i) => ({ path: `exclusiveWith[${i}]`, kind: 'tactic', id })),
    ...(def.requires?.classes ?? []).map((id, i) => ({ path: `requires.classes[${i}]`, kind: 'class', id })),
    ...(def.favors ?? []).flatMap((f, n) => f.classes.map((id, i) => ({ path: `favors[${n}].classes[${i}]`, kind: 'class', id }))),
    ...(def.favors ?? []).flatMap((f, n) => f.bonus.map((m, i) => ({ path: `favors[${n}].bonus[${i}].stat`, kind: 'stat', id: m.stat }))),
  ],
  check: (defs) => {
    const problems: string[] = [];
    // The neutral default (ETH-162): exactly one `default` option per axis but habits (a habit
    // is something extra), with no rows and parameters that reproduce the baseline.
    for (const axis of TACTIC_AXES.filter((a) => a !== 'habit')) {
      const defaults = defs.filter((d) => d.axis === axis && d.tags.includes('default'));
      if (defaults.length !== 1) problems.push(`tactic axis "${axis}": needs exactly one default option, has ${defaults.length}`);
    }
    for (const def of defs.filter((d) => d.tags.includes('default'))) {
      if ((def.rows ?? []).length > 0) problems.push(`tactic "${def.id}": a default option must have no rows`);
      const p = def.params ?? {};
      if (def.axis === 'formation' && p.rally !== undefined) problems.push(`tactic "${def.id}": the default formation can't rally`);
      if (def.axis === 'formation' && (p.leash !== NEUTRAL_LEASH || p.close !== NEUTRAL_CLOSE)) problems.push(`tactic "${def.id}": the default formation must have leash ${NEUTRAL_LEASH} and close ${NEUTRAL_CLOSE}`);
      if (def.axis === 'range' && p.engage !== 1) problems.push(`tactic "${def.id}": the default range must have engage 1`);
      if (def.axis === 'focus' && p.prefer !== 'weakest') problems.push(`tactic "${def.id}": the default focus must prefer the weakest`);
    }
    for (const def of defs) {
      for (const other of def.exclusiveWith ?? []) {
        if (!TACTICS.has(other)) continue;
        const them = TACTICS.get(other);
        if (them.axis !== 'habit') problems.push(`tactic "${def.id}": exclusiveWith "${other}" is not a habit`);
        else if (!(them.exclusiveWith ?? []).includes(def.id)) problems.push(`tactic "${def.id}": exclusiveWith "${other}", which does not list it back`);
      }
    }
    return problems;
  },
};

/** Registers an option and returns it. Its shape is checked by `validateContent`. */
export function defineTactic(def: TacticDef): TacticDef {
  return TACTICS.register(def);
}

/** The options on `axis`, in registration order. */
export function tacticsOn(axis: TacticAxis): TacticDef[] {
  return TACTICS.all().filter((t) => t.axis === axis);
}

// ---------------------------------------------------------------------------------------------
// Starter options. The first on each axis is the neutral default: it changes nothing.

/** Hold the line: the baseline's own approach. No rows. */
export const STANCE_STEADY = defineTactic({
  id: 'tactic.steady',
  name: 'Steady',
  description: 'Explore, fight and descend as the adventurers always have. Changes nothing.',
  hint: 'The measured pace of a party that has done this before.',
  tags: ['default'],
  axis: 'stance',
});

export const FORMATION_STICK_TOGETHER = defineTactic({
  id: 'tactic.stick_together',
  name: 'Stick together',
  description:
    `Stay close to the party’s lead: a straggler more than ${STICK_TOGETHER_LEASH} tiles away walks back until it is within ` +
    `${STICK_TOGETHER_CLOSE}. Safest, because help is never far, but exploring is slower.`,
  hint: 'Close ranks, like a party that has lost someone before.',
  tags: [],
  axis: 'formation',
  params: { leash: STICK_TOGETHER_LEASH, close: STICK_TOGETHER_CLOSE },
});

export const FORMATION_LOOSE = defineTactic({
  id: 'tactic.loose',
  name: 'Loose',
  description:
    `Let the party drift apart: a straggler walks back only when more than ${LOOSE_LEASH} tiles away, until it is within ` +
    `${LOOSE_CLOSE}. Explores faster, at the price of help being further away.`,
  hint: 'Room to move, at the price of help being far away.',
  tags: [],
  axis: 'formation',
  params: { leash: LOOSE_LEASH, close: LOOSE_CLOSE },
});

export const FORMATION_SPREAD_OUT = defineTactic({
  id: 'tactic.spread_out',
  name: 'Spread out',
  description:
    `The starting formation. A straggler more than ${SPREAD_OUT_LEASH} tiles from the party’s lead walks back until within ` +
    `${SPREAD_OUT_CLOSE}. The party covers more ground, and allies can be far away when a fight starts.`,
  hint: 'Cover more ground; trust everyone to look after themselves.',
  tags: ['default'],
  axis: 'formation',
  params: { leash: SPREAD_OUT_LEASH, close: SPREAD_OUT_CLOSE },
});

export const FORMATION_RALLY = defineTactic({
  id: 'tactic.rally',
  name: 'Rally on bosses',
  description:
    `Stays as close as Stick together (a straggler more than ${STICK_TOGETHER_LEASH} tiles away walks back until within ${STICK_TOGETHER_CLOSE}), and when ` +
    `anyone sights a boss or a tier 2+ elite foe, the party holds back ${RALLY_STANDOFF} tiles from it, gathers within ${RALLY_RADIUS} tiles of a rally point and takes it on together. ` +
    `It never waits while someone is being attacked, and gives up and engages after ${RALLY_GIVE_UP_TURNS} turns. Slower to start a big fight, safer in it.`,
  hint: 'Nobody goes in first.',
  tags: [],
  axis: 'formation',
  params: { leash: STICK_TOGETHER_LEASH, close: STICK_TOGETHER_CLOSE, rally: 1 },
});

/** Fights whatever is in reach: the baseline's own fighting. No rows. */
export const ROLE_DAMAGE = defineTactic({
  id: 'tactic.damage',
  name: 'Damage',
  description: 'Kill things. Fights as the baseline does and carries no extra duties. Prefers gear that adds damage and accuracy (they weigh more when it picks between gear with a tradeoff).',
  hint: 'The one who ends fights.',
  tags: ['default'],
  axis: 'role',
  gearWeights: DAMAGE_GEAR_WEIGHTS,
  favors: [{ classes: ['class.mistcaller'], bonus: [{ stat: 'mpRecovery', op: 'add', value: 1 }] }],
});

export const ROLE_HEALER = defineTactic({
  id: 'tactic.healer',
  name: 'Healer',
  description:
    'Looks after the party’s health first: uses the best healing it carries once below half HP, tends an ally below 60% ' +
    'with healing that can reach them, and keeps back from a fight its allies are already in. With no healing that fits ' +
    'it says so in the log and carries on as normal (only class abilities reach an ally). Prefers gear that adds MP and HP.',
  hint: 'Keeps a hand on the wounded and a flask at the ready.',
  tags: [],
  axis: 'role',
  gearWeights: HEALER_GEAR_WEIGHTS,
  rows: [
    { condition: { id: 'cond.wounded', params: { percent: 50 } }, action: { id: 'act.use_ability', params: { tag: 'heal' } } },
    { condition: { id: 'cond.wounded', params: { percent: 50 } }, action: { id: 'act.consume_corpse' } },
    { condition: { id: 'cond.ally_hurt', params: { percent: 60 } }, action: { id: 'act.tend_ally', params: { tag: 'heal' } } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hang_back' } },
  ],
  favors: [
    { classes: ['class.lorekeeper'], bonus: [{ stat: 'mp', op: 'add', value: 2 }] },
    { classes: ['class.mistcaller'], bonus: [{ stat: 'mp', op: 'add', value: 2 }] },
  ],
});

export const RANGE_FRONT_LINE = defineTactic({
  id: 'tactic.front_line',
  name: 'Front line',
  description: 'Fights toe to toe: prefers to engage an enemy from the next tile.',
  hint: 'Stands where the blows land.',
  tags: ['default'],
  axis: 'range',
  params: { engage: 1 },
  favors: [{ classes: ['class.reaver'], bonus: [{ stat: 'damage', op: 'add', value: 1 }] }],
});

export const RANGE_BACK_LINE = defineTactic({
  id: 'tactic.back_line',
  name: 'Back line',
  description: 'Prefers to engage from a few tiles back, behind whoever holds the front. Wields a ranged weapon if it has one and shoots from there.',
  hint: 'Fights from behind the shields.',
  tags: [],
  axis: 'range',
  params: { engage: 4 },
  favors: [
    { classes: ['class.outrider'], bonus: [{ stat: 'accuracy', op: 'add', value: 1 }] },
    { classes: ['class.lorekeeper'], bonus: [{ stat: 'evasion', op: 'add', value: 1 }] },
    { classes: ['class.mistcaller'], bonus: [{ stat: 'evasion', op: 'add', value: 1 }] },
  ],
});

/** Strikes the adjacent enemy with the least HP left: the baseline's own choice. */
export const FOCUS_WEAKEST = defineTactic({
  id: 'tactic.weakest',
  name: 'Weakest',
  description: 'Strikes the adjacent enemy with the least HP left, so kills come quickly.',
  hint: 'Finishes what is already falling.',
  tags: ['default'],
  axis: 'focus',
  params: { prefer: 'weakest' },
});

export const FOCUS_STRONGEST = defineTactic({
  id: 'tactic.strongest',
  name: 'Strongest',
  description: 'Strikes the adjacent enemy with the most HP left, wearing down the biggest threat first.',
  hint: 'Goes for the biggest thing in the room.',
  tags: [],
  axis: 'focus',
  params: { prefer: 'strongest' },
});

/** The neutral option on each axis, which every default build uses. */
export const DEFAULT_STANCE = STANCE_STEADY.id;
export const DEFAULT_FORMATION = FORMATION_SPREAD_OUT.id;

/** An adventurer's own picks, without the party's stance and formation. */
export interface AdventurerPicks {
  readonly role: string;
  readonly range: string;
  readonly focus: string;
  readonly habits: readonly string[];
}

/** What a class that names no default build plays: the neutral option on every axis. */
export const NEUTRAL_PICKS: AdventurerPicks = {
  role: ROLE_DAMAGE.id,
  range: RANGE_FRONT_LINE.id,
  focus: FOCUS_WEAKEST.id,
  habits: [],
};

/** The shape of `AdventurerPicks` for content that stores one (a class's default build). */
export const picksSchema = z.strictObject({
  role: idSchema('tactic'),
  range: idSchema('tactic'),
  focus: idSchema('tactic'),
  habits: z.array(idSchema('tactic')),
});

/** The tactic ids a picks object mentions, with where, for ref checks. */
export function picksRefs(path: string, picks: AdventurerPicks): ContentRef[] {
  return [
    { path: `${path}.role`, kind: 'tactic', id: picks.role },
    { path: `${path}.range`, kind: 'tactic', id: picks.range },
    { path: `${path}.focus`, kind: 'tactic', id: picks.focus },
    ...picks.habits.map((id, i) => ({ path: `${path}.habits[${i}]`, kind: 'tactic', id })),
  ];
}

/** The most habits one adventurer can carry at all. Habit slots (ETH-194) set the actual limit, up to this. Four takes the Guild Hall's Council of Habits (ETH-210) on top of Field Habits and the Habit Tutor. */
export const MAX_HABITS = 4;

/**
 * Why `picks` can't be played, as problem lines: an id that is not an option, an option on the
 * wrong axis, a repeated or exclusive habit, too many habits. `lookup` finds an option by id
 * (default: the registry), so tests can check against options of their own. `fit` (from
 * `fitChecker`, `tacticFit.ts`) says why the adventurer can't take an option, or `null`: class-only
 * and talent-gated options. Left out, any adventurer may take any option.
 */
export function picksProblems(
  picks: AdventurerPicks,
  lookup: (id: string) => TacticDef | undefined = (id) => (TACTICS.has(id) ? TACTICS.get(id) : undefined),
  slots: number = MAX_HABITS,
  fit?: (def: TacticDef) => string | null,
): string[] {
  const problems: string[] = [];
  const one = (axis: TacticAxis, id: string): TacticDef | undefined => {
    const def = lookup(id);
    if (def === undefined) problems.push(`unknown ${axis} tactic "${id}"`);
    else if (def.axis !== axis) problems.push(`"${id}" is a ${def.axis} tactic, not a ${axis} tactic`);
    else {
      const why = fit?.(def) ?? null;
      if (why !== null) problems.push(why);
    }
    return def;
  };
  one('role', picks.role);
  one('range', picks.range);
  one('focus', picks.focus);
  const limit = Math.min(MAX_HABITS, slots);
  if (picks.habits.length > limit) {
    problems.push(limit < MAX_HABITS ? `${picks.habits.length} habits, but only ${limit} habit ${limit === 1 ? 'slot' : 'slots'}` : `${picks.habits.length} habits, at most ${MAX_HABITS}`);
  }
  const seen = new Set<string>();
  for (const id of picks.habits) {
    if (seen.has(id)) problems.push(`habit "${id}" is picked twice`);
    seen.add(id);
    const def = one('habit', id);
    for (const other of def?.exclusiveWith ?? []) if (picks.habits.includes(other)) problems.push(`habit "${id}" can't be taken with "${other}"`);
  }
  return problems;
}
