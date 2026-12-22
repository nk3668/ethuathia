/**
 * The four classes' starting abilities (ETH-205), with the numbers Nate approved on the M4 class
 * design page (`docs/design/m4-classes.html`, stage 1). Every one is plain data for the ability
 * engine (`abilities.ts`): the AI has no code for any of them.
 */
import { defineAbility } from './abilities';
import type { AbilityDef } from './abilities';

/** Vanguard: a self heal. 1 + a fifth of max HP, 7 at 33 HP. */
export const ABILITY_SECOND_WIND: AbilityDef = defineAbility({
  id: 'ability.second_wind',
  name: 'Second Wind',
  description:
    'A deep breath in the thick of it. Heals the user for a fifth of their maximum HP. Used when below 40% HP with a foe within 2 tiles, or below 25% at any time.',
  hint: 'Catches its breath and keeps standing.',
  tags: [],
  abilityTags: ['heal'],
  target: 'self',
  cooldown: 30,
  effects: [{ effect: { kind: 'heal', amount: 1, to: 'self' }, scale: { from: 'maxHp', per: 0.2 } }],
  useWhen: [[{ kind: 'selfHpBelow', percent: 40 }, { kind: 'foesNear', within: 2, atLeast: 1 }], [{ kind: 'selfHpBelow', percent: 25 }]],
});

/** Vanguard: a blow at -1 damage that stuns for 1 turn. */
export const ABILITY_SHIELD_BASH: AbilityDef = defineAbility({
  id: 'ability.shield_bash',
  name: 'Shield Bash',
  description:
    'Slams the shield into an adjacent foe: a blow at 1 less damage that leaves it Stunned for 1 turn. A foe that was just stunned (Steadied) shrugs it off, so it is not used on one. It goes for a caster first, or a foe hitting an ally.',
  hint: 'Knocks the wind and the plan out of whatever is in front of it.',
  tags: [],
  abilityTags: ['control', 'damage'],
  target: 'enemy',
  range: 1,
  cooldown: 12,
  strike: { weapon: 'melee', damage: -1 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.stunned', turns: 1, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'statusWouldLand' }]],
  prefer: ['caster', 'hitsAlly'],
});

/** Outrider: a small direct heal for itself or an adjacent ally. 5 + a quarter of Finesse, 8 at Finesse 15. */
export const ABILITY_FIELD_BANDAGE: AbilityDef = defineAbility({
  id: 'ability.field_bandage',
  name: 'Field Bandage',
  description:
    'A quick wrap of cloth and a knot. Heals the user or an adjacent ally for 5 plus a quarter of Finesse. Used on an ally below 50% HP when no foe is next to the user, or on the user itself when below 30% HP, foes or no foes.',
  hint: 'Learned on the road, where nobody else was going to do it.',
  tags: [],
  abilityTags: ['heal'],
  target: 'ally',
  range: 1,
  cooldown: 20,
  effects: [{ effect: { kind: 'heal', amount: 5, to: 'other' }, scale: { from: 'finesse', per: 0.25 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 50 }, { kind: 'foesNear', within: 1, atMost: 0 }], [{ kind: 'isSelf' }, { kind: 'selfHpBelow', percent: 30 }]],
  prefer: ['lowestHp'],
});

/** Outrider: a careful shot with the wielded ranged weapon (ETH-208). */
export const ABILITY_AIMED_SHOT: AbilityDef = defineAbility({
  id: 'ability.aimed_shot',
  name: 'Aimed Shot',
  description:
    'A slow, careful shot with the ranged weapon in hand: 2 more accuracy and 2 more damage than a plain shot. Needs a bow or sling wielded. Used on a foe in range when none is next to the user, a caster first or a foe hitting an ally.',
  hint: 'Takes a breath, then lets go.',
  tags: [],
  abilityTags: ['damage', 'ranged'],
  target: 'enemy',
  range: 'weapon',
  cooldown: 6,
  strike: { weapon: 'ranged', accuracy: 2, damage: 2 },
  effects: [],
  useWhen: [[{ kind: 'foesNear', within: 1, atMost: 0 }]],
  prefer: ['caster', 'hitsAlly'],
});

/** Reaver: a trigger. A kill heals 3 + half its level, at most once every 4 turns. */
export const ABILITY_BLOOD_TITHE: AbilityDef = defineAbility({
  id: 'ability.blood_tithe',
  name: 'Blood Tithe',
  description: 'The axe takes its share and gives some back. Each kill heals the Reaver for 3 plus half its level. It fires by itself, at most once every 4 turns.',
  hint: 'What the axe takes, it pays back in part.',
  tags: [],
  abilityTags: ['heal'],
  trigger: 'kill',
  cooldown: 4,
  effects: [{ effect: { kind: 'heal', amount: 3, to: 'self' }, scale: { from: 'level', per: 0.5 } }],
});

/** Lorekeeper: a single-target heal in sight. 6 + half of Wits, 12 at Wits 13. */
export const ABILITY_MEND: AbilityDef = defineAbility({
  id: 'ability.mend',
  name: 'Mend',
  description: 'Closes an ally’s wounds with a murmured word. Heals the user or an ally in sight within 5 tiles for 6 plus half of Wits. Used on an ally below 50% HP, the most hurt first.',
  hint: 'A healer’s first word.',
  tags: [],
  abilityTags: ['heal'],
  target: 'ally',
  range: 5,
  cooldown: 5,
  mp: 3,
  effects: [{ effect: { kind: 'heal', amount: 6, to: 'other' }, scale: { from: 'wits', per: 0.5 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 50 }]],
  prefer: ['lowestHp'],
});

/** Lorekeeper: heals every ally around it. 3 + a third of Wits, 7 at Wits 13. */
export const ABILITY_MENDING_CIRCLE: AbilityDef = defineAbility({
  id: 'ability.mending_circle',
  name: 'Mending Circle',
  description:
    'Chalks a ring and reads a verse over it. Heals every ally within 3 tiles in sight, the user included, for 3 plus a third of Wits. Used when 2 or more of them are below 70% HP.',
  hint: 'Everyone inside the chalk goes home a little better.',
  tags: [],
  abilityTags: ['heal', 'area'],
  target: 'alliesAround',
  radius: 3,
  cooldown: 15,
  mp: 6,
  effects: [{ effect: { kind: 'heal', amount: 3, to: 'other' }, scale: { from: 'wits', per: 1 / 3 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 70, atLeast: 2 }]],
});

/** Runeward: a self-cast damage-absorbing ward that pulses Weakened to adjacent foes. 4 + a quarter of Wits, 7 at Wits 12. */
export const ABILITY_RUNIC_WARD: AbilityDef = defineAbility({
  id: 'ability.runic_ward',
  name: 'Runic Ward',
  description:
    'Traces a pale sigil around the caster, granting Warded for 6 turns to absorb 4 plus a quarter of Wits in incoming damage, ' +
    'and flashes outward to leave adjacent foes Weakened for 2 turns. ' +
    'Used when not already Warded and either a foe is within 2 tiles or the caster is below 65% HP with a foe in sight.',
  hint: 'Draws a quiet shell of etched force whose flash dulls nearby blades.',
  tags: [],
  abilityTags: ['buff'],
  target: 'self',
  cooldown: 9,
  mp: 3,
  effects: [
    { effect: { kind: 'ward', amount: 4, turns: 6, to: 'self' }, scale: { from: 'wits', per: 0.25 } },
    { effect: { kind: 'applyStatus', status: 'status.weakened', turns: 2, to: 'other' }, aroundSelf: 1 },
  ],
  useWhen: [
    [{ kind: 'foesNear', within: 2, atLeast: 1 }, { kind: 'lacksStatus', status: 'status.warded' }],
    [{ kind: 'selfHpBelow', percent: 65 }, { kind: 'foesInSight', atLeast: 1 }, { kind: 'lacksStatus', status: 'status.warded' }],
  ],
});

/** Runeward: true siphon drain on a nearby foe. Deals 2 + 0.25×Wits arcane damage, heals self for 4 + 0.3×Wits, and Chills for 2 turns. */
export const ABILITY_SIPHON_MEND: AbilityDef = defineAbility({
  id: 'ability.siphon_mend',
  name: 'Siphon Mend',
  description:
    'Hooks a rune-thread into a foe within 2 tiles, dealing 2 plus a quarter of Wits damage (ignoring armor), chilling them for 2 turns, ' +
    'and pulling the warmth back to heal the caster for 4 plus three-tenths of Wits. ' +
    'Used when below 75% HP, or to chill an unchilled threat with at least 3 MP to spare afterwards.',
  hint: 'Draws warmth and speed out of a foe to mend your own cuts.',
  tags: [],
  abilityTags: ['heal', 'damage', 'control'],
  target: 'enemy',
  range: 2,
  cooldown: 10,
  mp: 3,
  effects: [
    { effect: { kind: 'damage', amount: 2, to: 'other' }, scale: { from: 'wits', per: 0.25 } },
    { effect: { kind: 'heal', amount: 4, to: 'self' }, scale: { from: 'wits', per: 0.3 } },
    { effect: { kind: 'applyStatus', status: 'status.chilled', turns: 2, to: 'other' } },
  ],
  useWhen: [[{ kind: 'selfHpBelow', percent: 75 }], [{ kind: 'statusWouldLand', status: 'status.chilled' }, { kind: 'mpLeft', atLeast: 3 }]],
  prefer: ['strongest', 'hitsAlly'],
});

/** Mistcaller: a heal over time on one ally in sight. 2 HP/turn for 6 turns (12 total). */
export const ABILITY_SPRING_RAIN: AbilityDef = defineAbility({
  id: 'ability.spring_rain',
  name: 'Spring Rain',
  description:
    'Calls a cool mist over one ally in sight within 5 tiles, leaving them Renewing for 6 turns to mend 2 HP each turn (12 in all). ' +
    'Used on an ally below 80% HP who is not already Renewing, preferring whoever is being hit.',
  hint: 'A steady, cool drizzle that closes wounds beat by beat.',
  tags: [],
  abilityTags: ['heal'],
  target: 'ally',
  range: 5,
  cooldown: 6,
  mp: 3,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.renewing', turns: 6, potency: 2, to: 'other' } }],
  useWhen: [[{ kind: 'hpBelow', percent: 80 }, { kind: 'lacksStatus', status: 'status.renewing' }]],
  prefer: ['engaged', 'lowestHp'],
});

/** Mistcaller: a ranged fire bolt that keeps enough MP in reserve for one Spring Rain. */
export const ABILITY_EMBER_BOLT: AbilityDef = defineAbility({
  id: 'ability.ember_bolt',
  name: 'Ember Bolt',
  description:
    'Flings a bright coal of fire at a foe in sight within 6 tiles for 2–4 plus a quarter of Wits damage, ignoring armor. ' +
    'Only cast while at least 3 MP will remain afterward, saving enough for one Spring Rain.',
  hint: 'A quick spark loosed over the shields while the mist still holds.',
  tags: [],
  abilityTags: ['damage', 'ranged'],
  target: 'enemy',
  range: 6,
  cooldown: 2,
  mp: 2,
  effects: [{ effect: { kind: 'damage', amount: 3, to: 'other' }, spread: 1, scale: { from: 'wits', per: 0.25 } }],
  useWhen: [[{ kind: 'mpLeft', atLeast: 3 }]],
});
