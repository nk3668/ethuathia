/**
 * Monsters: the creatures that fight the party. In the sim each one is an actor entity whose
 * `def` is one of these ids (ETH-060, `src/sim/combat/`).
 *
 * A monster def is data only: its look, its base stats, its **role** (ETH-040: how it fights,
 * which sets the rules its AI follows unless the def lists its own), the abilities its role uses,
 * where in the dungeon it appears and how often, and how dangerous it is. Rules name conditions
 * and rule actions by id (the same rule engine as adventurers). Every name and description here
 * is original.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { ABILITIES } from './abilities';
import { ARTIFACTS } from './artifacts';
import type { AbilityDef } from './abilities';
import { bundleRefs, bundleSchema, deathZoneSchema, effectRefs } from './bundles';
import { monsterTagProblems } from './families';
import { isBlastAbility, isBoltAbility, isCleanseAbility, isHatchAbility, isHexAbility, isSpurAbility, isWardAbility, isZoneAbility, SUPPORT_SPELL_ACTIONS } from './monsterAbilityKinds';
import type { Bundle, ZoneTickEffect } from './bundles';
import type { ContentKind, ContentRef } from './kind';
import { defShape, glyphSchema, idSchema, nonNegativeInt, positiveInt } from './schema';
import type { Glyph } from './schema';

/** A monster's numbers before any modifier: the base values of its stats (`src/sim/stats`). */
export interface MonsterStats {
  /** Maximum HP. */
  readonly hp: number;
  /** Added to every blow that lands (1 to 3 before it), before armor. */
  readonly damage: number;
  /** Added to the chance to hit. */
  readonly accuracy: number;
  /** Taken from attackers' chance to hit. */
  readonly evasion: number;
  /** Taken from the damage of each blow that lands (never below 1). */
  readonly armor: number;
  /** Energy gained per tick; 100 acts once a turn. */
  readonly speed: number;
  /** How far it sees, in tiles. Defaults to the stat's base. */
  readonly sight?: number;
  /** Its MP pool, which its abilities spend (ETH-228). Left out: none. It spawns full and recovers only while no enemy is in sight. */
  readonly mp?: number;
}

/** One rule a monster's AI checks, as data: a condition id and a rule action id, with params. */
export interface MonsterRule {
  readonly condition: { readonly id: string; readonly params?: unknown };
  readonly action: { readonly id: string; readonly params?: unknown };
}

// ---------------------------------------------------------------------------------------------
// Roles (ETH-040)

/** How a monster fights. Each role has a rule set (`ROLE_RULES`) and Codex text (`ROLE_INFO`). */
export const MONSTER_ROLES = ['brute', 'skirmisher', 'caster', 'support', 'swarm'] as const;
export type MonsterRole = (typeof MONSTER_ROLES)[number];

/** A role's Codex and tooltip text. */
export interface RoleInfo {
  readonly name: string;
  /** The Codex group heading for monsters of this role. */
  readonly plural: string;
  /** How a monster of this role fights, in a sentence or two. */
  readonly description: string;
}

export const ROLE_INFO: Readonly<Record<MonsterRole, RoleInfo>> = {
  brute: {
    name: 'Brute',
    plural: 'Brutes',
    description: 'Walks straight at the nearest adventurer it sees and fights until one of them falls. Never runs.',
  },
  skirmisher: {
    name: 'Skirmisher',
    plural: 'Skirmishers',
    description:
      'Darts in, strikes, then steps back out of reach before closing in again, so it lands blows without standing ' +
      'still to take them. Runs when badly hurt.',
  },
  caster: {
    name: 'Caster',
    plural: 'Casters',
    description:
      'Attacks from a distance and keeps it: it closes only until an adventurer is in range, and backs away from ' +
      'anyone who reaches it. Cornered, it fights hand to hand.',
  },
  support: {
    name: 'Support',
    plural: 'Supports',
    description:
      'Hangs back behind its kin, mending their wounds and spurring them on in a fight. It only fights itself when ' +
      'cornered.',
  },
  swarm: {
    name: 'Swarm',
    plural: 'Swarms',
    description:
      'Spreads out to surround its prey, each one making for a free spot around it rather than queueing behind the ' +
      'others.',
  },
};

/** Close in on the nearest adventurer in sight and fight; roam otherwise. */
export const BRUTE_RULES: readonly MonsterRule[] = [
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' } },
  { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
];

/** Hit, step back out of reach, close in again; run once badly hurt. */
export const SKIRMISHER_RULES: readonly MonsterRule[] = [
  { condition: { id: 'cond.hp_below', params: { percent: 40 } }, action: { id: 'act.flee' } },
  { condition: { id: 'cond.just_attacked' }, action: { id: 'act.fall_back' } },
  ...BRUTE_RULES,
];

/**
 * Back away from anyone next to it, blast, hex or bolt whoever is in range (a rule is skipped by a
 * caster with no such ability), hold its distance while its spell recovers (ETH-042), and close
 * in only to get in range.
 */
export const CASTER_RULES: readonly MonsterRule[] = [
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.fall_back' } },
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.blast_area' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hex_foe' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.cast_bolt' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.keep_distance' } },
  ...BRUTE_RULES.slice(1),
];

/** Mend hurt kin, spur on kin in a fight, ward them or lay a cloud on the foes, keep out of reach, stay near its kin. */
export const SUPPORT_RULES: readonly MonsterRule[] = [
  { condition: { id: 'cond.ally_hurt', params: { percent: 75 } }, action: { id: 'act.mend_ally' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.bolster_ally' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.ward_ally' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.lay_zone' } },
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.fall_back' } },
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hang_back' } },
  { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
];

/** Fight what is next to it, make for a free spot around the prey, else close in. */
export const SWARM_RULES: readonly MonsterRule[] = [
  { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
  { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.surround' } },
  ...BRUTE_RULES.slice(1),
];

/** The rule set each role follows unless a def lists its own `rules`. */
export const ROLE_RULES: Readonly<Record<MonsterRole, readonly MonsterRule[]>> = {
  brute: BRUTE_RULES,
  skirmisher: SKIRMISHER_RULES,
  caster: CASTER_RULES,
  support: SUPPORT_RULES,
  swarm: SWARM_RULES,
};

// ---------------------------------------------------------------------------------------------
// Defs

/** The ground a monster leaves where it falls (`MonsterDef.onDeath`, ETH-414). */
export interface DeathZone {
  /** The name of the ground as the map, the log and a death by it show it. */
  readonly name: string;
  readonly radius: number;
  /** How many turns it lasts. */
  readonly turns: number;
  readonly effects: readonly ZoneTickEffect[];
}

/** Open-ended Danger band over which a monster appears, peaking at `peak` (default `(min + max) / 2`). */
export interface DangerRange {
  readonly min: number;
  readonly peak?: number;
  readonly max: number;
}

export interface MonsterDef extends Def {
  /** How it is drawn on the map and in the Codex. The map colors it from this. */
  readonly glyph: Glyph;
  readonly stats: MonsterStats;
  /** How it fights (`ROLE_INFO`). Sets its rules unless `rules` is given. */
  readonly role: MonsterRole;
  /** The family it belongs to (ETH-042, `families.ts`): its Codex group, and a spawn-weight key for ecologies. */
  readonly family: string;
  /**
   * Checked top to bottom each turn; the first that applies is done. Waits if none does. Leave
   * out to follow the role's rules (`ROLE_RULES`); `monsterRules(def)` gives the ones in force.
   */
  readonly rules?: readonly MonsterRule[];
  /**
   * Ability ids (`ability.m_*`, `monsterAbilities.ts`) it can use beyond a blow (ETH-228), through the
   * ability engine. A caster needs a `damage` + `ranged` one (`act.cast_bolt`), a support a `heal`
   * one (`act.mend_ally`) or a `buff` one (`act.bolster_ally`).
   */
  readonly abilities?: readonly string[];
  /** The Danger band it appears in, both ends included, with optional peak weight center. */
  readonly danger: DangerRange;
  /** Optional innate passives (stat modifiers and hit/turn triggers) credited to this species. */
  readonly bundle?: Bundle;
  /** How often it is picked among the monsters of a Danger rating, relative to the others. */
  readonly weight: number;
  /** How dangerous it is, for rewards (Trophies weigh kills by it) and reports. */
  readonly threat: number;
  /**
   * Small folk and swarming creatures that can crowd onto one tile. Two creatures may share a
   * tile only if both have this; anything else needs a tile of its own.
   */
  readonly sharesTile?: boolean;
  /**
   * True for a def that only ever appears by hand (a unique, a summon, a test fixture), so the
   * content reachability check (ETH-143) does not expect it to spawn in a dungeon.
   */
  readonly handPlaced?: boolean;
  /**
   * The one bonus section (`section.*`) this monster belongs to (ETH-387), and the Codex says so. It
   * needs `handPlaced` and can't be `rare`, so no random draw places it. Keeping it out of explicit
   * lists (a stratum's guards, another section's `spawn`) is the content author's job: nothing checks
   * it. So is scaling it from its own low Danger to the floor's (`scaledToDanger`, or `scaled` on a
   * `spawn` outcome).
   */
  readonly section?: string;
  /**
   * True for a section's monster that its builder places dormant (ETH-306): asleep until it takes damage
   * or the section's bell rings. The Codex says so. Needs `section`.
   */
  readonly dormant?: true;
  /**
   * A named individual (ETH-041): at most one exists per run, it is called by its own name with no
   * article, and it is never drawn by the random spawn pool, a respawn wave or the deep surge. It
   * needs `handPlaced`, and a stratum's mini-boss slot (or a later hook) places it.
   */
  readonly unique?: true;
  /**
   * A boss (ETH-238): a unique that is a major fight, a stratum's mini-boss or a slay contract's foe
   * (ETH-026). The Rally on bosses formation gathers the party before taking one on, and the Codex and
   * hover text mark it. Needs `unique` and can't be `rare`; those monsters have it and nothing else does.
   */
  readonly boss?: true;
  /**
   * A unique that turns up on its own (ETH-109), not placed by a stratum: each run it stands on one
   * floor with probability `chance`, the floor drawn from `depth`, and it always drops the artifact
   * `drop` (one whose `weight` is 0, so nothing else can drop or cache it). Needs `unique`.
   */
  readonly rare?: {
    readonly chance: number;
    readonly depth: { readonly min: number; readonly max?: number };
    readonly drop?: string;
  };
  /** The log line when it is first spotted, after the spotter's name ("spots Ethan" + this); a unique with none reads as a named foe that keeps its post. */
  readonly sighting?: string;
  /**
   * A ground zone it leaves where it falls, however it dies (ETH-414). It acts on the adventurers
   * inside it, never on other monsters, and nothing is drawn for it.
   */
  readonly onDeath?: DeathZone;
  /** What its death line says after "dies" (", still apologizing"), for a unique with its own last words. */
  readonly deathNote?: string;
  /**
   * True for a creature that is never found asleep (ETH-097): constructs, things that never rest.
   * Uniques and other `handPlaced` defs never sleep either, so they need not set it.
   */
  readonly restless?: boolean;
  /**
   * Kill counts at which the Codex reveals this monster's basics, full stats and lore (ETH-144).
   * Strictly increasing. Absent means `MONSTER_KILL_TIERS`. Set it on monsters that can't
   * realistically reach 50 kills: uniques and bosses, very rare spawns, out-of-depth monsters.
   */
  readonly codexTiers?: MonsterKillTiers;
  /**
   * Whether a slain monster of this species leaves a consumable corpse (ETH-179). Leave out to
   * derive from `tags`: `undead`, `construct` and `swarm` leave none; everything else does.
   */
  readonly leavesCorpse?: boolean;
}

/** Tags whose monsters leave no consumable corpse unless `leavesCorpse` overrides it (ETH-179). */
export const NO_CORPSE_TAGS = ['undead', 'construct', 'swarm'] as const;

/** True when a slain monster of `def` leaves a consumable body on the floor (ETH-179). */
export function monsterLeavesCorpse(def: MonsterDef): boolean {
  if (def.leavesCorpse !== undefined) return def.leavesCorpse;
  return !def.tags.some((t) => (NO_CORPSE_TAGS as readonly string[]).includes(t));
}

/** Kill counts that unlock each Codex tier of a monster. */
export interface MonsterKillTiers {
  readonly basics: number;
  readonly stats: number;
  readonly lore: number;
}

/** The Codex kill tiers of a unique (ETH-041): one can only be killed once a run, so it reveals sooner. */
export const UNIQUE_KILL_TIERS: MonsterKillTiers = { basics: 1, stats: 2, lore: 3 };

/** The default Codex kill tiers (ETH-091): basics at 1 kill, full stats at 10, lore and drops at 50. */
export const MONSTER_KILL_TIERS: MonsterKillTiers = { basics: 1, stats: 10, lore: 50 };

/** The Codex kill tiers for a monster: its own `codexTiers`, or the defaults. The one reader of them. */
export function killTiersFor(def: MonsterDef): MonsterKillTiers {
  return def.codexTiers ?? MONSTER_KILL_TIERS;
}

/** A short Codex note and its tooltip, for a monster whose entry reveals faster than the default (ETH-150). */
export interface RareTierNote {
  readonly text: string;
  readonly hint: string;
}

/** The note for a monster with its own `codexTiers`; `undefined` for one on the default tiers (ETH-150). */
export function rareTierNote(def: MonsterDef): RareTierNote | undefined {
  if (def.codexTiers === undefined) return undefined;
  const { basics, stats, lore } = def.codexTiers;
  const kills = (n: number) => `${n} ${n === 1 ? 'kill' : 'kills'}`;
  const d = MONSTER_KILL_TIERS;
  return {
    text: 'Rare: reveals faster',
    hint: `Basics at ${kills(basics)}, full stats at ${kills(stats)}, lore and drops at ${kills(lore)} (most monsters need ${d.basics} / ${d.stats} / ${d.lore}).`,
  };
}

/**
 * A change to how a monster fights, layered over its def (ETH-117): a monster template sets a new
 * `role` and adds `abilities`.
 */
export interface RoleOverride {
  readonly role?: MonsterRole;
  readonly abilities?: readonly string[];
}

/** The role a monster of `def` fights with: the last override that sets one, or the def's. */
export function monsterRole(def: MonsterDef, overrides: readonly RoleOverride[] = []): MonsterRole {
  let role = def.role;
  for (const o of overrides) if (o.role !== undefined) role = o.role;
  return role;
}

/**
 * The rules a monster of `def` follows: its own, or its role's. With `overrides` (its templates,
 * ETH-117) that change the role, the new role's rules, behind the old rows that cast a support spell it has and the
 * new role has no row for (ETH-474). Movement and fighting come from the new role.
 */
export function monsterRules(def: MonsterDef, overrides: readonly RoleOverride[] = []): readonly MonsterRule[] {
  const role = monsterRole(def, overrides);
  const own = def.rules ?? ROLE_RULES[def.role];
  if (role === def.role) return own;
  const next = ROLE_RULES[role];
  const ids = monsterAbilityIds(def, overrides);
  const kept = own.filter((rule) => {
    const casts = SUPPORT_SPELL_ACTIONS.get(rule.action.id);
    return casts !== undefined && hasAbilityWhere(ids, casts) && !next.some((r) => r.action.id === rule.action.id);
  });
  return kept.length === 0 ? next : [...kept, ...next];
}

/** The ability ids of a monster of `def`: the def's, then those each override adds (no duplicates). */
export function monsterAbilityIds(def: MonsterDef, overrides: readonly RoleOverride[] = []): readonly string[] {
  const ids = [...(def.abilities ?? [])];
  for (const o of overrides) for (const id of o.abilities ?? []) if (!ids.includes(id)) ids.push(id);
  return ids;
}

/** True if any of the ability ids is a known ability that `is` accepts. */
function hasAbilityWhere(ids: readonly string[], is: (a: AbilityDef) => boolean): boolean {
  return ids.some((id) => ABILITIES.has(id) && is(ABILITIES.get(id)));
}

/**
 * Monster healing is finite (ETH-228, Nate 2026-12-08): a heal ability on a monster must cost MP or
 * have a cooldown, and one that costs MP needs a pool to pay from.
 */
export function monsterCostProblems(def: MonsterDef): string[] {
  const problems: string[] = [];
  for (const id of def.abilities ?? []) {
    if (!ABILITIES.has(id)) continue;
    const a = ABILITIES.get(id);
    const free = (a.mp ?? 0) === 0 && a.cooldown === 0;
    if (a.abilityTags.includes('heal') && free) problems.push(`${id} heals for free: monster healing must cost MP or have a cooldown`);
    if (isBlastAbility(a) && free) problems.push(`${id} blasts for free: a blast must cost MP or have a cooldown`);
    if (isWardAbility(a) && free) problems.push(`${id} wards for free: a ward must cost MP or have a cooldown`);
    if (isCleanseAbility(a) && free) problems.push(`${id} cleanses for free: a cleanse must cost MP or have a cooldown`);
    if ((a.mp ?? 0) > 0 && (def.stats.mp ?? 0) < (a.mp ?? 0)) problems.push(`${id} costs ${a.mp} MP but it has a pool of ${def.stats.mp ?? 0}`);
  }
  return problems;
}

/** A rare unique's drop must be an artifact nothing else can drop or cache (weight 0), or it would not be Ethan-only (ETH-109). */
export function rareDropProblems(def: MonsterDef): string[] {
  const drop = def.rare?.drop;
  if (drop === undefined || !ARTIFACTS.has(drop)) return [];
  const artifact = ARTIFACTS.get(drop);
  const problems: string[] = [];
  if (artifact.weight !== 0) problems.push(`rare.drop "${drop}" must have weight 0 so no cache or other monster can give it`);
  // A rare unique places its drop with no dungeon or depth check, so a dungeon-exclusive artifact (ETH-294) could show up in the wrong dungeon.
  if (artifact.dungeon !== undefined) problems.push(`rare.drop "${drop}" is exclusive to ${artifact.dungeon}: a rare unique's drop has no dungeon or depth gate, so it must be a shared artifact`);
  return problems;
}

/** What the role needs of the abilities, as problem lines (a caster: a ranged attack; a support: a heal, a buff or a cloud). */
export function roleAbilityProblems(role: MonsterRole, ids: readonly string[]): string[] {
  const offence = (a: AbilityDef): boolean => isBoltAbility(a) || isBlastAbility(a) || isHexAbility(a);
  if (role === 'caster' && !hasAbilityWhere(ids, (a) => offence(a) || isZoneAbility(a))) return ['a caster needs an ability tagged damage and ranged, a blast (damage and area), a hex (debuff or control that applies a status) or a cloud'];
  if (role === 'support' && !hasAbilityWhere(ids, (a) => a.abilityTags.includes('heal') || isSpurAbility(a) || isWardAbility(a) || isCleanseAbility(a) || isZoneAbility(a) || isHatchAbility(a))) {
    return ['a support needs an ability tagged heal or buff, or one that lays a cloud or hatches help'];
  }
  return [];
}

export const MONSTERS = new Registry<MonsterDef>('monster');

const ruleSchema = z.strictObject({
  condition: z.strictObject({ id: idSchema('cond'), params: z.unknown().optional() }),
  action: z.strictObject({ id: idSchema('act'), params: z.unknown().optional() }),
});

const dangerNumber = z.number().refine(Number.isFinite, 'must be a finite number').positive('must be above 0');

export const MONSTER_KIND: ContentKind<MonsterDef> = {
  registry: MONSTERS,
  schema: z
    .strictObject({
      ...defShape('monster'),
      glyph: glyphSchema,
      stats: z.strictObject({
        hp: positiveInt,
        damage: nonNegativeInt,
        accuracy: nonNegativeInt,
        evasion: nonNegativeInt,
        armor: nonNegativeInt,
        speed: positiveInt,
        sight: positiveInt.optional(),
        mp: positiveInt.optional(),
      }),
      role: z.enum(MONSTER_ROLES),
      family: idSchema('family'),
      rules: z.array(ruleSchema).min(1, 'needs at least one rule').optional(),
      abilities: z.array(idSchema('ability')).min(1, 'leave it out for none').optional(),
      danger: z.strictObject({ min: dangerNumber, peak: dangerNumber.optional(), max: dangerNumber }),
      bundle: bundleSchema.optional(),
      weight: positiveInt,
      threat: positiveInt,
      sharesTile: z.boolean().optional(),
      handPlaced: z.boolean().optional(),
      section: idSchema('section').optional(),
      dormant: z.literal(true).optional(),
      unique: z.literal(true).optional(),
      boss: z.literal(true).optional(),
      rare: z
        .strictObject({
          chance: z.number().gt(0).max(1),
          depth: z.strictObject({ min: positiveInt, max: positiveInt.optional() }),
          drop: idSchema('artifact').optional(),
        })
        .optional(),
      sighting: z.string().min(1).optional(),
      deathNote: z.string().min(1).optional(),
      onDeath: deathZoneSchema.optional(),
      restless: z.boolean().optional(),
      codexTiers: z.strictObject({ basics: positiveInt, stats: positiveInt, lore: positiveInt }).optional(),
      leavesCorpse: z.boolean().optional(),
    })
    .refine((def) => def.codexTiers === undefined || (def.codexTiers.basics < def.codexTiers.stats && def.codexTiers.stats < def.codexTiers.lore), {
      message: 'codexTiers must be strictly increasing (basics < stats < lore)',
      path: ['codexTiers'],
    })
    .refine((def) => def.rare === undefined || def.unique === true, { message: 'a rare spawn must be a unique', path: ['rare'] })
    .refine((def) => def.rare?.depth.max === undefined || def.rare.depth.min <= def.rare.depth.max, { message: 'rare.depth.min must not be above max', path: ['rare', 'depth'] })
    .refine((def) => def.section === undefined || (def.handPlaced === true && def.rare === undefined), { message: 'a section’s own monster must be handPlaced and can’t be a rare spawn', path: ['section'] })
    .refine((def) => def.dormant === undefined || def.section !== undefined, { message: 'only a section’s own monster can stand dormant', path: ['dormant'] })
    .refine((def) => def.boss === undefined || (def.unique === true && def.rare === undefined), { message: 'a boss must be a unique and can’t be a rare spawn', path: ['boss'] })
    .refine((def) => def.unique !== true || def.handPlaced === true, { message: 'a unique must be handPlaced', path: ['unique'] })
    .refine((def) => def.danger.min <= def.danger.max, { message: 'danger.min must not be above danger.max', path: ['danger'] })
    .refine((def) => def.danger.peak === undefined || (def.danger.peak >= def.danger.min && def.danger.peak <= def.danger.max), {
      message: 'danger.peak must lie between danger.min and danger.max',
      path: ['danger', 'peak'],
    }),
  refs: (def) => [
    ...monsterRules(def).flatMap((rule, i): ContentRef[] => [
      { path: `rules[${i}].condition.id`, kind: 'rule condition', id: rule.condition.id },
      { path: `rules[${i}].action.id`, kind: 'rule action', id: rule.action.id },
    ]),
    { path: 'family', kind: 'family', id: def.family },
    ...(def.section === undefined ? [] : [{ path: 'section', kind: 'bonus section', id: def.section }]),
    ...(def.abilities ?? []).map((id, i): ContentRef => ({ path: `abilities[${i}]`, kind: 'ability', id })),
    ...(def.rare?.drop === undefined ? [] : [{ path: 'rare.drop', kind: 'artifact', id: def.rare.drop }]),
    ...(def.bundle === undefined ? [] : bundleRefs('bundle', def.bundle)),
    ...(def.onDeath === undefined ? [] : effectRefs('onDeath.effects', def.onDeath.effects)),
  ],
  check: (defs) =>
    defs.flatMap((d) =>
      [...roleAbilityProblems(d.role, d.abilities ?? []), ...monsterCostProblems(d), ...monsterTagProblems(d.tags), ...rareDropProblems(d)].map((p) => `monster "${d.id}": ${p}`),
    ),
};

/** Registers a def of this kind and returns it. Its shape is checked by `validateContent`. */
export function defineMonster(def: MonsterDef): MonsterDef {
  return MONSTERS.register(def);
}
