/**
 * The Silent Bellfoundry (ETH-306, docs/design/m56-bonus-sections.html): a bonus section of two
 * casting halls with dormant sentinels along their walls and one silent bell. Ringing it wards the
 * party and wakes every sentinel. Its layout builder is sim code (`src/sim/floors/silentBellfoundry.ts`).
 */
import { defineBonusSection } from './bonusSections';
import { defineEncounter } from './encounters';
import { defineFeature } from './features';
import { defineMonster } from './monsters';
import type { Glyph } from './schema';
import { defineStatus } from './statuses';

/** Chart Fragments the bell pays. */
export const BELL_FRAGMENTS = 8;
/** The Bell ward, as a percent of each member's maximum HP when the bell rings. */
export const BELL_WARD_PERCENT = 25;

export const STATUS_BELL_WARD = defineStatus({
  id: 'status.bell_ward',
  name: 'Bell ward',
  description:
    'The toll of a silent bell, still ringing round its bearer. It absorbs damage until spent or the run ends, through ' +
    'stairs and floors, and nothing renews it. It stops damage only: a blow it swallows still lands its statuses and ' +
    'other effects. A Warded barrier absorbs first. It never heals.',
  hint: 'A low hum that takes the weight out of a blow.',
  tags: ['buff'],
  bundle: {},
  stacking: 'refresh',
  harmful: false,
  glyph: { ch: '¢', color: '#e8c066' },
  shield: true,
  untilSpent: true,
});

const GATE_SEALED: Glyph = { ch: 'Ø', color: '#cd9b5a', bold: true };

export const FEATURE_BELL_DOORS = defineFeature({
  id: 'feature.bell_doors',
  name: 'Bronze bell doors',
  description:
    'Tall bronze doors cast all over with bells that have no clappers. Behind them lies a Silent Bellfoundry: two ' +
    'casting halls, sentinels standing dormant along the walls, and one bell at the far end. They stay shut without ' +
    'the guild’s Bellfoundry Plans.',
  hint: 'Green-stained bronze, ringed with bells that make no sound.',
  tags: ['gate'],
  glyph: GATE_SEALED,
  states: { sealed: GATE_SEALED, open: { ch: 'ø', color: '#9a7444' } },
});

const BELL_READY: Glyph = { ch: '¢', color: '#e8c066', bold: true };

export const FEATURE_SILENT_BELL = defineFeature({
  id: 'feature.silent_bell',
  name: 'Silent bell',
  description:
    'A great bell hung against the far wall of a Silent Bellfoundry. Ring it from beside it, once: the run earns ' +
    `${BELL_FRAGMENTS} Chart Fragments, every living party member on the floor gains a Bell ward worth ` +
    `${BELL_WARD_PERCENT}% of their maximum HP, and then every sentinel still standing wakes and comes for the ringer.`,
  hint: 'A bell taller than a person, hung where no sound has come from it.',
  tags: ['bell'],
  glyph: BELL_READY,
  states: { ready: BELL_READY, spent: { ch: '¡', color: '#8a7a55' } },
});

export const FEATURE_CASTING_MOULD = defineFeature({
  id: 'feature.casting_mould',
  name: 'Casting mould',
  description: 'A bell mould sunk into the foundry floor, long cold. Nothing in it can be used, and it is walked over freely.',
  hint: 'A round pit lined with baked clay.',
  tags: ['bell'],
  glyph: { ch: '×', color: '#8d7b68' },
});

export const ENCOUNTER_SILENT_BELL = defineEncounter({
  id: 'encounter.silent_bell',
  name: FEATURE_SILENT_BELL.name,
  description:
    `Ring the bell you are standing beside. It pays ${BELL_FRAGMENTS} Chart Fragments, wards every living party member ` +
    `on the floor for ${BELL_WARD_PERCENT}% of their maximum HP until spent, then wakes every sentinel. It rings once.`,
  tags: ['bell'],
  feature: FEATURE_SILENT_BELL.id,
  reach: 'adjacent',
  uses: 1,
  outcome: {
    kind: 'all',
    outcomes: [{ kind: 'fragments', amount: BELL_FRAGMENTS }, { kind: 'bellWard', percent: BELL_WARD_PERCENT }, { kind: 'wake' }],
  },
  verb: { base: 'ring', present: 'rings', gerund: 'ringing' },
  unit: ['toll', 'tolls'],
  spent: { reason: 'has rung its one toll', log: 'falls silent for good' },
});

export const SECTION_SILENT_BELLFOUNDRY = defineBonusSection({
  id: 'section.silent_bellfoundry',
  name: 'Silent Bellfoundry',
  description: 'Two casting halls of dormant sentinels, with a bell at the far end. Ringing it wards every living party member on the floor and wakes every sentinel.',
  tags: ['section'],
  size: { small: { w: 44, h: 16 }, large: { w: 60, h: 22 } },
  gate: FEATURE_BELL_DOORS.id,
  builder: 'builder.silent_bellfoundry',
  reward: ENCOUNTER_SILENT_BELL.id,
});

export const MONSTER_BELL_SENTINEL = defineMonster({
  id: 'monster.bell_sentinel',
  family: 'family.constructs',
  name: 'Bell sentinel',
  description:
    'A hollow bronze watchman cast in the same pour as the bell it guards. It stands as still as the moulds until the ' +
    'bell sounds or something strikes it, and then its partner stirs with it.',
  hint: 'A bronze figure along the wall, not moving at all.',
  tags: ['construct'],
  glyph: { ch: 'I', color: '#cd9b5a' },
  stats: { hp: 12, damage: 1, accuracy: 1, evasion: 0, armor: 2, speed: 90 },
  role: 'brute',
  // A low Danger of its own: it is scaled to the floor it stands on (`scaledToDanger`).
  danger: { min: 1, peak: 2, max: 99 },
  weight: 1,
  threat: 4,
  handPlaced: true,
  section: SECTION_SILENT_BELLFOUNDRY.id,
  dormant: true,
});
