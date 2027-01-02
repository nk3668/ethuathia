/**
 * What is said about one adventurer (ETH-068): who is on the roster, who leaves it first, their
 * title and their epitaph. Pure record helpers with no profile, so the `adventurers` slice and its
 * migration use them as `roster.ts` does. Text comes from `textRng`, seeded by the record id, so it
 * never draws from a sim stream and the same record always gets the same words.
 */
import { CLASSES, generateText, GRAMMAR_EPITAPH, GRAMMAR_TITLE, RACES } from '../content';
import { textRng } from '../core';
import { idNumber } from './adventurers';
import type { AdventurerRecord } from './slices/adventurers';

/** The survived run that earns a title. */
export const TITLE_RUNS = 5;

/** The longest title and epitaph a record holds. */
export const MAX_TITLE = 200;
export const MAX_EPITAPH = 600;

/** On the roster: alive, not retired, and back from at least one run. A recruit who never finished one isn't. */
export function isRosterRecord(record: AdventurerRecord): boolean {
  return record.status === 'active' && record.history.runs > 0;
}

/**
 * Sort order for who leaves a full roster, first to leave first: the fewest survived runs, then the
 * lower peak level, then the newer recruit.
 */
export function leavingOrder(a: AdventurerRecord, b: AdventurerRecord): number {
  return a.history.runs - b.history.runs || a.peakLevel - b.peakLevel || idNumber(b.id) - idNumber(a.id);
}

const className = (id: string): string => (CLASSES.has(id) ? CLASSES.get(id).name : 'Adventurer');
const raceName = (id: string): string => (RACES.has(id) ? RACES.get(id).name : 'Unknown');

/** The title `record` earns, e.g. "Mira the Unbroken". */
export function titleFor(record: AdventurerRecord): string {
  const vars = { name: record.name, class: className(record.classId), race: raceName(record.raceId) };
  return generateText(GRAMMAR_TITLE.id, textRng(idNumber(record.id), 'title'), vars).slice(0, MAX_TITLE);
}

/** The epitaph for a fallen `record`, by plain name, from the death as it was recorded. */
export function epitaphFor(record: AdventurerRecord): string {
  const vars = {
    name: record.name,
    class: className(record.classId),
    race: raceName(record.raceId),
    depth: Math.max(1, record.death?.depth ?? 1),
    how: record.death?.cause || 'fell',
  };
  return generateText(GRAMMAR_EPITAPH.id, textRng(idNumber(record.id), 'epitaph'), vars).slice(0, MAX_EPITAPH);
}
