/**
 * The Elder Grove (ETH-305), a bonus section that heals: its gate, the curtain over the clearing's
 * opening, the keepers and the section type. The layout is `src/sim/floors/elderGrove.ts`.
 *
 * The Grove has a shared offer. Its friendly keepers become actors when it joins the floor (ETH-310).
 */
import { defineBonusSection } from './bonusSections';
import { defineEncounter } from './encounters';
import { defineFeature } from './features';

/** More HP than anyone has, so the keepers' mending fills every member up, even one whose healing is reduced. */
const FULL_HEAL = 9999;

const GATE_SEALED = { ch: '±', color: '#8aa35a', bold: true };

export const FEATURE_GROVE_GATE = defineFeature({
  id: 'feature.elder_grove_gate',
  name: 'Root curtain',
  description:
    'Living roots and thorn grown so thickly across the way that no blade will part them. They draw back by ' +
    'themselves for a guild that holds the right chart.',
  hint: 'A knot of roots and long thorns filling a passage.',
  tags: ['gate'],
  glyph: GATE_SEALED,
  states: { sealed: GATE_SEALED, open: { ch: ';', color: '#8aa35a' } },
});

export const FEATURE_WILLOW_CURTAIN = defineFeature({
  id: 'feature.willow_curtain',
  name: 'Willow curtain',
  description:
    'Trailing boughs hung across the one opening in a ring of old trees. Adventurers and Grove keepers pass through, straight on ' +
    'only, as with a doorway. The boughs hide each side from the other, and nothing hostile will set foot under ' +
    'them or in the clearing beyond. Someone standing in the opening itself can still be reached.',
  hint: 'Long green boughs hanging to the ground between two trunks.',
  tags: ['grove'],
  glyph: { ch: '¶', color: '#9fd18b', bold: true },
});

const KEEPERS_READY = { ch: '¥', color: '#c8f0a0', bold: true };

export const FEATURE_GROVE_KEEPERS = defineFeature({
  id: 'feature.grove_keepers',
  name: 'Grove keepers',
  description:
    'Friendly folk who venture into the ring once adventurers enter the Grove. They fight predators and may retreat ' +
    'into the clearing. The party cannot harm them. Greet any survivor from beside them for their one-time offer.',
  hint: 'Keepers tend the old trees and defend them from predators.',
  tags: ['grove'],
  glyph: KEEPERS_READY,
  states: { ready: KEEPERS_READY, spent: { ch: '°', color: '#6f8a63' } },
});

export const ENCOUNTER_GROVE_KEEPERS = defineEncounter({
  id: 'encounter.grove_keepers',
  name: FEATURE_GROVE_KEEPERS.name,
  description:
    'Greet any living keeper from beside them. Every living party member on the floor is healed to full, two mending ' +
    'draughts and two foods are left on the ground, and the run earns 5 Chart Fragments. If all the keepers fall first, the offer is lost.',
  tags: ['grove'],
  feature: FEATURE_GROVE_KEEPERS.id,
  reach: 'adjacent',
  uses: 1,
  outcome: {
    kind: 'all',
    outcomes: [
      { kind: 'effects', target: 'party', effects: [{ kind: 'heal', amount: FULL_HEAL }] },
      { kind: 'item', item: 'item.mending_draught', qty: 2, to: 'beside' },
      { kind: 'find', category: 'food', count: 2, to: 'beside' },
      { kind: 'fragments', amount: 5 },
    ],
  },
  verb: { base: 'greet', present: 'greets', gerund: 'greeting' },
  spent: { reason: 'have given what they had', log: 'go back to their tending' },
  plural: true,
  grantText: 'The keepers leave {item}.',
});

export const SECTION_ELDER_GROVE = defineBonusSection({
  id: 'section.elder_grove',
  name: 'Elder Grove',
  description: 'A ring of old trees round a sheltered clearing, where the keepers mend whoever reaches them.',
  tags: ['section'],
  size: { small: { w: 38, h: 24 }, large: { w: 52, h: 32 } },
  gate: FEATURE_GROVE_GATE.id,
  builder: 'builder.elder_grove',
  reward: ENCOUNTER_GROVE_KEEPERS.id,
  heals: true,
});
