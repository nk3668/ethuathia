/**
 * The twelve abilities the Mistcaller's talent trees grant (ETH-204), with the numbers Nate
 * approved on the M4 class design page (`docs/design/m4-classes.html`, `#tree-mistcaller`).
 * Every one is data for the ability engine (`abilities.ts`). Nothing here is a starting ability;
 * a talent node grants each (`mistcallerWellspring.ts`, `mistcallerPyre.ts`, `mistcallerUndertow.ts`).
 */
import { defineAbility } from './abilities';
import type { AbilityDef, AbilityScale } from './abilities';

/** Renewing's strength: potency 1 + Wits/26, rounded, so it heals 2 a turn at Wits 13. */
export const MISTCALLER_RENEWING_SCALE: AbilityScale = { from: 'wits', per: 1 / 26, into: 'potency', round: 'round' };

/** Harmful statuses washed away by Purify. */
export const PURIFY_STATUSES = ['status.poisoned', 'status.burning', 'status.bleeding', 'status.chilled'] as const;

// --- Wellspring (4) ------------------------------------------------------------------------------

export const ABILITY_MISTCALLER_PURIFY: AbilityDef = defineAbility({
  id: 'ability.purify',
  name: 'Purify',
  description:
    'Washes an ally in sight within 5 tiles with cool stream-water, cleansing Poisoned, Burning, Bleeding and Chilled and healing 3 HP. ' +
    'Used on an ally bearing one of those afflictions, most hurt first.',
  hint: 'Clean river-water that lifts venom, ember and frost together.',
  tags: ['elemental'],
  abilityTags: ['heal'],
  target: 'ally',
  range: 5,
  cooldown: 12,
  mp: 3,
  effects: [
    { effect: { kind: 'removeStatus', statuses: PURIFY_STATUSES, to: 'other' } },
    { effect: { kind: 'heal', amount: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'hasStatus', statuses: PURIFY_STATUSES }]],
  prefer: ['lowestHp'],
});

export const ABILITY_MISTCALLER_TIDE_OF_RENEWAL: AbilityDef = defineAbility({
  id: 'ability.tide_of_renewal',
  name: 'Tide of Renewal',
  description:
    'Sends a gentle surge of mist across every ally within 3 tiles, leaving each Renewing (1 HP a turn, scaled by Wits) for 6 turns. ' +
    'Used when 2 or more allies in the circle are below 80% HP.',
  hint: 'A slow wave that wraps the whole company in mending mist.',
  tags: ['elemental'],
  abilityTags: ['heal', 'area'],
  target: 'alliesAround',
  radius: 3,
  cooldown: 20,
  mp: 5,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.renewing', turns: 6, to: 'other' }, scale: MISTCALLER_RENEWING_SCALE }],
  useWhen: [[{ kind: 'hpBelow', percent: 80, atLeast: 2 }]],
});

export const ABILITY_MISTCALLER_WELLSPRING: AbilityDef = defineAbility({
  id: 'ability.wellspring',
  name: 'Wellspring',
  description:
    'Raises a lasting spring on a floor tile in sight within 5 tiles for 10 turns: every turn, allies within 1 tile of it heal 2 HP. ' +
    'Used when 2 or more hurt allies stand near a tile they hold.',
  hint: 'Draws clean water up through the stone to keep the line standing.',
  tags: ['elemental'],
  abilityTags: ['heal', 'area'],
  target: 'tile',
  range: 5,
  radius: 1,
  cooldown: 30,
  mp: 6,
  effects: [
    {
      effect: {
        kind: 'createZone',
        name: 'Wellspring',
        radius: 1,
        turns: 10,
        affects: 'allies',
        effects: [{ kind: 'heal', amount: 2 }],
      },
    },
  ],
  useWhen: [[{ kind: 'hpBelow', percent: 80, atLeast: 2 }]],
});

export const ABILITY_MISTCALLER_FONT_OF_LIFE: AbilityDef = defineAbility({
  id: 'ability.font_of_life',
  name: 'Font of Life',
  description:
    'The Wellspring capstone. Pours a brimming tide over every ally in sight, healing 10 plus half of Wits at once and leaving them Renewing for 6 turns. ' +
    'Used when 3 or more allies are below 50% HP, or 2 are below 30%.',
  hint: 'An unbroken spring poured out at once when the line is about to break.',
  tags: ['elemental'],
  abilityTags: ['heal', 'area'],
  target: 'alliesAround',
  radius: 'sight',
  cooldown: 60,
  mp: 10,
  effects: [
    { effect: { kind: 'heal', amount: 10, to: 'other' }, scale: { from: 'wits', per: 0.5 } },
    { effect: { kind: 'applyStatus', status: 'status.renewing', turns: 6, to: 'other' }, scale: MISTCALLER_RENEWING_SCALE },
  ],
  useWhen: [[{ kind: 'hpBelow', percent: 50, atLeast: 3 }], [{ kind: 'hpBelow', percent: 30, atLeast: 2 }]],
});

// --- Pyre (4) ------------------------------------------------------------------------------------

export const ABILITY_MISTCALLER_KINDLE: AbilityDef = defineAbility({
  id: 'ability.kindle',
  name: 'Kindle',
  description:
    'Sets a foe in sight within 6 tiles alight, leaving it Burning (fire damage each turn) for 4 turns. ' +
    'Used on a foe not yet Burning while keeping at least 3 MP for Spring Rain.',
  hint: 'Drops a live coal onto dry cloth and lets the fire do its work.',
  tags: ['elemental'],
  abilityTags: ['damage', 'debuff'],
  target: 'enemy',
  range: 6,
  cooldown: 6,
  mp: 3,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.burning', turns: 4, to: 'other' } }],
  useWhen: [[{ kind: 'lacksStatus', status: 'status.burning' }, { kind: 'mpLeft', atLeast: 3 }]],
});

export const ABILITY_MISTCALLER_FIREBURST: AbilityDef = defineAbility({
  id: 'ability.fireburst',
  name: 'Fireburst',
  description:
    'Detonates a knot of flame on a foe in sight within 6 tiles and every foe within 1 tile of it, dealing 4 plus a third of Wits damage (ignoring armor) and Burning them for 2 turns. ' +
    'Used when at least 2 foes stand in the blast while keeping at least 3 MP for Spring Rain.',
  hint: 'A sudden bloom of hearth-fire that catches everyone shoulder to shoulder.',
  tags: ['elemental'],
  abilityTags: ['damage', 'area'],
  target: 'enemy',
  range: 6,
  radius: 1,
  cooldown: 14,
  mp: 6,
  effects: [
    { effect: { kind: 'damage', amount: 4, to: 'other' }, scale: { from: 'wits', per: 1 / 3 } },
    { effect: { kind: 'applyStatus', status: 'status.burning', turns: 2, to: 'other' } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }, { kind: 'mpLeft', atLeast: 3 }]],
});

export const ABILITY_MISTCALLER_SEARING_BRAND: AbilityDef = defineAbility({
  id: 'ability.searing_brand',
  name: 'Searing Brand',
  description:
    'Drives a blinding flash of flame in front of a foe within 5 tiles, leaving it Feared for 3 turns and Burning for 2 turns. ' +
    'Used on a foe hitting an ally below 50% HP that is not already Feared or Resolved.',
  hint: 'A whip of white-hot ash that sends bullies running.',
  tags: ['elemental'],
  abilityTags: ['control', 'debuff'],
  target: 'enemy',
  range: 5,
  cooldown: 15,
  mp: 3,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.feared', turns: 3, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.burning', turns: 2, to: 'other' } },
  ],
  useWhen: [[{ kind: 'hitsAlly', allyBelow: 50 }, { kind: 'statusWouldLand', status: 'status.feared' }]],
});

export const ABILITY_MISTCALLER_INFERNO: AbilityDef = defineAbility({
  id: 'ability.inferno',
  name: 'Inferno',
  description:
    'The Pyre capstone. Roars across a foe in sight within 6 tiles and every foe within 2 tiles of it, dealing 8 plus half of Wits damage (ignoring armor) and leaving them Burning for 4 turns. ' +
    'Used when 3 or more foes stand in the blast.',
  hint: 'Turns the whole chamber into an open kiln.',
  tags: ['elemental'],
  abilityTags: ['damage', 'area'],
  target: 'enemy',
  range: 6,
  radius: 2,
  cooldown: 45,
  mp: 10,
  effects: [
    { effect: { kind: 'damage', amount: 8, to: 'other' }, scale: { from: 'wits', per: 0.5 } },
    { effect: { kind: 'applyStatus', status: 'status.burning', turns: 4, to: 'other' } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 3 }]],
});

// --- Undertow (4) --------------------------------------------------------------------------------

export const ABILITY_MISTCALLER_GRASPING_TIDE: AbilityDef = defineAbility({
  id: 'ability.grasping_tide',
  name: 'Grasping Tide',
  description:
    'Coils cold water around the boots of a foe in sight within 5 tiles, leaving it Rooted for 3 turns so it cannot move. ' +
    'Used on the strongest unrooted foe when no enemy is adjacent, while keeping at least 3 MP for Spring Rain.',
  hint: 'Heavy river-water that locks boots to stone.',
  tags: ['elemental'],
  abilityTags: ['control'],
  target: 'enemy',
  range: 5,
  cooldown: 12,
  mp: 3,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.rooted', turns: 3, to: 'other' } }],
  useWhen: [[{ kind: 'statusWouldLand', status: 'status.rooted' }, { kind: 'foesNear', within: 1, atMost: 0 }, { kind: 'mpLeft', atLeast: 3 }]],
  prefer: ['strongest'],
});

export const ABILITY_MISTCALLER_WATER_SHIELD: AbilityDef = defineAbility({
  id: 'ability.water_shield',
  name: 'Water Shield',
  description:
    'Wraps an ally in sight within 5 tiles in a shell of cold water, granting a Ward that absorbs 4 plus a third of Wits damage for 8 turns. ' +
    'Used on an ally below 60% HP who is being hit and has no Ward.',
  hint: 'A spinning skin of water that drinks the force of a blow.',
  tags: ['elemental'],
  abilityTags: ['buff'],
  target: 'ally',
  range: 5,
  cooldown: 18,
  mp: 4,
  effects: [{ effect: { kind: 'ward', amount: 4, turns: 8, to: 'other' }, scale: { from: 'wits', per: 1 / 3 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 60 }, { kind: 'engaged' }, { kind: 'lacksStatus', status: 'status.warded' }]],
  prefer: ['engaged', 'lowestHp'],
});

export const ABILITY_MISTCALLER_CHILL_MIST: AbilityDef = defineAbility({
  id: 'ability.chill_mist',
  name: 'Chill Mist',
  description:
    'Spreads biting river-fog over a foe in sight within 6 tiles and every foe within 1 tile, leaving them Chilled (speed ×0.7) for 4 turns. ' +
    'Used when 2 or more foes stand together and at least one is not yet Chilled, while keeping at least 3 MP for Spring Rain.',
  hint: 'A freezing veil that numbs every arm caught inside it.',
  tags: ['elemental'],
  abilityTags: ['control', 'area'],
  target: 'enemy',
  range: 6,
  radius: 1,
  cooldown: 16,
  mp: 5,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.chilled', turns: 4, to: 'other' } }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }, { kind: 'lacksStatus', status: 'status.chilled' }, { kind: 'mpLeft', atLeast: 3 }]],
});

export const ABILITY_MISTCALLER_RIPTIDE: AbilityDef = defineAbility({
  id: 'ability.riptide',
  name: 'Riptide',
  description:
    'The Undertow capstone. Breaks a surging wave outward around the Mistcaller: every foe within 3 tiles is pushed back 2 tiles and Chilled for 4 turns. ' +
    'Used when 3 or more foes crowd within 3 tiles.',
  hint: 'An undertow surge that clears the room around the caster.',
  tags: ['elemental'],
  abilityTags: ['control', 'area'],
  target: 'enemiesAround',
  radius: 3,
  cooldown: 50,
  mp: 10,
  effects: [
    { effect: { kind: 'pushBack', tiles: 2, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.chilled', turns: 4, to: 'other' } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 3 }]],
});
