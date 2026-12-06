/**
 * The eleven abilities the Reaver's talent trees grant (ETH-202), with the numbers Nate approved on the
 * M4 class design page (`docs/design/m4-classes.html`, `#tree-reaver`). All are martial (no MP). Every one
 * is data for the ability engine; a talent node grants each (`reaverCarnage.ts`, `reaverBloodrage.ts`,
 * `reaverDread.ts`). The starting Blood Tithe lives in `classAbilities.ts` and is upgraded through `abilityMod`.
 */
import { defineAbility } from './abilities';
import type { AbilityDef } from './abilities';
import type { Condition, ConditionalModifier } from './bundles';

/** How long Bleeding from Rend lasts before talents. */
const REND_BLEED_TURNS = 5;
/** How long Bleeding from Butcher's Sweep lasts. */
const SWEEP_BLEED_TURNS = 4;
/** How long Hasted and Emboldened last from Berserk, and from Undying Rage. */
export const BERSERK_TURNS = 4;
/** How long Weakened lasts from Menace, and from Harbinger. */
const MENACE_TURNS = 5;
const HARBINGER_WEAKEN_TURNS = 6;
/** How long Feared lasts from Bellow, Cowing Blow and Harbinger. */
const BELLOW_FEAR_TURNS = 3;
const COWING_FEAR_TURNS = 2;
const HARBINGER_FEAR_TURNS = 4;
/** Execute's extra damage, and the share of HP a foe must be below. */
const EXECUTE_DAMAGE = 5;
const EXECUTE_BELOW_PERCENT = 30;

// --- Carnage -------------------------------------------------------------------------------------

export const ABILITY_REAVER_REND: AbilityDef = defineAbility({
  id: 'ability.reaver_rend',
  name: 'Rend',
  description:
    `A weapon blow that tears the flesh open: on a hit the foe is left Bleeding for ${REND_BLEED_TURNS} turns (Bleeding stacks). Used on an adjacent foe that is not already Bleeding, the strongest first.`,
  hint: 'Unlocked in the Reaver Carnage talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'debuff'],
  target: 'enemy',
  range: 1,
  cooldown: 8,
  strike: { weapon: 'melee' },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.bleeding', turns: REND_BLEED_TURNS, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'lacksStatus', status: 'status.bleeding' }]],
  prefer: ['strongest'],
});

export const ABILITY_REAVER_CLEAVE: AbilityDef = defineAbility({
  id: 'ability.reaver_cleave',
  name: 'Cleave',
  description:
    'A weapon blow at an adjacent foe that carries on through the crowd: every other foe within 1 tile of the target takes 2 plus a quarter of Brawn, ignoring armor. ' +
    'Used when the blow would reach the target and at least one more foe, the strongest first.',
  hint: 'Unlocked in the Reaver Carnage talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'area'],
  target: 'enemy',
  range: 1,
  radius: 1,
  cooldown: 10,
  strike: { weapon: 'melee' },
  effects: [{ effect: { kind: 'damage', amount: 2, to: 'other' }, scale: { from: 'brawn', per: 0.25 }, splashOnly: true }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }]],
  prefer: ['strongest'],
});

export const ABILITY_REAVER_EXECUTE: AbilityDef = defineAbility({
  id: 'ability.reaver_execute',
  name: 'Execute',
  description: `A weapon blow with ${EXECUTE_DAMAGE} extra damage. Used on an adjacent foe below ${EXECUTE_BELOW_PERCENT}% HP, the nearest first.`,
  hint: 'Unlocked in the Reaver Carnage talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage'],
  target: 'enemy',
  range: 1,
  cooldown: 12,
  strike: { weapon: 'melee', damage: EXECUTE_DAMAGE },
  effects: [],
  useWhen: [[{ kind: 'hpBelow', percent: EXECUTE_BELOW_PERCENT }]],
  prefer: ['nearest'],
});

export const ABILITY_REAVER_BUTCHERS_SWEEP: AbilityDef = defineAbility({
  id: 'ability.reaver_butchers_sweep',
  name: 'Butcher’s Sweep',
  description:
    `A wide sweep: every adjacent foe takes 5 plus a third of Brawn, ignoring armor, and is left Bleeding for ${SWEEP_BLEED_TURNS} turns. Used when 2 or more foes are adjacent.`,
  hint: 'Capstone of the Reaver Carnage talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'area'],
  target: 'enemiesAround',
  radius: 1,
  cooldown: 35,
  effects: [
    { effect: { kind: 'damage', amount: 5, to: 'other' }, scale: { from: 'brawn', per: 1 / 3 } },
    { effect: { kind: 'applyStatus', status: 'status.bleeding', turns: SWEEP_BLEED_TURNS, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesNear', within: 1, atLeast: 2 }]],
});

// --- Bloodrage -----------------------------------------------------------------------------------

export const ABILITY_REAVER_RECKLESS_SWING: AbilityDef = defineAbility({
  id: 'ability.reaver_reckless_swing',
  name: 'Reckless Swing',
  description: 'A wild weapon blow: 2 less accuracy and 4 more damage. Used on an adjacent foe, the nearest first.',
  hint: 'Unlocked in the Reaver Bloodrage talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage'],
  target: 'enemy',
  range: 1,
  cooldown: 6,
  strike: { weapon: 'melee', accuracy: -2, damage: 4 },
  effects: [],
  useWhen: [[{ kind: 'foesNear', within: 1, atLeast: 1 }]],
  prefer: ['nearest'],
});

export const ABILITY_REAVER_BERSERK: AbilityDef = defineAbility({
  id: 'ability.reaver_berserk',
  name: 'Berserk',
  description:
    `The red haze: the user is Hasted and Emboldened (+1 accuracy, +1 damage) for ${BERSERK_TURNS} turns. Used with 2 or more foes adjacent, or below 50% HP with a foe adjacent, while not already Emboldened.`,
  hint: 'Unlocked in the Reaver Bloodrage talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['buff'],
  target: 'self',
  cooldown: 25,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.hasted', turns: BERSERK_TURNS, to: 'self' } },
    { effect: { kind: 'applyStatus', status: 'status.emboldened', turns: BERSERK_TURNS, to: 'self' } },
  ],
  useWhen: [
    [{ kind: 'foesNear', within: 1, atLeast: 2 }, { kind: 'lacksStatus', status: 'status.emboldened' }],
    [{ kind: 'selfHpBelow', percent: 50 }, { kind: 'foesNear', within: 1, atLeast: 1 }, { kind: 'lacksStatus', status: 'status.emboldened' }],
  ],
});

export const ABILITY_REAVER_UNDYING_RAGE: AbilityDef = defineAbility({
  id: 'ability.reaver_undying_rage',
  name: 'Undying Rage',
  description:
    `When a blow would drop the user to 0 HP, it stays on its feet at 1 HP and goes Berserk (Hasted and Emboldened) for ${BERSERK_TURNS} turns. Works once on each floor, even while Stunned.`,
  hint: 'Capstone of the Reaver Bloodrage talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['buff'],
  trigger: 'selfWouldFall',
  cooldown: 1,
  oncePerFloor: true,
  intercept: { leaveAt: 1 },
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.hasted', turns: BERSERK_TURNS, to: 'self' } },
    { effect: { kind: 'applyStatus', status: 'status.emboldened', turns: BERSERK_TURNS, to: 'self' } },
  ],
});

// --- Dread ---------------------------------------------------------------------------------------

export const ABILITY_REAVER_MENACE: AbilityDef = defineAbility({
  id: 'ability.reaver_menace',
  name: 'Menace',
  description: `A promise of violence at a foe in sight within 4 tiles: it is Weakened (deals less damage) for ${MENACE_TURNS} turns. Used on a foe that is not already Weakened, the strongest first.`,
  hint: 'Unlocked in the Reaver Dread talent tree once Training Grounds is open. Also unlocks the Dreadbringer role.',
  tags: ['martial'],
  abilityTags: ['debuff'],
  target: 'enemy',
  range: 4,
  cooldown: 10,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.weakened', turns: MENACE_TURNS, to: 'other' } }],
  useWhen: [[{ kind: 'lacksStatus', status: 'status.weakened' }, { kind: 'statusWouldLand' }]],
  prefer: ['strongest'],
});

export const ABILITY_REAVER_BELLOW: AbilityDef = defineAbility({
  id: 'ability.reaver_bellow',
  name: 'Bellow',
  description:
    `A roar that turns the stomach: every foe within 2 tiles is Feared (flees from the user) for ${BELLOW_FEAR_TURNS} turns. Used when 2 or more foes within 2 tiles can be Feared.`,
  hint: 'Unlocked in the Reaver Dread talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['control', 'area'],
  target: 'enemiesAround',
  radius: 2,
  cooldown: 20,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.feared', turns: BELLOW_FEAR_TURNS, to: 'other' } }],
  useWhen: [[{ kind: 'foesNear', within: 2, atLeast: 2 }, { kind: 'statusWouldLand', atLeast: 2 }]],
});

export const ABILITY_REAVER_COWING_BLOW: AbilityDef = defineAbility({
  id: 'ability.reaver_cowing_blow',
  name: 'Cowing Blow',
  description:
    `A weapon blow that breaks nerve: on a hit the foe is Feared for ${COWING_FEAR_TURNS} turns. Used on an adjacent foe that is hitting an ally and can be Feared.`,
  hint: 'Unlocked in the Reaver Dread talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'control'],
  target: 'enemy',
  range: 1,
  cooldown: 12,
  strike: { weapon: 'melee' },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.feared', turns: COWING_FEAR_TURNS, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'hitsAlly' }, { kind: 'statusWouldLand' }]],
  prefer: ['hitsAlly'],
});

export const ABILITY_REAVER_HARBINGER: AbilityDef = defineAbility({
  id: 'ability.reaver_harbinger',
  name: 'Harbinger',
  description:
    `Every foe within 3 tiles is Feared for ${HARBINGER_FEAR_TURNS} turns and Weakened for ${HARBINGER_WEAKEN_TURNS}. Used when 3 or more foes within 3 tiles can be affected.`,
  hint: 'Capstone of the Reaver Dread talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['control', 'area'],
  target: 'enemiesAround',
  radius: 3,
  cooldown: 50,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.feared', turns: HARBINGER_FEAR_TURNS, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.weakened', turns: HARBINGER_WEAKEN_TURNS, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesNear', within: 3, atLeast: 3 }, { kind: 'statusWouldLand', atLeast: 3 }]],
});

// --- Shared with the trees ----------------------------------------------------------------------

/**
 * Every Reaver ability that strikes or deals damage. A conditional bonus with no `abilities` field touches plain
 * weapon blows only, so the bonuses list these too (talent bonuses apply to ability blows).
 */
export const REAVER_DAMAGE_ABILITIES: readonly string[] = [
  ABILITY_REAVER_REND.id,
  ABILITY_REAVER_CLEAVE.id,
  ABILITY_REAVER_EXECUTE.id,
  ABILITY_REAVER_BUTCHERS_SWEEP.id,
  ABILITY_REAVER_RECKLESS_SWING.id,
  ABILITY_REAVER_COWING_BLOW.id,
];

/** The ones that roll to hit (an accuracy bonus reaches only these). */
export const REAVER_STRIKE_ABILITIES: readonly string[] = [
  ABILITY_REAVER_REND.id,
  ABILITY_REAVER_CLEAVE.id,
  ABILITY_REAVER_EXECUTE.id,
  ABILITY_REAVER_RECKLESS_SWING.id,
  ABILITY_REAVER_COWING_BLOW.id,
];

/** A conditional bonus under `when`, for plain blows and for the listed abilities. */
export function reaverBonus(
  stat: 'damage' | 'accuracy',
  value: number,
  when: Condition[],
  abilities: readonly string[] = stat === 'damage' ? REAVER_DAMAGE_ABILITIES : REAVER_STRIKE_ABILITIES,
): ConditionalModifier[] {
  return [
    { stat, op: 'add', value, when },
    { stat, op: 'add', value, when, abilities: [...abilities] },
  ];
}
