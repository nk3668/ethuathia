/**
 * The Treasure Vault (ETH-304, docs/design/m56-bonus-sections.html): a bonus section with a ring
 * passage round a sentry gallery, and a strongroom off the gallery's far part that holds one chest.
 * Its layout builder is sim code (`src/sim/floors/treasureVault.ts`).
 */
import { defineBonusSection } from './bonusSections';
import { MINI_BOSS_LOOT_TIER } from './eliteLoot';
import { defineEncounter } from './encounters';
import { defineFeature } from './features';
import type { Glyph } from './schema';

/** Chart Fragments the chest pays, on top of its item. */
export const VAULT_FRAGMENTS = 6;

const GATE_SEALED: Glyph = { ch: '¤', color: '#aab7c4', bold: true };

export const FEATURE_VAULT_DOOR = defineFeature({
  id: 'feature.vault_door',
  name: 'Strongroom door',
  description:
    'A slab of riveted iron with a heavy lock plate, set where a passage leaves the floor. Behind it lies a ' +
    'Treasure Vault: a passage that runs round a gallery of sentries, a patrol on that passage, and a strongroom ' +
    'that opens only off the gallery. It stays shut without the guild’s Vault Plans.',
  hint: 'Riveted iron and a lock plate as wide as a shield, shut for a long time.',
  tags: ['gate'],
  glyph: GATE_SEALED,
  states: { sealed: GATE_SEALED, open: { ch: '¦', color: '#7d8a99' } },
});

const CHEST_READY: Glyph = { ch: '§', color: '#ffd35c', bold: true };

export const FEATURE_VAULT_CHEST = defineFeature({
  id: 'feature.vault_chest',
  name: 'Vault chest',
  description:
    'An iron-bound chest in the strongroom of a Treasure Vault. Open it from beside it, once: it holds one weapon or ' +
    'piece of armor, finer than the floor’s ordinary loot and never cursed, which goes into the opener’s ' +
    `pack, along with ${VAULT_FRAGMENTS} Chart Fragments for the run’s earnings. The piece is unidentified, and ` +
    'the opener’s Wits may identify it as they take it. Now and then it is one that only this dungeon holds.',
  hint: 'An iron-bound chest behind a locked door and a line of watchers.',
  tags: ['chest'],
  glyph: CHEST_READY,
  states: { ready: CHEST_READY, spent: { ch: '¬', color: '#8a7a55' } },
});

export const ENCOUNTER_VAULT_CHEST = defineEncounter({
  id: 'encounter.vault_chest',
  name: FEATURE_VAULT_CHEST.name,
  description:
    'Open the chest you are standing beside. It gives one fine weapon or piece of armor, chosen when the floor was ' +
    `made, and ${VAULT_FRAGMENTS} Chart Fragments. It opens once.`,
  tags: ['chest'],
  feature: FEATURE_VAULT_CHEST.id,
  reach: 'adjacent',
  uses: 1,
  outcome: {
    kind: 'all',
    outcomes: [
      { kind: 'loot', tier: MINI_BOSS_LOOT_TIER },
      { kind: 'fragments', amount: VAULT_FRAGMENTS },
    ],
  },
  verb: { base: 'open', present: 'opens', gerund: 'opening' },
  spent: { reason: 'stands empty', log: 'stands empty' },
});

export const SECTION_TREASURE_VAULT = defineBonusSection({
  id: 'section.treasure_vault',
  name: 'Treasure Vault',
  description: 'A guarded strongroom behind a riveted door, ringed by a patrolled passage.',
  tags: ['section'],
  size: { small: { w: 40, h: 18 }, large: { w: 54, h: 26 } },
  gate: FEATURE_VAULT_DOOR.id,
  builder: 'builder.treasure_vault',
  reward: ENCOUNTER_VAULT_CHEST.id,
});
