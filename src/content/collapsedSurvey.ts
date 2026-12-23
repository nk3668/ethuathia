/**
 * The Collapsed Survey (ETH-307, docs/design/m56-bonus-sections.html): a bonus section with a rubble
 * gallery leading to a lost expedition's camp. Stepping into the camp springs an ambush of rubble
 * burrowers, and the notes in its middle map the floor below. Its layout builder is sim code
 * (`src/sim/floors/collapsedSurvey.ts`).
 */
import { defineBonusSection } from './bonusSections';
import { defineEncounter } from './encounters';
import { defineFeature } from './features';
import { defineMonster } from './monsters';
import type { Glyph } from './schema';

/** Chart Fragments the notes pay: the most of any section's reward. */
export const SURVEY_FRAGMENTS = 12;

/** Burrowers that come out of the walls of the smallest camp; the number grows with `draft.scale`. */
export const SURVEY_BURROWERS = 4;

const GATE_SEALED: Glyph = { ch: '÷', color: '#d9b46c', bold: true };

export const FEATURE_SURVEY_STAKE = defineFeature({
  id: 'feature.survey_stake',
  name: 'Survey stake',
  description:
    'A collapse shored up with old timber, with a lost expedition’s survey stake driven into the floor in front of it. ' +
    'Behind it lies a Collapsed Survey: a gallery choked with rubble, and at its end the expedition’s camp. ' +
    'It stays shut without the guild’s Survey Ledger.',
  hint: 'Timber shoring over fallen rock, and a surveyor’s stake with its rag still tied on.',
  tags: ['gate'],
  glyph: GATE_SEALED,
  states: { sealed: GATE_SEALED, open: { ch: 'º', color: '#9a8560' } },
});

const NOTES_READY: Glyph = { ch: '¿', color: '#f0e2b6', bold: true };

export const FEATURE_SURVEY_NOTES = defineFeature({
  id: 'feature.survey_notes',
  name: 'Survey notes',
  description:
    'The lost expedition’s notes, lying in the middle of their camp. Read them from beside them, once: they chart the ' +
    `floor below and hold ${SURVEY_FRAGMENTS} Chart Fragments for the run’s earnings. On that floor the map then shows ` +
    'the walls, floors, doors, both stairs and any gate, dimmed and dotted until your own eyes have seen them. It shows ' +
    'no creature, item or anything else, and nothing deeper.',
  hint: 'A surveyor’s field book, weighted down with a stone.',
  tags: ['notes'],
  glyph: NOTES_READY,
  states: { ready: NOTES_READY, spent: { ch: '_', color: '#8a8166' } },
});

export const ENCOUNTER_SURVEY_NOTES = defineEncounter({
  id: 'encounter.survey_notes',
  name: FEATURE_SURVEY_NOTES.name,
  description:
    `Read the notes you are standing beside. They map the floor below and pay ${SURVEY_FRAGMENTS} Chart Fragments. ` +
    'They can be read once.',
  tags: ['notes'],
  feature: FEATURE_SURVEY_NOTES.id,
  reach: 'adjacent',
  uses: 1,
  plural: true,
  outcome: {
    kind: 'all',
    outcomes: [{ kind: 'mapNextFloor' }, { kind: 'fragments', amount: SURVEY_FRAGMENTS }],
  },
  verb: { base: 'read', present: 'reads', gerund: 'reading' },
  spent: { reason: 'have been read', log: 'have been read' },
});

export const MONSTER_RUBBLE_BURROWER = defineMonster({
  id: 'monster.rubble_burrower',
  family: 'family.vermin',
  name: 'Rubble burrower',
  description:
    'A blunt, plated digger as long as a dog, which lies still inside fallen rock until it hears feet close by. ' +
    'Found only in a Collapsed Survey, where it is as hard as the floor it dug into.',
  hint: 'A blunt, plated digger that can make its way through solid rock.',
  tags: ['beast'],
  glyph: { ch: 'w', color: '#9c7a4f' },
  stats: { hp: 9, damage: 1, accuracy: 2, evasion: 0, armor: 1, speed: 90 },
  role: 'brute',
  // Its numbers are for Danger 2; the ambush scales it up to the floor's (`scaledToDanger`).
  danger: { min: 1, peak: 2, max: 3 },
  weight: 1,
  threat: 3,
  handPlaced: true,
  section: 'section.collapsed_survey',
});

export const SECTION_COLLAPSED_SURVEY = defineBonusSection({
  id: 'section.collapsed_survey',
  name: 'Collapsed Survey',
  description: 'A rubble gallery behind a shored collapse, with a lost expedition’s camp and notes at its end.',
  tags: ['section'],
  size: { small: { w: 40, h: 16 }, large: { w: 54, h: 22 } },
  gate: FEATURE_SURVEY_STAKE.id,
  builder: 'builder.collapsed_survey',
  reward: ENCOUNTER_SURVEY_NOTES.id,
  needsNextFloor: true,
  ambush: { monster: MONSTER_RUBBLE_BURROWER.id, count: SURVEY_BURROWERS },
});
