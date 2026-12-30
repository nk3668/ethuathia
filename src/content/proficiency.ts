/**
 * Equipment training (ETH-035): how well an adventurer wields a gear family. A class is trained in some
 * families (`ClassDef.proficiencies`), and a race has an aptitude for a few (`RaceDef.aptitudes`: gifted
 * `1`, poor `-1`). The steps add up to a level on one ladder, and the level says how much of an item's
 * bonuses the wearer gets (`src/sim/items/training.ts`):
 *
 * | Level | Name      | Effect                                                        |
 * |-------|-----------|---------------------------------------------------------------|
 * | +1    | Gifted    | full bonuses, and +1 Accuracy (weapons) or +1 Evasion (armor) |
 * | 0     | Trained   | full bonuses                                                  |
 * | -1    | Untrained | half of each bonus, flat ones rounded down                    |
 * | -2    | Unfit     | no bonuses                                                    |
 *
 * `trainingLevel` returns its parts, each credited to a source, so a tooltip says where the level
 * comes from. A new source (a talent node, a heirloom) is one more part; races' rule traits (ETH-179)
 * sit beside `aptitudes` and do not touch this.
 */
import type { GearFamily } from './itemTypes';
import { CLASSES } from './classes';
import { RACES } from './races';

/** Where an adventurer stands with a gear family: -2 to +1. */
export type TrainingLevel = -2 | -1 | 0 | 1;

export const TRAINING_LEVEL_NAMES: Readonly<Record<TrainingLevel, string>> = { 1: 'Gifted', 0: 'Trained', [-1]: 'Untrained', [-2]: 'Unfit' };

/** What each level means, for tooltips and the Codex. */
export const TRAINING_LEVEL_TEXT: Readonly<Record<TrainingLevel, string>> = {
  1: 'full bonuses, and +1 Accuracy (weapons) or +1 Evasion (armor)',
  0: 'full bonuses',
  [-1]: 'half of each bonus (flat ones rounded down); drawbacks in full',
  [-2]: 'no bonuses at all; drawbacks in full',
};

/** One step of training and where it comes from. */
export interface TrainingPart {
  /** Content id of the class or race that gives it. */
  readonly source: string;
  /** "Vanguard: not trained", "Fenling: poor". */
  readonly label: string;
  /** `0` or `-1` for the class, `1` or `-1` for a race. */
  readonly step: number;
}

export interface Training {
  readonly level: TrainingLevel;
  readonly parts: readonly TrainingPart[];
}

/** The lowest and highest level on the ladder. */
export const MIN_TRAINING = -2;
export const MAX_TRAINING = 1;

/** The level a list of steps adds up to, clamped to the ladder. */
export function levelOf(parts: readonly Pick<TrainingPart, 'step'>[]): TrainingLevel {
  const sum = parts.reduce((total, p) => total + p.step, 0);
  return Math.max(MIN_TRAINING, Math.min(MAX_TRAINING, sum)) as TrainingLevel;
}

/** True if the class is trained in `family` (gear with no family is worn by everyone). */
export function classTrainedIn(classId: string, family: GearFamily | undefined): boolean {
  return family === undefined || (CLASSES.has(classId) && CLASSES.get(classId).proficiencies.includes(family));
}

/** How trained an adventurer of `classId` and `raceId` is with `family`. Gear with no family is always trained. */
export function trainingLevel(classId: string, raceId: string, family: GearFamily | undefined): Training {
  if (family === undefined) return { level: 0, parts: [] };
  const parts: TrainingPart[] = [];
  if (CLASSES.has(classId)) {
    const cls = CLASSES.get(classId);
    const trained = cls.proficiencies.includes(family);
    parts.push({ source: cls.id, label: `${cls.name}: ${trained ? 'trained' : 'not trained'}`, step: trained ? 0 : -1 });
  }
  if (RACES.has(raceId)) {
    const race = RACES.get(raceId);
    const aptitude = race.aptitudes?.[family];
    if (aptitude !== undefined) parts.push({ source: race.id, label: `${race.name}: ${aptitude > 0 ? 'gifted' : 'poor'}`, step: aptitude });
  }
  return { level: levelOf(parts), parts };
}
