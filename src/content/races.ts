/**
 * Adventurer races: the folk an adventurer was born to. A race adjusts the class's starting
 * attributes (ETH-033) and sets the adventurer's speed (the `stats.class_race` and
 * `stats.attributes` providers in `src/sim/stats/`).
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { attributeBonusSchema } from './attributes';
import type { AttributeId } from './attributes';
import { GEAR_FAMILIES } from './itemTypes';
import type { GearFamily } from './itemTypes';
import type { ContentKind } from './kind';
import { defShape, positiveInt } from './schema';

/**
 * Rule-changing traits carried by a race (ETH-179). Sit beside `aptitudes` without touching
 * `src/content/proficiency.ts`.
 */
export const RACE_TRAITS = ['no_healing_potions', 'consumes_corpses'] as const;
export type RaceTrait = (typeof RACE_TRAITS)[number];

/** Display and tooltip text for each race trait. */
export interface RaceTraitInfo {
  readonly id: RaceTrait;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
}

export const RACE_TRAIT_INFO: Readonly<Record<RaceTrait, RaceTraitInfo>> = {
  no_healing_potions: {
    id: 'no_healing_potions',
    name: 'Refuses healing potions',
    shortLabel: 'No healing potions',
    description:
      'Cannot drink healing potions; unknown healing vials are wasted when tasted. Class heals, scrolls, food and fountains still work.',
  },
  consumes_corpses: {
    id: 'consumes_corpses',
    name: 'Consumes the fallen',
    shortLabel: 'Consumes corpses',
    description:
      'Living foes leave fresh bodies that decay over time. Can spend a turn on or beside a body to consume it and mend wounds.',
  },
};

export interface RaceDef extends Def {
  /** Added to the class's starting attributes; may be negative. Attributes left out get 0. */
  readonly attributes: Readonly<Partial<Record<AttributeId, number>>>;
  /** Energy gained per tick; 100 acts once a turn (docs/ARCHITECTURE.md §3.3). */
  readonly speed: number;
  /**
   * Aptitudes for gear families (ETH-035): `1` gifted, `-1` poor. Each moves the adventurer one step on
   * the training ladder (`src/content/proficiency.ts`), on top of the class. Families left out get 0.
   */
  readonly aptitudes?: Readonly<Partial<Record<GearFamily, 1 | -1>>>;
  /** Rule-changing racial traits (ETH-179). */
  readonly traits?: readonly RaceTrait[];
}

export const RACES = new Registry<RaceDef>('race');

export const RACE_KIND: ContentKind<RaceDef> = {
  registry: RACES,
  schema: z.strictObject({
    ...defShape('race'),
    attributes: attributeBonusSchema,
    speed: positiveInt,
    aptitudes: z.partialRecord(z.enum(GEAR_FAMILIES), z.union([z.literal(1), z.literal(-1)])).optional(),
    traits: z
      .array(z.enum(RACE_TRAITS))
      .refine((list) => new Set(list).size === list.length, 'duplicate race trait')
      .optional(),
  }),
};

/** True when `raceId` is a known race carrying `trait` (ETH-179). */
export function raceHasTrait(raceId: string, trait: RaceTrait): boolean {
  return RACES.has(raceId) && (RACES.get(raceId).traits?.includes(trait) ?? false);
}

/** Registers a race def and returns it. Its shape is checked by `validateContent`. */
export function defineRace(def: RaceDef): RaceDef {
  return RACES.register(def);
}

export const RACE_HUMAN = defineRace({
  id: 'race.human',
  name: 'Human',
  description:
    'Restless folk from the river towns, quick to learn and slow to give up. They have no great gift, ' +
    'and no great failing either.',
  hint: 'Restless river-town folk who turn their hand to any trade.',
  tags: [],
  attributes: { brawn: 1, finesse: 1, wits: 1, grit: 1 },
  speed: 100,
});

export const RACE_STONEKIN = defineRace({
  id: 'race.stonekin',
  name: 'Stonekin',
  description:
    'Hill-dwellers who quarry their homes from the mountain and seem half quarried themselves. Slow to move ' +
    'and slower to fall.',
  hint: 'Stone-boned folk who take a long time to fall over.',
  tags: [],
  // +8 points where the Human has +4: the 90 speed costs a tenth of its turns (ETH-160, ETH-177 balance).
  attributes: { brawn: 3, finesse: 1, grit: 4 },
  speed: 90,
  // Quarried frames carry plate; stubby hands are poor with a bow (ETH-035).
  aptitudes: { heavy: 1, bow: -1 },
});

export const RACE_FENLING = defineRace({
  id: 'race.fenling',
  name: 'Fenling',
  description: 'Small, sharp-eyed folk of the reed marshes, quick on their feet and quicker to notice.',
  hint: 'Marsh folk who see the snare before they step in it.',
  tags: [],
  attributes: { brawn: -2, finesse: 2, wits: 2, grit: -1 },
  speed: 110,
  // Small and sharp-eyed: good with sling and bow, swamped by plate (ETH-035).
  aptitudes: { sling: 1, bow: 1, heavy: -1 },
});

export const RACE_BRIARFOLK = defineRace({
  id: 'race.briarfolk',
  name: 'Briarfolk',
  description:
    'Tall, lean folk of the deep briar-woods, bound to the old bargain of root and marrow. Alchemical healing draughts ' +
    'turn sour in their throats; instead they draw strength straight from the warm fallen.',
  hint: 'Deep-wood folk who refuse healing vials and mend their wounds from the fallen.',
  tags: [],
  attributes: { finesse: 2, wits: 2 },
  speed: 100,
  aptitudes: { bow: 1, light: 1, heavy: -1 },
  traits: ['no_healing_potions', 'consumes_corpses'],
});
