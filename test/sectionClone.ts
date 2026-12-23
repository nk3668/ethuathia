/** Stand-in section types for tests: clones of the test hall in tools/testSection.ts, each behind a gate of its own. */
import { BONUS_SECTIONS, defineBonusSection, defineFeature, FEATURES } from '../src/content';
import { TEST_GATE_ID, TEST_SECTION_ID } from '../tools/testSection';

/** Registers `id` (`section.*`) with its own copy of the test gate, since no two types share one (ETH-303). Needs `registerTestSection` first. */
export function cloneTestSection(id: string, name: string): void {
  if (BONUS_SECTIONS.has(id)) return; // The game has registered that type itself, which does as well.
  const gate = `feature.${id.slice('section.'.length)}_gate`;
  defineFeature({ ...FEATURES.get(TEST_GATE_ID), id: gate });
  defineBonusSection({ ...BONUS_SECTIONS.get(TEST_SECTION_ID), id, name, gate });
}
