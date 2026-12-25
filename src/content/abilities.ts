/**
 * Class abilities (ETH-037, CLAUDE.md §4 and §5.2): active skills and spells, and triggered ones,
 * as data. The AI never has code for one ability: tactics ask for an ability tag ("the best heal I
 * have") and an ability is a candidate only when its use-when condition holds, it is off cooldown
 * and its cost is affordable. The sim side is `src/sim/abilities/`.
 *
 * An ability is built from the shared pieces: its `effects` are ordinary `Effect`s (run once per
 * member of the affected set, `to: 'other'` being that member and `to: 'self'` the caster), its
 * numbers can scale with an attribute, the level or max HP, and a weapon blow goes through the
 * combat `strike`. A triggered ability has a `trigger` instead of a target and fires on an event.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { abilityTagsSchema } from './abilityTags';
import type { AbilityTag } from './abilityTags';
import { ATTRIBUTE_IDS } from './attributes';
import type { AttributeId } from './attributes';
import { effectRefs, effectSchema, MAX_ZONE_RADIUS } from './bundles';
import { STATUSES } from './statuses';
import type { Effect } from './bundles';
import type { ContentKind } from './kind';
import { defShape, idSchema, positiveInt } from './schema';

/** Who a cast ability aims at; see `AbilityDef.target`. */
export const ABILITY_TARGETS = ['self', 'ally', 'fallenAlly', 'alliesAround', 'enemy', 'enemiesAround', 'tile'] as const;
export type AbilityTarget = (typeof ABILITY_TARGETS)[number];

/** Events a triggered ability fires on. */
export const ABILITY_TRIGGERS = ['kill', 'allyWouldFall', 'selfWouldFall'] as const;
export type AbilityTrigger = (typeof ABILITY_TRIGGERS)[number];

/** How candidate targets are ordered before the actor's focus (enemies) or lowest HP (allies). */
export const ABILITY_PREFERENCES = ['lowestHp', 'caster', 'hitsAlly', 'strongest', 'nearest', 'farthest', 'engaged', 'earliest'] as const;
export type AbilityPreference = (typeof ABILITY_PREFERENCES)[number];

/** Caps that keep content sane. */
export const MAX_ABILITY_RANGE = 10;
export const MAX_ABILITY_RADIUS = 5;
export const MAX_ABILITY_COOLDOWN = 200;
export const MAX_ABILITY_MP = 30;

/** What an effect's number scales with: `base + per x value`, rounded. */
export interface AbilityScale {
  readonly from: AttributeId | 'level' | 'maxHp';
  readonly per: number;
  /** Which number of the effect is scaled (default `amount`). */
  readonly into?: 'amount' | 'turns' | 'potency';
  /** Default `floor`. */
  readonly round?: 'floor' | 'round';
}

export interface AbilityEffect {
  /** Run through `runEffect` for each member of the affected set. */
  readonly effect: Effect;
  readonly scale?: AbilityScale;
  /** The amount varies by up to this much either way: one combat-stream draw per effect per cast. */
  readonly spread?: number;
  /** `hit`: only if the strike hit and the target is alive (needs a `strike`). */
  readonly when?: 'always' | 'hit';
  /**
   * `to: 'other'` effects skip the primary target and reach only the foes around it (ETH-202, Cleave's splash).
   * For an `enemy` ability with a strike and a radius, so the target is never hit twice.
   */
  readonly splashOnly?: true;
  /** Also apply `resolveAbility` modifiers from this named ability (e.g. Last Bastion's Shield Wall scaling with Bastion, ETH-200). */
  readonly fromAbility?: string;
  /** On a `self` ability, runs a `to: 'other'` effect on hostiles within this Chebyshev radius of the caster. */
  readonly aroundSelf?: number;
}

/** A weapon blow, through the combat `strike`, with these changes. */
export interface AbilityStrike {
  /** `natural`: the caster's own blow at the ability's numeric `range`, no wielded weapon (a monster's bolt, ETH-228). */
  readonly weapon: 'melee' | 'ranged' | 'natural';
  readonly accuracy?: number;
  readonly damage?: number;
  /** When true, bypasses target armor while keeping hit/evasion and wards intact (ETH-166). */
  readonly ignoreArmor?: boolean;
}

/**
 * One use-when clause. Clauses about the affected set take `atLeast` (default 1): how many members
 * of the set must satisfy them.
 */
export type Clause =
  | { readonly kind: 'selfHpBelow'; readonly percent: number }
  | { readonly kind: 'mpLeft'; readonly atLeast: number }
  | { readonly kind: 'foesInSight'; readonly atLeast?: number; readonly atMost?: number }
  | { readonly kind: 'foesNear'; readonly within: number; readonly atLeast?: number; readonly atMost?: number }
  | { readonly kind: 'affectedAtLeast'; readonly n: number }
  | { readonly kind: 'hpBelow'; readonly percent: number; readonly atLeast?: number }
  | { readonly kind: 'lacksStatus'; readonly status: string; readonly atLeast?: number }
  | { readonly kind: 'statusWouldLand'; readonly status?: string; readonly atLeast?: number }
  | { readonly kind: 'isCaster'; readonly atLeast?: number }
  | { readonly kind: 'isSelf' }
  | { readonly kind: 'hitsAlly'; readonly allyBelow?: number; readonly atLeast?: number }
  | { readonly kind: 'armorAtLeast'; readonly armor: number; readonly atLeast?: number }
  | { readonly kind: 'allyBeingHit'; readonly percent?: number; readonly atLeast?: number }
  /** The caster's own MP is below this share of its maximum (ETH-203). */
  | { readonly kind: 'selfMpBelow'; readonly percent: number }
  /** Members of the affected set that have any of these statuses (ETH-203). */
  | { readonly kind: 'hasStatus'; readonly statuses: readonly string[]; readonly atLeast?: number }
  /** Members of the affected set that are being hit: a foe next to them, or one that just struck their tile (ETH-203). */
  | { readonly kind: 'engaged'; readonly atLeast?: number }
  /** Running ability cooldowns on the affected set, not counting the casting ability (ETH-203). */
  | { readonly kind: 'abilitiesRecovering'; readonly atLeast: number }
  /** Members of the affected set more than `tiles` tiles from the caster (ETH-415: a hook is not for someone already beside it). */
  | { readonly kind: 'fartherThan'; readonly tiles: number; readonly atLeast?: number }
  /** Allies in sight other than the caster that are below this share of their max HP (ETH-203). */
  | { readonly kind: 'partyHpBelow'; readonly percent: number; readonly atLeast?: number };

export type ClauseKind = Clause['kind'];

export interface AbilityDef extends Def {
  /** At least one (ETH-192): what tactics ask for. */
  readonly abilityTags: readonly AbilityTag[];
  /** Left out for a triggered ability. */
  readonly target?: AbilityTarget;
  /** `ally` only: the caster is not a valid target. */
  readonly notSelf?: true;
  /** Tiles, diagonals count 1. `'weapon'` is the wielded ranged weapon's range. */
  readonly range?: number | 'weapon';
  /** Around the caster for the area targets (`'sight'` matches the caster's sight); a splash around the target for `enemy`; the reach of `allyWouldFall`. */
  readonly radius?: number | 'sight';
  /** The caster's own turns. `0` means none: only monster abilities (`ability.m_*`, ETH-228) may have it. */
  readonly cooldown: number;
  readonly mp?: number;
  /** Optional item def id consumed from the party's packs on cast (ETH-173). */
  readonly reagent?: string;
  readonly strike?: AbilityStrike;
  readonly effects: readonly AbilityEffect[];
  /** An OR of AND-groups. Left out for a triggered ability. */
  readonly useWhen?: readonly (readonly Clause[])[];
  readonly prefer?: readonly AbilityPreference[];
  /** A triggered ability: fires on this event instead of being cast. */
  readonly trigger?: AbilityTrigger;
  /** `allyWouldFall`: the blow is cut down so the ally is left at this much HP. */
  readonly intercept?: { readonly leaveAt: number };
  /**
   * Usable once on each floor (ETH-218, ETH-173): valid on `allyWouldFall`, `selfWouldFall`, and cast
   * abilities. For triggered survival abilities, give `cooldown: 1`, which is no separate cooldown.
   */
  readonly oncePerFloor?: true;
}

export const ABILITIES = new Registry<AbilityDef>('ability');

const count = z.number().int('must be a whole number').min(1, 'must be at least 1');
const percent = z.number().int('must be a whole number').min(1, 'must be at least 1').max(100, 'must be at most 100');
const maybeCount = count.optional();
const atMost = z.number().int('must be a whole number').min(0, 'must be at least 0').optional();

const clauseSchema: z.ZodType<Clause> = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('selfHpBelow'), percent }),
  z.strictObject({ kind: z.literal('mpLeft'), atLeast: count }),
  z.strictObject({ kind: z.literal('foesInSight'), atLeast: maybeCount, atMost }),
  z.strictObject({ kind: z.literal('foesNear'), within: count, atLeast: maybeCount, atMost }),
  z.strictObject({ kind: z.literal('affectedAtLeast'), n: count }),
  z.strictObject({ kind: z.literal('hpBelow'), percent, atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('lacksStatus'), status: z.string().min(1), atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('statusWouldLand'), status: z.string().min(1).optional(), atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('isCaster'), atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('isSelf') }),
  z.strictObject({ kind: z.literal('hitsAlly'), allyBelow: percent.optional(), atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('armorAtLeast'), armor: count, atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('allyBeingHit'), percent: percent.optional(), atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('selfMpBelow'), percent }),
  z.strictObject({ kind: z.literal('hasStatus'), statuses: z.array(z.string().min(1)).min(1, 'must name at least one status'), atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('engaged'), atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('abilitiesRecovering'), atLeast: count }),
  z.strictObject({ kind: z.literal('fartherThan'), tiles: count, atLeast: maybeCount }),
  z.strictObject({ kind: z.literal('partyHpBelow'), percent, atLeast: maybeCount }),
]);

const finite = z.number().refine(Number.isFinite, 'must be a finite number');

/** The schema of an `AbilityScale` (also used by talent `addEffects`). */
export const abilityScaleSchema: z.ZodType<AbilityScale> = z.strictObject({
  from: z.enum([...ATTRIBUTE_IDS, 'level', 'maxHp']),
  per: finite.refine((n) => n > 0, 'must be above 0'),
  into: z.enum(['amount', 'turns', 'potency']).optional(),
  round: z.enum(['floor', 'round']).optional(),
});

const abilityEffectSchema: z.ZodType<AbilityEffect> = z.strictObject({
  effect: effectSchema,
  scale: abilityScaleSchema.optional(),
  spread: positiveInt.optional(),
  when: z.enum(['always', 'hit']).optional(),
  splashOnly: z.literal(true).optional(),
  fromAbility: idSchema('ability').optional(),
  aroundSelf: z.number().int('must be a whole number').min(1, 'must be at least 1').max(MAX_ABILITY_RADIUS, `must be at most ${MAX_ABILITY_RADIUS}`).optional(),
});

const bounded = (max: number) => z.number().int('must be a whole number').min(0, 'must be at least 0').max(max, `must be at most ${max}`);

/** Why an ability's fields don't fit together, as problem lines. */
export function abilityProblems(def: AbilityDef): string[] {
  const problems: string[] = [];
  const hasEffects = def.effects.length > 0;
  const hasRevive = def.effects.some((e) => e.effect.kind === 'revive');
  if (def.trigger !== undefined) {
    for (const f of ['target', 'range', 'useWhen', 'prefer', 'strike', 'notSelf', 'reagent'] as const) if (def[f] !== undefined) problems.push(`a triggered ability has no ${f}`);
    if (hasRevive) problems.push('a triggered ability cannot use revive');
    if (!hasEffects && def.intercept === undefined) problems.push('a triggered ability needs at least one effect');
    if (def.trigger === 'allyWouldFall') {
      if (typeof def.radius !== 'number' || def.radius < 1) problems.push('allyWouldFall needs a radius of 1 or more');
    } else if (def.radius !== undefined) problems.push('only allyWouldFall has a radius');
    if (def.trigger === 'allyWouldFall' || def.trigger === 'selfWouldFall') {
      if (def.intercept === undefined) problems.push(`${def.trigger} needs intercept`);
    } else {
      if (def.intercept !== undefined) problems.push('intercept is only for allyWouldFall and selfWouldFall');
      if (def.oncePerFloor !== undefined) problems.push('oncePerFloor is only for allyWouldFall, selfWouldFall and cast abilities');
    }
  } else {
    const target = def.target;
    if (def.cooldown === 0 && !isMonsterAbilityId(def.id)) problems.push('only monster abilities (ability.m_*) may have no cooldown');
    if (target === undefined) problems.push('a cast ability needs a target (or a trigger)');
    if (def.useWhen === undefined) problems.push('a cast ability needs useWhen');
    if (def.intercept !== undefined) problems.push('intercept is only for allyWouldFall and selfWouldFall');
    if (target === 'self' || target === 'alliesAround' || target === 'enemiesAround') {
      if (def.range !== undefined && def.range !== 0 && target === 'self') problems.push('a self ability has no range');
    }
    if ((target === 'ally' || target === 'fallenAlly' || target === 'enemy' || target === 'tile') && def.range === undefined) problems.push(`${target} needs a range`);
    if (def.notSelf === true && target !== 'ally') problems.push('notSelf is only for ally');
    if (target === 'alliesAround' || target === 'enemiesAround') {
      if (def.radius === undefined || (def.radius !== 'sight' && def.radius < 1)) problems.push(`${target} needs a radius of 1 or more (or "sight")`);
    } else if (target === 'tile') {
      if (def.radius === 'sight') problems.push('radius "sight" is only for alliesAround and enemiesAround');
      else if (def.radius === undefined || def.radius < 0) problems.push('tile needs a radius of 0 or more');
      else if (def.radius > MAX_ZONE_RADIUS) problems.push(`tile radius must be at most ${MAX_ZONE_RADIUS}`);
    } else if (def.radius !== undefined && target !== 'enemy') problems.push('radius is only for area targets, tile and enemy');
    else if (def.radius === 'sight') problems.push('radius "sight" is only for alliesAround and enemiesAround');
    if (def.strike !== undefined && target !== 'enemy') problems.push('a strike needs an enemy target');
    if (def.range === 'weapon' && (target !== 'enemy' || def.strike?.weapon !== 'ranged')) problems.push('range "weapon" needs an enemy target and a ranged strike');
    if (def.strike?.weapon === 'ranged' && def.range !== 'weapon') problems.push('a ranged strike needs range "weapon"');
    if (def.strike?.weapon === 'natural' && typeof def.range !== 'number') problems.push('a natural strike needs a numeric range');
    if (!hasEffects && def.strike === undefined) problems.push('needs a strike or at least one effect');
    if (target !== undefined && target !== 'enemy' && (def.prefer ?? []).some((p) => p === 'caster' || p === 'hitsAlly' || p === 'strongest')) {
      problems.push('caster, hitsAlly and strongest preferences are for enemy targets');
    }
    for (const group of def.useWhen ?? []) {
      for (const c of group) {
        if (c.kind === 'statusWouldLand' && c.status !== undefined) {
          const applies = (k: { kind: string; status?: string }) => k.kind === 'applyStatus' && k.status === c.status;
          if (!def.effects.some((e) => applies(e.effect) || (e.effect.kind === 'createZone' && e.effect.effects.some(applies)))) {
            problems.push(`useWhen statusWouldLand names "${c.status}", which this ability does not apply`);
          }
        }
      }
    }
    if (target === 'fallenAlly' && !hasRevive) problems.push('fallenAlly needs at least one revive effect');
    if (hasRevive && target !== 'fallenAlly') problems.push('revive effects require target "fallenAlly"');
  }
  def.effects.forEach((e, i) => {
    if (e.effect.kind === 'revive' && e.effect.to !== 'other') {
      problems.push(`effects[${i}]: revive requires to: 'other'`);
    }
    if (e.when === 'hit' && def.strike === undefined) problems.push(`effects[${i}]: when hit needs a strike`);
    if (def.target === 'tile' && e.effect.kind === 'createZone' && typeof def.radius === 'number' && e.effect.radius !== def.radius) {
      problems.push(`effects[${i}]: createZone radius (${e.effect.radius}) must match tile ability radius (${def.radius})`);
    }
    const into = e.scale?.into ?? 'amount';
    if (into === 'turns' && e.effect.kind !== 'applyStatus' && e.effect.kind !== 'ward' && e.effect.kind !== 'createZone') {
      problems.push(`effects[${i}]: turns scaling is for applyStatus, ward and createZone`);
    }
    if (into === 'potency' && e.effect.kind !== 'applyStatus') problems.push(`effects[${i}]: potency scaling is for applyStatus`);
    if (into === 'amount' && !('amount' in e.effect) && !(e.scale === undefined)) problems.push(`effects[${i}]: ${e.effect.kind} has no amount to scale`);
    if (e.spread !== undefined && !('amount' in e.effect)) problems.push(`effects[${i}]: ${e.effect.kind} has no amount to vary`);
    if (def.trigger !== undefined && e.when === 'hit') problems.push(`effects[${i}]: a triggered ability has no strike`);
    if (e.splashOnly === true) {
      if (def.target !== 'enemy' || def.strike === undefined || typeof def.radius !== 'number' || def.radius < 1) {
        problems.push(`effects[${i}]: splashOnly needs an enemy ability with a strike and a radius`);
      }
      if (e.effect.to !== 'other') problems.push(`effects[${i}]: splashOnly is for effects aimed at the other party (to: 'other')`);
    }
    if (e.aroundSelf !== undefined) {
      if (def.target !== 'self') problems.push(`effects[${i}]: aroundSelf is only for self abilities`);
      if (e.effect.to !== 'other') problems.push(`effects[${i}]: aroundSelf is for effects aimed at the other party (to: 'other')`);
    }
  });
  return problems;
}

const abilityObject = z.strictObject({
  ...defShape('ability'),
  abilityTags: abilityTagsSchema.min(1, 'must have at least one ability tag'),
  target: z.enum(ABILITY_TARGETS).optional(),
  notSelf: z.literal(true).optional(),
  range: z.union([bounded(MAX_ABILITY_RANGE), z.literal('weapon')]).optional(),
  radius: z.union([bounded(MAX_ABILITY_RADIUS), z.literal('sight')]).optional(),
  cooldown: bounded(MAX_ABILITY_COOLDOWN),
  mp: bounded(MAX_ABILITY_MP).optional(),
  reagent: idSchema('item').optional(),
  strike: z.strictObject({ weapon: z.enum(['melee', 'ranged', 'natural']), accuracy: finite.optional(), damage: finite.optional(), ignoreArmor: z.boolean().optional() }).optional(),
  effects: z.array(abilityEffectSchema),
  useWhen: z.array(z.array(clauseSchema).min(1, 'a group needs at least one clause')).min(1, 'needs at least one group').optional(),
  prefer: z.array(z.enum(ABILITY_PREFERENCES)).optional(),
  trigger: z.enum(ABILITY_TRIGGERS).optional(),
  intercept: z.strictObject({ leaveAt: count }).optional(),
  oncePerFloor: z.literal(true).optional(),
});

export const ABILITY_KIND: ContentKind<AbilityDef> = {
  registry: ABILITIES,
  schema: abilityObject as unknown as z.ZodType<AbilityDef>,
  refs: (def) => [
    ...effectRefs('effects', def.effects.map((e) => e.effect)).map((r) => ({ ...r, path: r.path.replace(/^effects\[(\d+)\]/, 'effects[$1].effect') })),
    ...def.effects.flatMap((e, i) => (e.fromAbility === undefined ? [] : [{ path: `effects[${i}].fromAbility`, kind: 'ability' as const, id: e.fromAbility }])),
    ...(def.reagent === undefined ? [] : [{ path: 'reagent', kind: 'item' as const, id: def.reagent }]),
    ...(def.useWhen ?? []).flatMap((group, g) =>
      group.flatMap((c, i) =>
        c.kind === 'lacksStatus'
          ? [{ path: `useWhen[${g}][${i}].status`, kind: 'status', id: c.status }]
          : c.kind === 'statusWouldLand' && c.status !== undefined
            ? [{ path: `useWhen[${g}][${i}].status`, kind: 'status', id: c.status }]
            : c.kind === 'hasStatus'
              ? c.statuses.map((id, j) => ({ path: `useWhen[${g}][${i}].statuses[${j}]`, kind: 'status', id }))
              : [],
      ),
    ),
  ],
  check: (defs) => defs.flatMap((d) => abilityProblems(d).map((p) => `ability "${d.id}": ${p}`)),
};

/** True for an `ability.m_*` id: monster abilities (ETH-228), which a class or a talent may not hold. */
export function isMonsterAbilityId(id: string): boolean {
  return id.startsWith('ability.m_');
}

/** Registers an ability def and returns it. Its shape is checked by `validateContent`. */
export function defineAbility(def: AbilityDef): AbilityDef {
  return ABILITIES.register(def);
}

/** True if `def` fires on an event instead of being cast. */
export function isTriggered(def: AbilityDef): boolean {
  return def.trigger !== undefined;
}

// ---------------------------------------------------------------------------------------------
// Text (Codex, tooltips, the trace)

const ATTRIBUTE_NAMES: Readonly<Record<string, string>> = { brawn: 'Brawn', finesse: 'Finesse', wits: 'Wits', grit: 'Grit', level: 'level', maxHp: 'max HP' };

/** A scale in words: "plus half of Wits", "plus 20% of max HP". */
export function scaleText(scale: AbilityScale): string {
  const what = ATTRIBUTE_NAMES[scale.from] ?? scale.from;
  const { per } = scale;
  const share = per === 0.5 ? 'half of' : per === 0.25 ? 'a quarter of' : Math.abs(per - 1 / 3) < 1e-9 ? 'a third of' : per === 1 ? '' : per < 1 ? `${Math.round(per * 100)}% of` : `${per} x`;
  return `plus ${share === '' ? '' : `${share} `}${what}`;
}

const statusLabel = (id: string): string => (STATUSES.has(id) ? STATUSES.get(id).name : id);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const atLeastText = (n: number | undefined) => (n === undefined || n <= 1 ? '' : `${n} or more `);

/** One clause in words, for the Codex ("2 or more in the area are below 70% HP"). */
export function clauseText(c: Clause): string {
  switch (c.kind) {
    case 'selfHpBelow':
      return `own HP is below ${c.percent}%`;
    case 'mpLeft':
      return `at least ${c.atLeast} MP is left after the cost`;
    case 'foesInSight':
      return c.atMost === 0 ? 'no foe is in sight' : `${atLeastText(c.atLeast) || 'a '}${plural(c.atLeast ?? 1, 'foe is', 'foes are')} in sight${c.atMost === undefined ? '' : ` (at most ${c.atMost})`}`;
    case 'foesNear':
      return c.atMost === 0
        ? `no foe is within ${c.within} ${plural(c.within, 'tile', 'tiles')}`
        : `${atLeastText(c.atLeast) || 'a '}${plural(c.atLeast ?? 1, 'foe is', 'foes are')} within ${c.within} ${plural(c.within, 'tile', 'tiles')}${c.atMost === undefined ? '' : ` (at most ${c.atMost})`}`;
    case 'affectedAtLeast':
      return `${c.n} or more would be affected`;
    case 'hpBelow':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target is', 'targets are')} below ${c.percent}% HP`;
    case 'lacksStatus':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target lacks', 'targets lack')} ${statusLabel(c.status)}`;
    case 'statusWouldLand':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target is', 'targets are')} not already ${c.status === undefined ? 'affected' : statusLabel(c.status)} or immune`;
    case 'isCaster':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target is a caster', 'targets are casters')}`;
    case 'isSelf':
      return 'the target is the user';
    case 'hitsAlly':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target is', 'targets are')} hitting an ally${c.allyBelow === undefined ? '' : ` below ${c.allyBelow}% HP`}`;
    case 'armorAtLeast':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target has', 'targets have')} ${c.armor} or more armor`;
    case 'allyBeingHit':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'ally is', 'allies are')}${c.percent === undefined ? '' : ` below ${c.percent}% HP and`} being hit by an adjacent foe`;
    case 'selfMpBelow':
      return `own MP is below ${c.percent}% of its maximum`;
    case 'hasStatus':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target has', 'targets have')} ${c.statuses.map(statusLabel).join(', ').replace(/, ([^,]*)$/, ' or $1')}`;
    case 'engaged':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target is', 'targets are')} being hit`;
    case 'abilitiesRecovering':
      return `${c.atLeast} or more abilities are recovering (not counting this one)`;
    case 'fartherThan':
      return `${atLeastText(c.atLeast)}${plural(c.atLeast ?? 1, 'target is', 'targets are')} more than ${c.tiles} ${c.tiles === 1 ? 'tile' : 'tiles'} away`;
    case 'partyHpBelow':
      return `${atLeastText(c.atLeast) || 'an '}${plural(c.atLeast ?? 1, 'ally', 'allies')} in sight (not the user) ${plural(c.atLeast ?? 1, 'is', 'are')} below ${c.percent}% HP`;
  }
}

/** The whole condition in words: groups joined by "or", clauses by "and". */
export function usedWhenText(useWhen: readonly (readonly Clause[])[] | undefined): string {
  if (useWhen === undefined) return 'automatic';
  return useWhen.map((g) => g.map(clauseText).join(' and ')).join(', or ');
}
