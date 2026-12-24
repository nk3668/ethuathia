/**
 * The Ember Glassworks (ETH-311, docs/design/m56-bonus-sections.html): a bonus section of two
 * catwalks over a field of fire vents, with raised hearth-piers in it and a brazier at the far end.
 * Its guards are the floor's own monsters, ember-touched. Its layout builder is sim code
 * (`src/sim/floors/emberGlassworks.ts`), and what a vent does is `src/sim/vents.ts`.
 */
import { defineBonusSection } from './bonusSections';
import { defineEncounter } from './encounters';
import { defineFeature } from './features';
import { defineMonsterTemplate, FIRE_WALKER_TAG } from './monsterTemplates';
import type { Glyph } from './schema';
import { defineStatus, STATUS_BURNING } from './statuses';

/** Chart Fragments the brazier pays. */
export const BRAZIER_FRAGMENTS = 7;
/** Turns Hearth-Kindled lasts. */
export const HEARTH_TURNS = 150;
/** Turns of Burning from an ember-touched blow or a Cinder Flare. */
export const EMBER_BURN_TURNS = 2;
export const CINDER_FLARE_TURNS = 3;

export const STATUS_HEARTH_KINDLED = defineStatus({
  id: 'status.hearth_kindled',
  name: 'Hearth-Kindled',
  description:
    'Lantern-fire carried out of the glassworks: heavier and surer blows, quicker feet and a longer view. It lasts ' +
    `${HEARTH_TURNS} turns, through stairs and floors, beside any food or other buff.`,
  hint: 'A warm glow that stays with whoever stood by the brazier.',
  tags: ['buff'],
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 2 },
      { stat: 'accuracy', op: 'add', value: 1 },
      { stat: 'speed', op: 'mul', value: 1.15 },
      { stat: 'sight', op: 'add', value: 2 },
    ],
  },
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '*', color: '#ffb347' },
});

const CINDER_FLARE = {
  kind: 'createZone',
  name: 'Cinder Flare',
  radius: 1,
  turns: CINDER_FLARE_TURNS,
  affects: 'foes',
  effects: [{ kind: 'applyStatus', status: STATUS_BURNING.id, turns: EMBER_BURN_TURNS }],
} as const;

export const TEMPLATE_EMBER_TOUCHED = defineMonsterTemplate({
  id: 'template.ember_touched',
  name: 'Ember-touched',
  description:
    `Glass-furnace heat lives under its hide. Its blows set the one struck Burning for ${EMBER_BURN_TURNS} turns, and it ` +
    'vents a Cinder Flare where it stands at its first blow given or taken, and again when it first drops below half HP. ' +
    'Fire vents do not burn it, and it crosses them as plain floor. Only the guards of an Ember Glassworks carry it.',
  hint: 'Skin cracked like cooling glass, orange light moving underneath.',
  tags: ['trait', FIRE_WALKER_TAG],
  prefix: 'Ember-touched',
  bundle: {
    triggers: [
      { on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: STATUS_BURNING.id, turns: EMBER_BURN_TURNS, to: 'other' }] },
      { on: 'trigger.first_blow', effects: [CINDER_FLARE] },
      { on: 'trigger.below_half', effects: [CINDER_FLARE] },
    ],
  },
  threatMul: 1.5,
  lootTier: 1,
  weight: 1,
  glyphTint: '#ff8a3d',
  section: 'section.ember_glassworks',
});

const GATE_SEALED: Glyph = { ch: 'Æ', color: '#c96f4a', bold: true };

export const FEATURE_FURNACE_SHUTTER = defineFeature({
  id: 'feature.furnace_shutter',
  name: 'Furnace shutter',
  description:
    'A soot-blackened iron shutter barred with damper-rods. Behind it lies an Ember Glassworks: two catwalks over a ' +
    'field of fire vents, hearth-piers standing in it, and a brazier at the far end. It stays shut without the guild’s ' +
    'Flue Charts.',
  hint: 'Black iron, warm to the touch, barred with long rods.',
  tags: ['gate'],
  glyph: GATE_SEALED,
  states: { sealed: GATE_SEALED, open: { ch: 'æ', color: '#8f5a45' } },
});

const BRAZIER_LIT: Glyph = { ch: 'Û', color: '#ff9a3c', bold: true };

export const FEATURE_EVER_BURNING_BRAZIER = defineFeature({
  id: 'feature.ever_burning_brazier',
  name: 'Ever-Burning Brazier',
  description:
    'A brazier on the furnace deck of an Ember Glassworks that has not gone out in all the years since. Use it from ' +
    'beside it, once: every living party member on the floor is cleared of harmful statuses and gains Hearth-Kindled ' +
    `for ${HEARTH_TURNS} turns, and the run earns ${BRAZIER_FRAGMENTS} Chart Fragments.`,
  hint: 'A steady fire in an iron bowl, with nothing feeding it.',
  tags: ['brazier'],
  glyph: BRAZIER_LIT,
  states: { ready: BRAZIER_LIT, spent: { ch: 'û', color: '#8a6a55' } },
});

export const ENCOUNTER_EVER_BURNING_BRAZIER = defineEncounter({
  id: 'encounter.ever_burning_brazier',
  name: FEATURE_EVER_BURNING_BRAZIER.name,
  description:
    'Warm yourselves at the brazier you are standing beside. It clears harmful statuses from every living party member ' +
    `on the floor, gives each Hearth-Kindled for ${HEARTH_TURNS} turns and pays ${BRAZIER_FRAGMENTS} Chart Fragments. ` +
    'It can be used once.',
  tags: ['brazier'],
  feature: FEATURE_EVER_BURNING_BRAZIER.id,
  reach: 'adjacent',
  uses: 1,
  outcome: {
    kind: 'all',
    outcomes: [
      { kind: 'effects', target: 'party', effects: [{ kind: 'removeStatus', which: 'harmful' }] },
      { kind: 'effects', target: 'party', effects: [{ kind: 'applyStatus', status: STATUS_HEARTH_KINDLED.id, turns: HEARTH_TURNS }] },
      { kind: 'fragments', amount: BRAZIER_FRAGMENTS },
    ],
  },
  verb: { base: 'stoke', present: 'stokes', gerund: 'stoking' },
  spent: { reason: 'has given its fire', log: 'sinks to a low glow' },
});

export const SECTION_EMBER_GLASSWORKS = defineBonusSection({
  id: 'section.ember_glassworks',
  name: 'Ember Glassworks',
  description:
    'Catwalks over fire vents, guarded by ember-touched monsters. The brazier at the far end clears harmful statuses and ' +
    'grants Hearth-Kindled.',
  tags: ['section'],
  size: { small: { w: 38, h: 22 }, large: { w: 52, h: 30 } },
  gate: FEATURE_FURNACE_SHUTTER.id,
  builder: 'builder.ember_glassworks',
  reward: ENCOUNTER_EVER_BURNING_BRAZIER.id,
});
