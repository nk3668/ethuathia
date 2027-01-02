/** ETH-463. Registered after the existing specials and dungeon exclusives. */
import { defineArtifact } from './artifacts';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD } from './dungeons';
import { defineEnchantment } from './enchantments';

export const ENCHANT_WILD_SWING = defineEnchantment({
  id: 'enchant.wild_swing',
  name: 'Wild Swing',
  tags: ['weapon'],
  description: 'The weapon pulls hard through each swing, making it harder to land a clean hit.',
  hint: 'Identify enchanted gear found on the floor of a dungeon.',
  kind: 'special',
  appliesTo: ['sword', 'dagger', 'axe', 'mace', 'staff'],
  suffix: 'of Wild Swing',
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 4 }, { stat: 'accuracy', op: 'add', value: -3 }] },
  curseBargain: { cleansed: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }] } },
  minDepth: 4,
  minLevel: 1,
  maxLevel: 1,
  weight: 0,
  valuePerLevel: 0,
});

export const ENCHANT_IRONBOUND = defineEnchantment({
  id: 'enchant.ironbound',
  name: 'Ironbound',
  tags: ['armor'],
  description: 'Iron ribs draw tight when struck and drag at every stride.',
  hint: 'Identify enchanted gear found on the floor of a dungeon.',
  kind: 'special',
  appliesTo: ['lightArmor', 'mediumArmor', 'heavyArmor'],
  prefix: 'Ironbound',
  bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 4 }, { stat: 'speed', op: 'mul', value: 0.90 }] },
  curseBargain: { cleansed: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }] } },
  minDepth: 4,
  minLevel: 1,
  maxLevel: 1,
  weight: 0,
  valuePerLevel: 0,
});

export const ARTIFACT_BELLRINGERS_DEBT = defineArtifact({
  id: 'artifact.bellringers_debt',
  name: 'Bellringer’s Debt',
  description: 'The head strikes with the weight of a great bell, leaving the wielder open as it carries through.',
  hint: 'The head of a mace rings when its bearer walks past.',
  tags: ['weapon'],
  base: 'item.flanged_mace',
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 6 }, { stat: 'armor', op: 'add', value: -2 }] },
  curseBargain: { cleansed: { modifiers: [{ stat: 'damage', op: 'add', value: 2 }] }, minArmor: 2 },
  value: 180,
  minDepth: 5,
  maxDepth: 9,
  weight: 0,
  dungeon: DUNGEON_OLD_DELVE.id,
});

export const ARTIFACT_BORROWED_HOUR = defineArtifact({
  id: 'artifact.borrowed_hour',
  name: 'Borrowed Hour',
  description: 'The garnet ticks against the pulse, quickening every step until the wearer outruns their own footing.',
  hint: 'A red stone that keeps time.',
  tags: ['jewelry'],
  base: 'item.garnet_signet',
  bundle: { modifiers: [{ stat: 'speed', op: 'mul', value: 1.20 }, { stat: 'evasion', op: 'add', value: -3 }] },
  curseBargain: { cleansed: { modifiers: [{ stat: 'speed', op: 'mul', value: 1.08 }] } },
  value: 220,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: DUNGEON_UNDERFOLD.id,
});
