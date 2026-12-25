/**
 * Timed statuses (buffs and debuffs): a bundle that lasts a number of the holder's turns.
 * The sim applies, ticks and expires them (`src/sim/stats/statuses.ts`); this file is the data.
 *
 * Stacking is set per status def. Two applications are "the same type" when they share a
 * `group` (the status id unless set), so a small and a large food buff of one effect type can
 * share a group and refresh each other (ETH-054's rule), while different groups stack freely.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { bundleRefs, bundleSchema } from './bundles';
import type { Bundle } from './bundles';
import type { ContentKind } from './kind';
import { defShape, glyphSchema, idSchema, positiveInt } from './schema';
import type { Glyph } from './schema';

/**
 * What happens when a status is applied while one of the same group is active:
 *
 * - `refresh`: one at a time. The remaining turns become the longer of the two, and the stronger
 *   potency is kept (the new status replaces the old one if it is stronger).
 * - `extend`: one at a time. The new turns are added to the remaining turns; the stronger potency is kept.
 * - `stack`: each application is a separate instance with its own turns, up to `maxStacks`;
 *   beyond that the instance with the fewest turns left is replaced.
 */
export type StatusStacking = 'refresh' | 'extend' | 'stack';

/**
 * How the target's Status resistance applies when this harmful status lands (ETH-199, from ETH-182):
 *
 * - `shorten` (default): resistance trims turns (`resistedTurns`), leaving at least 1 turn.
 * - `avoid`: rolls once against the resistance percent to shrug the status off whole (catches 1-turn control).
 */
export type StatusResistMode = 'shorten' | 'avoid';

export interface StatusDef extends Def {
  /** What the status does while active. Its `modifiers` and `triggers` are scaled by potency. */
  readonly bundle: Bundle;
  readonly stacking: StatusStacking;
  /** Statuses with the same group are the same type for stacking. Defaults to the id. */
  readonly group?: string;
  /** For `stack`: how many instances can be active at once. Defaults to `DEFAULT_MAX_STACKS`. */
  readonly maxStacks?: number;
  /** A debuff. The UI colors it as danger (with a sign, never color alone). */
  readonly harmful: boolean;
  /** How Status resistance answers a harmful status (`'shorten'` if omitted). */
  readonly resist?: StatusResistMode;
  /**
   * The log line when it first takes hold, in place of the usual one, with `{name}` for the holder
   * (ETH-414). A refresh says nothing new; once it has lapsed and takes hold again, the line returns.
   */
  readonly newLine?: string;
  /** The badge shown on the party card. */
  readonly glyph: Glyph;
  /** While active the holder loses its turns (stun, ETH-195), or cannot use abilities/powers (`'abilities'`, ETH-199). */
  readonly disables?: true | 'abilities';
  /** While active the holder cannot move, swap, flee or take stairs, though it can still act (`Rooted`, ETH-199). */
  readonly immobilizes?: true;
  /** Absorbs incoming damage from `ActiveStatus.shield` before HP drops, then breaks (`Warded`, ETH-199). */
  readonly shield?: true;
  /**
   * A shield with no duration (`Bell ward`, ETH-306): it lasts until its pool is spent or the run ends.
   * Its `ActiveStatus.remaining` is 0, nothing ticks, cures, strips or renews it, and it absorbs after
   * the shields that run out by themselves. Needs `shield`.
   */
  readonly untilSpent?: true;
  /** Blows aimed at the holder redirect to its adjacent guard (`ActiveStatus.by`, `Guarded`, ETH-199). */
  readonly guards?: true;
  /** Monster AI override while active (`Taunted`, `Feared`, ETH-199). */
  readonly behavior?: 'taunt' | 'fear';
  /** Applied to the holder when this status runs out by itself (not when cured): the stun's brief immunity. */
  readonly then?: { readonly status: string; readonly turns: number };
  /** Status ids that stop this one from being applied while they are active. */
  readonly blockedBy?: readonly string[];
  /** Cleared automatically when the holder takes stairs to another floor (ETH-173). */
  readonly clearOnFloorChange?: true;
}

/** How many instances of a `stack` status can be active when its def doesn't say. */
export const DEFAULT_MAX_STACKS = 5;

export const STATUSES = new Registry<StatusDef>('status');

export const STATUS_KIND: ContentKind<StatusDef> = {
  registry: STATUSES,
  schema: z.strictObject({
    ...defShape('status'),
    bundle: bundleSchema,
    stacking: z.enum(['refresh', 'extend', 'stack']),
    group: idSchema('status').optional(),
    maxStacks: positiveInt.optional(),
    harmful: z.boolean(),
    resist: z.enum(['shorten', 'avoid']).optional(),
    glyph: glyphSchema,
    newLine: z.string().includes('{name}', { message: 'must name the holder with {name}' }).optional(),
    disables: z.union([z.literal(true), z.literal('abilities')]).optional(),
    immobilizes: z.literal(true).optional(),
    shield: z.literal(true).optional(),
    untilSpent: z.literal(true).optional(),
    guards: z.literal(true).optional(),
    behavior: z.enum(['taunt', 'fear']).optional(),
    then: z.strictObject({ status: idSchema('status'), turns: positiveInt }).optional(),
    blockedBy: z.array(idSchema('status')).min(1).optional(),
    clearOnFloorChange: z.literal(true).optional(),
  }),
  refs: (def) => [
    ...bundleRefs('bundle', def.bundle),
    ...(def.then === undefined ? [] : [{ path: 'then.status', kind: 'status', id: def.then.status }]),
    ...(def.blockedBy ?? []).map((id, i) => ({ path: `blockedBy[${i}]`, kind: 'status', id })),
  ],
  check: (defs) =>
    defs.flatMap((def) => [
      ...(!def.harmful && def.resist !== undefined ? [`status "${def.id}" sets resist="${def.resist}" on a helpful status`] : []),
      ...(def.untilSpent === true && def.shield !== true ? [`status "${def.id}" lasts until spent, so it needs "shield"`] : []),
    ]),
};

/** Registers a status def and returns it. Its shape is checked by `validateContent`. */
export function defineStatus(def: StatusDef): StatusDef {
  return STATUSES.register(def);
}

/** The stacking group of a status: its `group`, or its id. */
export function statusGroup(def: StatusDef): string {
  return def.group ?? def.id;
}

/** How Status resistance interacts with a harmful status (`'shorten'` if omitted). */
export function statusResistMode(def: StatusDef): StatusResistMode {
  return def.resist ?? 'shorten';
}

export const STATUS_HASTED = defineStatus({
  id: 'status.hasted',
  name: 'Hasted',
  description: 'Moving in a blur: acts half again as often. Reapplying refreshes the duration.',
  hint: 'A sudden quickening of breath and stride.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'speed', op: 'mul', value: 1.5 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '»', color: '#7fd1ff' },
});

export const STATUS_REGENERATING = defineStatus({
  id: 'status.regenerating',
  name: 'Regenerating',
  description: 'Wounds close on their own: heals 1 HP at the start of each turn. Reapplying refreshes the duration.',
  hint: 'Flesh that knits itself together turn by turn.',
  tags: ['buff'],
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'heal', amount: 1 }] }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '+', color: '#7bd88f' },
});

export const STATUS_POISONED = defineStatus({
  id: 'status.poisoned',
  name: 'Poisoned',
  description: 'Venom in the blood: loses 1 HP at the start of each turn. Each new dose stacks, up to 3.',
  hint: 'A burning venom that saps strength with every heartbeat.',
  tags: ['debuff'],
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'damage', amount: 1 }] }] },
  stacking: 'stack',
  maxStacks: 3,
  harmful: true,
  glyph: { ch: '!', color: '#a6e22e' },
});

/** From a fountain's bright water (ETH-072). */
export const STATUS_KEEN_EYED = defineStatus({
  id: 'status.keen_eyed',
  name: 'Keen-eyed',
  description: 'The dark seems thinner: sees 2 tiles further. Reapplying refreshes the duration.',
  hint: 'Eyes that pierce a few steps deeper into the gloom.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'sight', op: 'add', value: 2 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '^', color: '#9fd8ff' },
});

/** From a fountain's brackish water (ETH-072). */
export const STATUS_QUEASY = defineStatus({
  id: 'status.queasy',
  name: 'Queasy',
  description: 'A sour, rolling stomach: acts a little more slowly (speed ×0.85). Reapplying refreshes the duration.',
  hint: 'A turning stomach from foul water that slows the step.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'speed', op: 'mul', value: 0.85 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '~', color: '#b5a94a' },
});

export const STATUS_DAZZLED = defineStatus({
  id: 'status.dazzled',
  name: 'Dazzled',
  description: 'Spots before the eyes: sees 3 tiles less far. More of it lasts longer.',
  hint: 'Dancing spots that draw the darkness closer around the lantern.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'sight', op: 'add', value: -3 }] },
  stacking: 'extend',
  harmful: true,
  glyph: { ch: '*', color: '#f4d35e' },
});

/** A deeper shrink of the view than Dazzled: the Lamp-eater moth's hex (ETH-236), the Snuffer's, and others. */
export const STATUS_SNUFFED = defineStatus({
  id: 'status.snuffed',
  name: 'Snuffed',
  description: 'The light around you gutters out: sees 5 tiles less far. Reapplying refreshes the duration.',
  hint: 'The lamplight draws in until only a small circle of the dark is left.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'sight', op: 'add', value: -5 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '-', color: '#6b6b73' },
});

/** From the Weeping shade's hex (ETH-237): -2 accuracy is 10 points less hit chance (5 a point), a real but not crippling loss. */
export const STATUS_FALTERING = defineStatus({
  id: 'status.faltering',
  name: 'Faltering',
  description: 'Aim thrown off by a grieving chill: 2 less accuracy, so each blow has 10 points less chance to land. Reapplying refreshes the duration.',
  hint: 'A cold that settles behind the eyes and sets every swing slightly wide.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: -2 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: 'o', color: '#a89bd0' },
});

/**
 * Kilnmaster Orsolt's fed state (ETH-139): his own bundle applies it each turn while a flue of his group lives.
 * ETH-331 retains this as Orsolt's own damage and speed buff.
 */
export const STATUS_STOKED = defineStatus({
  id: 'status.stoked',
  name: 'Stoked',
  description:
    'Fed by the great kiln: +3 damage and acts a fifth more often. Kilnmaster Orsolt holds it for as long as one of his own ' +
    'flues lives, and loses it a turn or two after the last one falls. Reapplying refreshes the duration.',
  hint: 'A roar of furnace-heat that makes the heavy arm swing faster.',
  tags: ['buff'],
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 3 },
      { stat: 'speed', op: 'mul', value: 1.2 },
    ],
  },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '&', color: '#ff9a3c' },
});

/** The Orchard Queen's Dust veil (ETH-416): her own bundle applies it each turn while a cloud of her group lives. */
export const STATUS_VEILED = defineStatus({
  id: 'status.veiled',
  name: 'Veiled',
  description:
    'Wrapped in moth dust: +4 evasion, so blows and shots have 20 points less chance to land. What does not roll to hit ignores it. ' +
    'The Orchard Queen holds it while an Ashwing cloud of her group lives, and loses it within two turns of the last one falling. ' +
    'Reapplying refreshes the duration.',
  hint: 'A grey haze that blurs where a shape begins and ends.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 4 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: ':', color: '#cfc8b8' },
});

/** The Last Chandler below half HP (ETH-414): its own bundle applies it each turn while it is that hurt. */
export const STATUS_GUTTERING = defineStatus({
  id: 'status.guttering',
  name: 'Guttering',
  description:
    'The wax has run off and the flame climbs: 4 less armor, +2 damage and acts half again as often. The Last Chandler ' +
    'holds it while below half HP, and loses it within two turns if healed back above. Reapplying refreshes the duration.',
  hint: 'A flame that grows tall as the wax runs away from under it.',
  tags: ['buff'],
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: -4 },
      { stat: 'damage', op: 'add', value: 2 },
      { stat: 'speed', op: 'mul', value: 1.5 },
    ],
  },
  stacking: 'refresh',
  harmful: false,
  newLine: 'The wax runs off {name}, and the flame climbs.',
  glyph: { ch: '&', color: '#ffd36b' },
});

export const STATUS_EMBOLDENED = defineStatus({
  id: 'status.emboldened',
  name: 'Emboldened',
  description:
    'Spurred on by a companion: +1 accuracy and +1 damage. Monsters that tend their kin hand it out in a fight. ' +
    'Reapplying refreshes the duration.',
  hint: 'A fierce war-cry or chant that steadies the hand in battle.',
  tags: ['buff'],
  bundle: {
    modifiers: [
      { stat: 'accuracy', op: 'add', value: 1 },
      { stat: 'damage', op: 'add', value: 1 },
    ],
  },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '!', color: '#e8a33d' },
});

/** From a Thunderpod (ETH-195): the holder loses its turns, then is briefly immune (`status.steadied`). */
export const STATUS_STUNNED = defineStatus({
  id: 'status.stunned',
  name: 'Stunned',
  description:
    'Reeling and unable to act: loses its turns while it lasts. Status resistance can shrug it off whole. When it wears off the holder is Steadied for a while, so it cannot be stunned again at once. ' +
    'Reapplying refreshes the duration.',
  hint: 'A ringing in the skull that leaves the limbs deaf to orders.',
  tags: ['debuff'],
  bundle: {},
  stacking: 'refresh',
  harmful: true,
  resist: 'avoid',
  glyph: { ch: 'Z', color: '#c9a0ff' },
  disables: true,
  then: { status: 'status.steadied', turns: 6 },
  blockedBy: ['status.steadied'],
});

/** Follows a stun (ETH-195): nothing but protection against being stunned again. */
export const STATUS_STEADIED = defineStatus({
  id: 'status.steadied',
  name: 'Steadied',
  description: 'Just shaken off a stun: cannot be stunned again for a few turns, so a fight is never locked down for good. Other statuses still land.',
  hint: 'The head has cleared, and will not be rung twice so soon.',
  tags: [],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '=', color: '#9fb4c7' },
});

/** From Hobbling tar (ETH-195). */
export const STATUS_HOBBLED = defineStatus({
  id: 'status.hobbled',
  name: 'Hobbled',
  description: 'Feet caught fast, in tar, weed or a claw, or weighed down by a heavy censer: acts much more slowly (speed ×0.6). Reapplying refreshes the duration.',
  hint: 'Every step drags against something clinging.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'speed', op: 'mul', value: 0.6 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '~', color: '#6b5a8a' },
});

// ---------------------------------------------------------------------------------------------
// Class ability statuses (ETH-199)

/** Potency-scaled heal over time (e.g. Spring Rain at potency 2 heals 2 HP/turn), separate from Regenerating. */
export const STATUS_RENEWING = defineStatus({
  id: 'status.renewing',
  name: 'Renewing',
  description:
    'Soothing magic mends wounds each turn: heals 1 HP at turn start (scaled by the caster’s power). Reapplying refreshes the duration and keeps the stronger strength.',
  hint: 'A steady tide of mending that closes cuts beat by beat.',
  tags: ['buff'],
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'heal', amount: 1 }] }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '+', color: '#6fcf97' },
});

export const STATUS_BURNING = defineStatus({
  id: 'status.burning',
  name: 'Burning',
  description: 'Wreathed in stubborn flame: loses 2 HP at the start of each turn. Reapplying refreshes the duration.',
  hint: 'Fierce sparks that keep biting until they burn out.',
  tags: ['debuff'],
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'damage', amount: 2 }] }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '^', color: '#f08040' },
});

export const STATUS_BLEEDING = defineStatus({
  id: 'status.bleeding',
  name: 'Bleeding',
  description: 'Open wounds drain strength: loses 1 HP at the start of each turn. Each fresh cut stacks, up to 5.',
  hint: 'A ragged gash that worsens with every fresh strike.',
  tags: ['debuff'],
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'damage', amount: 1 }] }] },
  stacking: 'stack',
  maxStacks: 5,
  harmful: true,
  glyph: { ch: '%', color: '#d9534f' },
});

export const STATUS_WARDED = defineStatus({
  id: 'status.warded',
  name: 'Warded',
  description: 'Sheathed in a protective barrier that absorbs incoming damage before HP falls, shattering once spent. Reapplying keeps the stronger barrier and longer duration.',
  hint: 'A shimmering shell that drinks the first blows.',
  tags: ['buff'],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: 'O', color: '#6fb7e8' },
  shield: true,
});

export const STATUS_GUARDED = defineStatus({
  id: 'status.guarded',
  name: 'Guarded',
  description: 'Covered by a stalwart companion: blows aimed at this adventurer strike the adjacent guard instead.',
  hint: 'A heavy shield raised across an ally’s blind side.',
  tags: ['buff'],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: ']', color: '#8fb8de' },
  guards: true,
});

export const STATUS_TAUNTED = defineStatus({
  id: 'status.taunted',
  name: 'Taunted',
  description:
    'Baited into tunnel vision: attacks and pursues only the taunter while it lives (creatures only). Status resistance can shrug it off whole. When it wears off the target becomes Wary for 4 turns and cannot be taunted again at once.',
  hint: 'Blind fury aimed at a single foe.',
  tags: ['debuff'],
  bundle: {},
  stacking: 'refresh',
  harmful: true,
  resist: 'avoid',
  glyph: { ch: '!', color: '#e86a4a' },
  behavior: 'taunt',
  then: { status: 'status.wary', turns: 4 },
  blockedBy: ['status.wary'],
});

export const STATUS_WARY = defineStatus({
  id: 'status.wary',
  name: 'Wary',
  description: 'On guard against provocation: cannot be Taunted for a few turns. Other statuses still land.',
  hint: 'Cool-headed enough not to fall for the same jeer twice.',
  tags: [],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '=', color: '#9fb4c7' },
});

export const STATUS_FEARED = defineStatus({
  id: 'status.feared',
  name: 'Feared',
  description:
    'Driven by panic: flees from what terrified it and cowers if cornered (creatures and adventurers; a possessed adventurer keeps your commands). Status resistance can shrug it off whole. When it wears off the target becomes Resolved for 6 turns and cannot be feared again at once.',
  hint: 'Cold terror that scatters discipline.',
  tags: ['debuff'],
  bundle: {},
  stacking: 'refresh',
  harmful: true,
  resist: 'avoid',
  glyph: { ch: '?', color: '#c988e8' },
  behavior: 'fear',
  then: { status: 'status.resolved', turns: 6 },
  blockedBy: ['status.resolved'],
});

export const STATUS_RESOLVED = defineStatus({
  id: 'status.resolved',
  name: 'Resolved',
  description: 'Steeled after shaking off fear: cannot be Feared again for a few turns. Other statuses still land.',
  hint: 'Breath steadied, nerves hardened against terror.',
  tags: [],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '=', color: '#9fb4c7' },
});

export const STATUS_ROOTED = defineStatus({
  id: 'status.rooted',
  name: 'Rooted',
  description:
    'Pinned in place: cannot move, swap places, flee or take stairs, though it can still fight and act from its tile. Status resistance can shrug it off whole. When it wears off the target becomes Sure-footed for 6 turns.',
  hint: 'Something holds the boots fast to the stone.',
  tags: ['debuff'],
  bundle: {},
  stacking: 'refresh',
  harmful: true,
  resist: 'avoid',
  glyph: { ch: '#', color: '#8c6d46' },
  immobilizes: true,
  then: { status: 'status.sure_footed', turns: 6 },
  blockedBy: ['status.sure_footed'],
});

export const STATUS_SURE_FOOTED = defineStatus({
  id: 'status.sure_footed',
  name: 'Sure-footed',
  description: 'Freed from binding snares: cannot be Rooted again for a few turns. Other statuses still land.',
  hint: 'Light-footed and watching the ground ahead.',
  tags: [],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '=', color: '#9fb4c7' },
});

export const STATUS_CHILLED = defineStatus({
  id: 'status.chilled',
  name: 'Chilled',
  description: 'Numbed by biting cold: acts more slowly (speed ×0.7). Reapplying refreshes the duration.',
  hint: 'Frost creeping up the limbs, slowing every stride.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'speed', op: 'mul', value: 0.7 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '*', color: '#85d6ff' },
});

/** From a Dustcap's drowsing spores (ETH-235). */
export const STATUS_DROWSY = defineStatus({
  id: 'status.drowsy',
  name: 'Drowsy',
  description: 'Slowed by drifting spores: acts more slowly (speed ×0.75). Reapplying refreshes the duration.',
  hint: 'A heavy, drowsy fog that makes every step come slow.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'speed', op: 'mul', value: 0.75 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: 'z', color: '#c9b98a' },
});

export const STATUS_WEAKENED = defineStatus({
  id: 'status.weakened',
  name: 'Weakened',
  description: 'Sapped of force: deals 2 less damage with attacks. Reapplying refreshes the duration.',
  hint: 'Arms grown heavy so every swing lands dull.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: -2 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '-', color: '#c48a6b' },
});

export const STATUS_EXPOSED = defineStatus({
  id: 'status.exposed',
  name: 'Exposed',
  description: 'Guard and armor battered open: −1 armor per stack, up to 2 stacks.',
  hint: 'A cracked plate or open stance begging for another blow.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'armor', op: 'add', value: -1 }] },
  stacking: 'stack',
  maxStacks: 2,
  harmful: true,
  glyph: { ch: '/', color: '#e3706b' },
});

export const STATUS_FORTIFIED = defineStatus({
  id: 'status.fortified',
  name: 'Fortified',
  description: 'Braced behind raised guard: +1 armor (scaled by potency). Reapplying refreshes the duration.',
  hint: 'Shoulders set and shield locked tight.',
  tags: ['buff'],
  bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }] },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '[', color: '#a8c7e0' },
});

export const STATUS_INSPIRED = defineStatus({
  id: 'status.inspired',
  name: 'Inspired',
  description: 'Rallied in battle: +1 accuracy and +1 damage (scaled by potency). Reapplying refreshes the duration.',
  hint: 'A battle cry that sharpens aim and stroke alike.',
  tags: ['buff'],
  bundle: {
    modifiers: [
      { stat: 'accuracy', op: 'add', value: 1 },
      { stat: 'damage', op: 'add', value: 1 },
    ],
  },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '^', color: '#f0c94d' },
});

export const STATUS_SILENCED = defineStatus({
  id: 'status.silenced',
  name: 'Silenced',
  description:
    'Voice and focus choked off: cannot use abilities or monster powers. Status resistance can shrug it off whole. When it wears off the target becomes Clear-voiced for 6 turns and cannot be silenced again at once.',
  hint: 'A hush that snaps chants and incantations in the throat.',
  tags: ['debuff'],
  bundle: {},
  stacking: 'refresh',
  harmful: true,
  resist: 'avoid',
  glyph: { ch: 'x', color: '#9a8ec2' },
  disables: 'abilities',
  then: { status: 'status.clear_voiced', turns: 6 },
  blockedBy: ['status.clear_voiced'],
});

export const STATUS_CLEAR_VOICED = defineStatus({
  id: 'status.clear_voiced',
  name: 'Clear-voiced',
  description: 'Recovered from silence: cannot be Silenced again for a few turns. Other statuses still land.',
  hint: 'Throat cleared, words and focus ringing true.',
  tags: [],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '=', color: '#9fb4c7' },
});

/** From the Brineveil's and the Reliquarian's Salting (ETH-140): halves the healing the afflicted receives. */
export const STATUS_SALTED = defineStatus({
  id: 'status.salted',
  name: 'Salted',
  description: 'A wound that will not close: each heal restores half as much (rounded up, so a 1 HP heal still restores 1). Spells, potions, wells, clouds and eaten corpses are all halved; slow natural recovery is not. Reapplying refreshes the duration.',
  hint: 'Brine rubbed into every wound, so that mending takes half.',
  tags: ['debuff'],
  bundle: { modifiers: [{ stat: 'healingPercent', op: 'mul', value: 0.5 }] },
  stacking: 'refresh',
  harmful: true,
  glyph: { ch: '%', color: '#e6e6df' },
});
