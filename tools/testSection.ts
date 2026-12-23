/**
 * The test bonus section (ETH-302), for tests and `npm run sim -- --test-section`. It is never
 * part of the game: nothing under `src/` imports it. One hall round a block of rock (so there is a
 * loop), two guards from the floor's own pool and one single-use strongbox of gold, behind a test gate.
 */
import { BONUS_SECTIONS, defineBonusSection, defineEncounter, defineFeature, ENCOUNTERS, FEATURE_CACHE, FEATURES } from '../src/content';
import { canStandOn, encounterPart, monstersForDanger, newMonster, pickWeightedForDanger, SECTION_BUILDERS, Terrain } from '../src/sim';
import type { SectionDraft } from '../src/sim';

export const TEST_SECTION_ID = 'section.test_hall';
export const TEST_STRONGBOX_ID = 'encounter.test_strongbox';
export const TEST_STRONGBOX_GOLD = 25;
export const TEST_GATE_ID = 'feature.test_gate';

function buildHall(draft: SectionDraft): void {
  const { area, terrain } = draft;
  const right = area.x + area.w - 1;
  const bottom = area.y + area.h - 1;
  for (let y = area.y + 1; y < bottom; y++) {
    for (let x = area.x + 1; x < right; x++) {
      const block = x >= area.x + 5 && x < right - 4 && y >= area.y + 5 && y < bottom - 4;
      if (!block) terrain.set(x, y, Terrain.Floor);
    }
  }
  draft.features.push({ def: FEATURE_CACHE.id, pos: { x: right - 2, y: bottom - 2 }, feature: encounterPart(TEST_STRONGBOX_ID, 1) });
  const pool = monstersForDanger(draft.danger, draft.dungeon.ecology).filter((m) => canStandOn(m, Terrain.Floor));
  if (pool.length === 0) return;
  for (const pos of [{ x: right - 2, y: area.y + 2 }, { x: right - 3, y: bottom - 2 }]) {
    draft.spawns.push(newMonster(pickWeightedForDanger(pool, draft.danger, draft.rng, draft.dungeon.ecology), pos));
  }
}

/** Registers the test section, once. Each thread that generates floors must call it. */
export function registerTestSection(): void {
  if (BONUS_SECTIONS.has(TEST_SECTION_ID)) return;
  SECTION_BUILDERS.register({ id: 'builder.test_hall', name: 'Test hall', description: 'A hall round a block of rock.', tags: ['builder'], build: buildHall });
  if (!ENCOUNTERS.has(TEST_STRONGBOX_ID)) {
    defineEncounter({
      id: TEST_STRONGBOX_ID,
      name: 'Test strongbox',
      description: 'A strongbox with a little gold in it.',
      tags: ['test'],
      feature: FEATURE_CACHE.id,
      reach: 'adjacent',
      uses: 1,
      outcome: { kind: 'gold', amount: TEST_STRONGBOX_GOLD },
      verb: { base: 'open', present: 'opens', gerund: 'opening' },
    });
  }
  if (!FEATURES.has(TEST_GATE_ID)) {
    const sealed = { ch: '=', color: '#b08d57', bold: true };
    defineFeature({
      id: TEST_GATE_ID,
      name: 'Test gate',
      description: 'A plain barred gate used by the tests.',
      hint: 'Iron bars across a passage.',
      tags: ['gate'],
      glyph: sealed,
      states: { sealed, open: { ch: '_', color: '#b08d57' } },
    });
  }
  defineBonusSection({
    id: TEST_SECTION_ID,
    name: 'Test Hall',
    description: 'A sealed hall used by the tests.',
    tags: ['section'],
    size: { small: { w: 32, h: 20 }, large: { w: 44, h: 28 } },
    gate: TEST_GATE_ID,
    builder: 'builder.test_hall',
    reward: TEST_STRONGBOX_ID,
  });
}
