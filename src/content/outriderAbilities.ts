/**
 * Outrider talent abilities (ETH-201): ten abilities across the Marksman, Pathfinder and Skirmisher
 * trees, with the numbers Nate approved on the M4 class design page (`docs/design/m4-classes.html`).
 * All are martial (no MP). The starting Field Bandage and Aimed Shot live in `classAbilities.ts`.
 */
import { defineAbility } from './abilities';
import type { Condition, ConditionalModifier } from './bundles';

/** How long Hasted from Fleet Foot lasts before talents (design page: 4 turns). */
const FLEET_FOOT_TURNS = 4;

// --- Marksman -----------------------------------------------------------------------------------

export const ABILITY_OUTRIDER_PINNING_SHOT = defineAbility({
  id: 'ability.outrider_pinning_shot',
  name: 'Pinning Shot',
  description:
    'A shot with the bow or sling in hand that pins the foe where it stands: on a hit it is Rooted for 3 turns. Used on a foe in range that can be Rooted ' +
    '(not already Rooted or Sure-footed) when none is next to the user, the strongest first.',
  hint: 'Unlocked in the Outrider Marksman talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['control', 'ranged'],
  target: 'enemy',
  range: 'weapon',
  cooldown: 10,
  strike: { weapon: 'ranged' },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.rooted', turns: 3, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'foesNear', within: 1, atMost: 0 }, { kind: 'statusWouldLand' }]],
  prefer: ['strongest'],
});

export const ABILITY_OUTRIDER_MARK_PREY = defineAbility({
  id: 'ability.outrider_mark_prey',
  name: 'Mark Prey',
  description:
    'Picks out a foe in sight within 8 tiles and marks it: Exposed (−2 armor) for 8 turns, so every ally’s blows bite deeper. Used on a foe that is hitting an ally ' +
    'and is not already Exposed, the strongest first.',
  hint: 'Unlocked in the Outrider Marksman talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['debuff', 'ranged'],
  target: 'enemy',
  range: 8,
  cooldown: 15,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.exposed', turns: 8, potency: 2, to: 'other' } }],
  useWhen: [[{ kind: 'hitsAlly' }, { kind: 'lacksStatus', status: 'status.exposed' }]],
  prefer: ['strongest', 'hitsAlly'],
});

export const ABILITY_OUTRIDER_RAIN_OF_ARROWS = defineAbility({
  id: 'ability.outrider_rain_of_arrows',
  name: 'Rain of Arrows',
  description:
    'Arrows fall on a foe in sight within 8 tiles and on every foe within 1 tile of it: 4 plus a third of Finesse each, ignoring armor. Needs no bow in hand. ' +
    'Used when 3 or more foes would be hit.',
  hint: 'Capstone of the Outrider Marksman talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'area'],
  target: 'enemy',
  range: 8,
  radius: 1,
  cooldown: 40,
  effects: [{ effect: { kind: 'damage', amount: 4, to: 'other' }, scale: { from: 'finesse', per: 1 / 3 } }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 3 }]],
  prefer: ['strongest'],
});

// --- Pathfinder ---------------------------------------------------------------------------------

export const ABILITY_OUTRIDER_FLEET_FOOT = defineAbility({
  id: 'ability.outrider_fleet_foot',
  name: 'Fleet Foot',
  description: `Sprints: the user is Hasted for ${FLEET_FOOT_TURNS} turns. Used when below 40% HP with a foe within 2 tiles.`,
  hint: 'Unlocked in the Outrider Pathfinder talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['escape', 'buff'],
  target: 'self',
  cooldown: 20,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: FLEET_FOOT_TURNS, to: 'self' } }],
  useWhen: [[{ kind: 'selfHpBelow', percent: 40 }, { kind: 'foesNear', within: 2, atLeast: 1 }, { kind: 'lacksStatus', status: 'status.hasted' }]],
});

export const ABILITY_OUTRIDER_FLARE = defineAbility({
  id: 'ability.outrider_flare',
  name: 'Flare',
  description:
    'A burst of light on a foe in sight within 8 tiles and every foe within 1 tile of it: Dazzled (sees 3 tiles less) for 4 turns. Used when 2 or more foes would be dazzled.',
  hint: 'Unlocked in the Outrider Pathfinder talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['control', 'area'],
  target: 'enemy',
  range: 8,
  radius: 1,
  cooldown: 18,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.dazzled', turns: 4, to: 'other' } }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }, { kind: 'statusWouldLand', atLeast: 2 }]],
  prefer: ['strongest'],
});

export const ABILITY_OUTRIDER_ESCAPE_ROUTE = defineAbility({
  id: 'ability.outrider_escape_route',
  name: 'Escape Route',
  description:
    'Shows the way out: every ally within 3 tiles, the user included, is Hasted for 3 turns and freed of Rooted, Hobbled and Chilled. ' +
    'Used when 2 or more allies are below 40% HP with 3 or more foes in sight.',
  hint: 'Capstone of the Outrider Pathfinder talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['escape', 'area'],
  target: 'alliesAround',
  radius: 3,
  cooldown: 60,
  effects: [
    { effect: { kind: 'removeStatus', statuses: ['status.rooted', 'status.hobbled', 'status.chilled'], to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'hpBelow', percent: 40, atLeast: 2 }, { kind: 'foesInSight', atLeast: 3 }]],
});

// --- Skirmisher ---------------------------------------------------------------------------------

export const ABILITY_OUTRIDER_HAMSTRING = defineAbility({
  id: 'ability.outrider_hamstring',
  name: 'Hamstring',
  description:
    'A cut at the leg with the melee weapon: on a hit the foe is Chilled (acts more slowly) for 4 turns. Used on an adjacent foe that is not already Chilled, the strongest first.',
  hint: 'Unlocked in the Outrider Skirmisher talent tree once Training Grounds is open. Pairs with Close support or Front line.',
  tags: ['martial'],
  abilityTags: ['control', 'debuff'],
  target: 'enemy',
  range: 1,
  cooldown: 10,
  strike: { weapon: 'melee' },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.chilled', turns: 4, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'statusWouldLand' }]],
  prefer: ['strongest'],
});

export const ABILITY_OUTRIDER_DISENGAGE = defineAbility({
  id: 'ability.outrider_disengage',
  name: 'Disengage',
  description: 'Springs back 2 tiles from an adjacent foe, as far as the way is clear. Used when below 60% HP with a foe next to the user.',
  hint: 'Unlocked in the Outrider Skirmisher talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['escape'],
  target: 'enemy',
  range: 1,
  cooldown: 15,
  effects: [{ effect: { kind: 'pushBack', tiles: 2, to: 'self' } }],
  useWhen: [[{ kind: 'selfHpBelow', percent: 60 }]],
  prefer: ['nearest'],
});

export const ABILITY_OUTRIDER_LOW_BLOW = defineAbility({
  id: 'ability.outrider_low_blow',
  name: 'Low Blow',
  description:
    'A cheap shot with the melee weapon: on a hit the foe is Weakened (deals 2 less damage) for 5 turns. Used on an adjacent foe that is hitting an ally and is not already Weakened.',
  hint: 'Unlocked in the Outrider Skirmisher talent tree once Training Grounds is open. Pairs with Close support or Front line.',
  tags: ['martial'],
  abilityTags: ['debuff'],
  target: 'enemy',
  range: 1,
  cooldown: 12,
  strike: { weapon: 'melee' },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.weakened', turns: 5, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'hitsAlly' }, { kind: 'statusWouldLand' }]],
  prefer: ['hitsAlly'],
});

export const ABILITY_OUTRIDER_WHIRLING_BLADES = defineAbility({
  id: 'ability.outrider_whirling_blades',
  name: 'Whirling Blades',
  description:
    'A whirl of steel: every adjacent foe takes 3 plus half of Finesse, ignoring armor, and is Chilled for 2 turns. Used when 2 or more foes are adjacent.',
  hint: 'Capstone of the Outrider Skirmisher talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'area'],
  target: 'enemiesAround',
  radius: 1,
  cooldown: 40,
  effects: [
    { effect: { kind: 'damage', amount: 3, to: 'other' }, scale: { from: 'finesse', per: 0.5 } },
    { effect: { kind: 'applyStatus', status: 'status.chilled', turns: 2, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesNear', within: 1, atLeast: 2 }]],
});

// --- Shared with the trees ----------------------------------------------------------------------

/**
 * Every Outrider ability that deals damage. A conditional bonus with no `abilities` field touches plain
 * weapon blows only, so the bonuses below list these too (talent bonuses apply to ability blows).
 */
export const OUTRIDER_DAMAGE_ABILITIES: readonly string[] = [
  'ability.aimed_shot',
  ABILITY_OUTRIDER_PINNING_SHOT.id,
  ABILITY_OUTRIDER_RAIN_OF_ARROWS.id,
  ABILITY_OUTRIDER_HAMSTRING.id,
  ABILITY_OUTRIDER_LOW_BLOW.id,
  ABILITY_OUTRIDER_WHIRLING_BLADES.id,
];

/** The melee ones among them, which a `weapon` condition (blade) can hold for. */
export const OUTRIDER_MELEE_ABILITIES: readonly string[] = [
  ABILITY_OUTRIDER_HAMSTRING.id,
  ABILITY_OUTRIDER_LOW_BLOW.id,
  ABILITY_OUTRIDER_WHIRLING_BLADES.id,
];

/** A flat damage bonus under `when`, for plain blows and for the listed abilities (default: all damage abilities). */
export function damageBonus(value: number, when: Condition[], abilities: readonly string[] = OUTRIDER_DAMAGE_ABILITIES): ConditionalModifier[] {
  return [
    { stat: 'damage', op: 'add', value, when },
    { stat: 'damage', op: 'add', value, when, abilities: [...abilities] },
  ];
}
