/**
 * For tests about how bonus sections behave, using the test section and its clones: hides the section
 * types the game itself registers from everything that lists them (`BONUS_SECTIONS.all()`, so floor
 * generation), or a floor could get one of those instead. Their defs can still be looked up by id.
 */
import { vi } from 'vitest';
import { BONUS_SECTIONS } from '../src/content';

/** Taken on import, before any test registers a type of its own. */
const shipped = new Set(BONUS_SECTIONS.all().map((def) => def.id));
const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);

export function hideShippedSections(): void {
  vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation(() => all().filter((def) => !shipped.has(def.id)));
}
