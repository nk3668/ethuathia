/**
 * Stat ids: the names every modifier, bundle and tooltip uses for an actor's numbers
 * (docs/ARCHITECTURE.md §2.2 and Contracts, "Stats").
 *
 * - ETH-057 builds `getStat(state, actor, stat)` on these ids: base value plus modifiers, with
 *   the source of each part for tooltips.
 * - ETH-033's attributes are not stats: they are inputs that derive these ids (e.g. a strength
 *   bonus becomes a `damage` modifier). A new stat id is added here, in one place.
 * - Content refers to stats by id string. Its validation checks those ids against `STAT_REFS`.
 */
import type { RefTarget } from '../../content';

/** Every stat, in display order. */
export const STAT_IDS = [
  /** Maximum hit points. Current HP stays on the actor part. */
  'hp',
  /** Maximum magic points. Current MP stays on the actor part. */
  'mp',
  /** Chance to hit. */
  'accuracy',
  /** Chance to avoid being hit. */
  'evasion',
  /** Damage dealt by an attack. */
  'damage',
  /** Damage taken off each hit. */
  'armor',
  /** Energy gained per tick (docs/ARCHITECTURE.md §3.3). */
  'speed',
  /** Field-of-view radius in tiles. */
  'sight',
  /** How much can be carried before being overloaded. */
  'carry',
  /** Tiles added to the range of a wielded bow or sling (ETH-201, Long Draw). 0 for most. */
  'range',
  /** Turns off the in-fight MP recovery interval (Measured Breath, ETH-203). Read by `regenMp`. */
  'mpRecovery',
  // Skills (ETH-081): each attribute's second job, a percent chance or share (`StatInfo.percent`).
  /** Chance to work out what an unknown item is (Wits). Read by identification (ETH-044). */
  'identify',
  /** Chance to notice a hidden trap in view (Wits). Read by traps (ETH-046). */
  'trapSpot',
  /** Share of a harmful status's turns shrugged off when it lands (Grit). */
  'statusResist',
  /** Chance to disarm a found trap (Finesse). Read by traps (ETH-046). */
  'disarm',
  /** Chance to break away from an adjacent enemy when fleeing (Finesse). */
  'flee',
  /** Chance to slip past a sleeping monster unheard (Finesse). Read by sleep wake checks (ETH-097). */
  'stealth',
  /** Chance to force a stuck or locked door (Brawn). Read once such doors exist. */
  'forceDoor',
  /** Extra HP restored from each heal received. */
  'healingReceived',
  /** The share of each heal that lands, in percent (ETH-140, Salted halves it). 100 for most. */
  'healingPercent',
] as const;

/** The skill stats (ETH-081): percent chances derived from attributes, shown apart from the core stats. */
export const SKILL_STAT_IDS = ['identify', 'trapSpot', 'statusResist', 'disarm', 'flee', 'stealth', 'forceDoor'] as const satisfies readonly StatId[];

/** The highest a skill chance can be: some risk always remains. Status resistance caps lower. */
export const SKILL_CAP = 95;

/** The most of a harmful status's turns Grit can shrug off, in percent. */
export const STATUS_RESIST_CAP = 75;

export type StatId = (typeof STAT_IDS)[number];

const STAT_SET: ReadonlySet<string> = new Set(STAT_IDS);

/** True if `value` is a stat id. */
export function isStatId(value: unknown): value is StatId {
  return typeof value === 'string' && STAT_SET.has(value);
}

/** The stat ids as a lookup for content validation: content refs of kind `stat` are checked here. */
export const STAT_REFS: RefTarget = { kind: 'stat', has: isStatId };

/** What the UI and `getStat` need to know about a stat. */
export interface StatInfo {
  /** Short label for tooltips and the Codex, e.g. "Max HP". */
  readonly label: string;
  /** One sentence for the tooltip. */
  readonly description: string;
  /** The value before any provider or bundle, unless the entity's `stats.base` sets one. */
  readonly base: number;
  /** The lowest value the stat can end at; the final value is clamped to it. */
  readonly min: number;
  /** The highest value the stat can end at, if it has a ceiling (the skill chances). */
  readonly max?: number;
  /** True for a percentage (the skills, ETH-081): displays add "%". */
  readonly percent?: boolean;
}

/** How far an actor sees before any modifiers (docs/ARCHITECTURE.md §3.7). */
export const BASE_SIGHT_RADIUS = 8;

/** Every stat's label, tooltip text, base value and minimum. */
export const STAT_INFO: Readonly<Record<StatId, StatInfo>> = {
  hp: { label: 'Max HP', description: 'Hit points when fully healed. At 0 HP an adventurer falls.', base: 0, min: 1 },
  mp: { label: 'Max MP', description: 'Magic points when fully rested, spent on spells and abilities.', base: 0, min: 0 },
  accuracy: { label: 'Accuracy', description: 'How likely an attack is to hit.', base: 0, min: 0 },
  evasion: { label: 'Evasion', description: 'How likely an attack against this actor is to miss.', base: 0, min: 0 },
  damage: { label: 'Damage', description: 'Damage dealt by an attack, before armor.', base: 0, min: 0 },
  armor: { label: 'Armor', description: 'Softens physical hits with diminishing returns: damage × 8 / (8 + armor), rounded down, minimum 1. Every 8 armor halves damage. Monster bolts and spells ignore armor. Gear adds to it, and so does Grit above 14.', base: 0, min: 0 },
  speed: { label: 'Speed', description: 'Energy gained each turn: 100 acts once a turn, 200 twice.', base: 0, min: 0 },
  sight: { label: 'Sight', description: 'How many tiles away this actor can see.', base: BASE_SIGHT_RADIUS, min: 0 },
  carry: { label: 'Carry', description: 'How much can be carried before being overloaded.', base: 0, min: 0 },
  range: {
    label: 'Shot range',
    description: 'Extra tiles a wielded bow or sling shoots, on top of the weapon’s own range. Does nothing for other weapons.',
    base: 0,
    min: 0,
  },
  mpRecovery: {
    label: 'MP recovery',
    description: 'Turns taken off the interval between MP points while a foe is in sight (8 turns without it, never fewer than 2).',
    base: 0,
    min: 0,
    max: 5,
  },
  identify: {
    label: 'Identify',
    description: 'Chance to work out what an unknown item is by studying it. Rises with Wits.',
    base: 0,
    min: 0,
    max: SKILL_CAP,
    percent: true,
  },
  trapSpot: {
    label: 'Trap spotting',
    description: 'Chance to notice a hidden trap within 4 tiles and in view, less the trap’s difficulty; a search adds 30. Rises with Wits.',
    base: 10,
    min: 0,
    max: SKILL_CAP,
    percent: true,
  },
  statusResist: {
    label: 'Status resistance',
    description: `Shortens most harmful statuses by this share of their turns (at least 1 turn left), or rolls at this chance to shrug off short control statuses whole. Rises with Grit, up to ${STATUS_RESIST_CAP}%.`,
    base: 0,
    min: 0,
    max: STATUS_RESIST_CAP,
    percent: true,
  },
  disarm: {
    label: 'Disarm',
    description: 'Chance to make a found trap safe in the one try it gets; a failure springs it. Rises with Finesse.',
    base: 20,
    min: 0,
    max: SKILL_CAP,
    percent: true,
  },
  flee: {
    label: 'Flee',
    description:
      'Chance to break away when fleeing from an enemy next to you. A failed attempt loses the turn. Fleeing from enemies further off always works. Rises with Finesse.',
    base: 40,
    min: 0,
    max: SKILL_CAP,
    percent: true,
  },
  stealth: {
    label: 'Stealth',
    description:
      'Cuts the chance that a sleeping monster wakes as you pass: each point of stealth takes that percent off every wake roll (the noise of a fight is too loud to hide). Rises with Finesse.',
    base: 0,
    min: 0,
    max: SKILL_CAP,
    percent: true,
  },
  forceDoor: {
    label: 'Force doors',
    description: 'Chance to force a stuck or locked door open with one shove. Rises with Brawn.',
    base: 0,
    min: 0,
    max: SKILL_CAP,
    percent: true,
  },
  healingReceived: {
    label: 'Healing received',
    description: 'Extra HP gained from each heal received.',
    base: 0,
    min: 0,
  },
  healingPercent: {
    label: 'Healing taken',
    description: 'The share of each heal that lands: 100% normally, 50% while Salted, rounded up so a heal of 1 HP still restores 1. Slow natural recovery is not a heal and is unaffected.',
    base: 100,
    min: 0,
    percent: true,
  },
};
