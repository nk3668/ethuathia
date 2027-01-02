/**
 * The Cold Crucible (ETH-312): a bonus section of one cross-shaped forge hall, whose Quench Anvil
 * stays locked while the Guardian that holds the dais lives. Its layout builder is sim code
 * (`src/sim/floors/coldCrucible.ts`), and so are the tempering (`temper.ts`) and the Guardian's leash
 * (`sim/combat/leash.ts`).
 */
import { defineBonusSection } from './bonusSections';
import { defineEncounter } from './encounters';
import { defineFeature } from './features';
import { defineMonsterTemplate } from './monsterTemplates';
import type { Glyph } from './schema';

/** Chart Fragments a tempering pays. */
export const CRUCIBLE_FRAGMENTS = 10;
/** Gold per floor of depth for each member who wears nothing the Anvil can raise. */
export const CRUCIBLE_SALVAGE_PER_DEPTH = 5;
/** Alcove tender budget beside the smallest floor before Reach density tuning, up to the maximum. */
export const CRUCIBLE_TENDERS = 2;
export const CRUCIBLE_TENDERS_MAX = 4;
/** How far above the floor's Danger the Guardian's pool is. */
export const CRUCIBLE_GUARDIAN_ABOVE = 1;

const GATE_SEALED: Glyph = { ch: 'Ç', color: '#8fb8c9', bold: true };

export const FEATURE_PRESSURE_BULKHEAD = defineFeature({
  id: 'feature.pressure_bulkhead',
  name: 'Pressure bulkhead',
  description:
    'An iron-banded door sealed against deep water and stamped all over with quench-marks. Behind it lies a Cold ' +
    'Crucible: a forge hall with an anvil on a dais between two troughs of brine, and something that stands guard ' +
    'over it. It stays shut without the guild’s Crucible Seal.',
  hint: 'Iron bands and stamped marks, sweating cold.',
  tags: ['gate'],
  glyph: GATE_SEALED,
  states: { sealed: GATE_SEALED, open: { ch: 'ç', color: '#6f8a96' } },
});

const ANVIL_READY: Glyph = { ch: 'Ï', color: '#b8d8e6', bold: true };

export const FEATURE_QUENCH_ANVIL = defineFeature({
  id: 'feature.quench_anvil',
  name: 'Quench Anvil',
  description:
    'An anvil on the dais of a Cold Crucible, rimed with salt from the troughs beside it. It can’t be used while the ' +
    'hall’s Guardian lives. After that, temper from beside it, once: every living member on the floor has either a ' +
    'weapon or a piece of armor raised a rank, up to +5, identified and freed of any curse, and the run earns ' +
    `${CRUCIBLE_FRAGMENTS} Chart Fragments. Automatic tempering skips bargains marked Keep for the run. Your own choice can cleanse them.`,
  hint: 'A cold anvil that looks as if it still has one heat left in it.',
  tags: ['forge'],
  glyph: ANVIL_READY,
  states: { ready: ANVIL_READY, spent: { ch: 'ï', color: '#6f8088' } },
});

export const TEMPLATE_QUENCH_BOUND = defineMonsterTemplate({
  id: 'template.quench_bound',
  name: 'Quench-bound',
  description:
    'Plunged and drawn so often that brine has set in its joints: far harder to put down and slower for it, and every ' +
    'blow it lands leaves a freezing pool under the one it struck. It never leaves its forge hall, and keeps its ' +
    'wounds if the fight is broken off.',
  hint: 'Rimed iron that steps off its dais for nobody who has left the hall.',
  tags: ['trait'],
  prefix: 'Quench-bound',
  stats: { mul: { hp: 1.8, speed: 0.85 }, add: { armor: 2 } },
  bundle: {
    triggers: [
      {
        on: 'trigger.hit',
        effects: [
          {
            kind: 'createZone',
            name: 'Quench-Chill',
            radius: 1,
            turns: 3,
            affects: 'foes',
            effects: [{ kind: 'applyStatus', status: 'status.chilled', turns: 2 }],
            to: 'other',
          },
        ],
      },
    ],
  },
  threatMul: 2,
  lootTier: 2,
  weight: 1,
  glyphTint: '#8fd3f0',
  section: 'section.cold_crucible',
});

const temper = (what: 'weapons' | 'armor') =>
  ({
    kind: 'all',
    outcomes: [
      { kind: 'temper', what, salvagePerDepth: CRUCIBLE_SALVAGE_PER_DEPTH },
      { kind: 'fragments', amount: CRUCIBLE_FRAGMENTS },
    ],
  }) as const;

export const ENCOUNTER_QUENCH_ANVIL = defineEncounter({
  id: 'encounter.quench_anvil',
  name: FEATURE_QUENCH_ANVIL.name,
  description:
    'Temper the party’s gear at the anvil you are standing beside, once its Guardian is dead. It raises each living ' +
    `member’s weapon or armor a rank and pays ${CRUCIBLE_FRAGMENTS} Chart Fragments. It can be used once. ` +
    'Your choice can cleanse bargains marked Keep for the run. If you leave the decision to the party, they skip those bargains.',
  tags: ['forge'],
  feature: FEATURE_QUENCH_ANVIL.id,
  reach: 'adjacent',
  uses: 1,
  choices: [
    {
      id: 'weapons',
      label: 'Temper Weapons',
      description:
        'Each member’s main-hand weapon gains a rank. With nothing to raise there, the first other worn piece under the cap does.',
      outcome: temper('weapons'),
    },
    {
      id: 'armor',
      label: 'Temper Armor',
      description:
        'Each member’s body armor gains a rank, or the shield. With nothing to raise there, the first other worn piece under the cap does.',
      outcome: temper('armor'),
    },
  ],
  lock: { reason: 'is locked while its Guardian lives', note: 'locked: its Guardian lives' },
  verb: { base: 'temper at', present: 'tempers at', gerund: 'tempering at' },
  spent: { reason: 'has gone cold', log: 'hisses once and goes cold' },
  ai: { defaultChoice: 'weapons' },
});

export const SECTION_COLD_CRUCIBLE = defineBonusSection({
  id: 'section.cold_crucible',
  name: 'Cold Crucible',
  description: 'A forge hall with an anvil on a dais, locked while its Guardian lives. Tempering there raises the gear the party wears.',
  tags: ['section'],
  size: { small: { w: 36, h: 22 }, large: { w: 50, h: 30 } },
  gate: FEATURE_PRESSURE_BULKHEAD.id,
  builder: 'builder.cold_crucible',
  reward: ENCOUNTER_QUENCH_ANVIL.id,
});
