/**
 * Vanguard talent abilities (ETH-200): 13 abilities across Bulwark, Warlord and Breaker, matching
 * the design approved in `docs/design/m4-classes.html`.
 */
import { defineAbility } from './abilities';

// --- Bulwark ------------------------------------------------------------------------------------

export const ABILITY_VANGUARD_TAUNT = defineAbility({
  id: 'ability.vanguard_taunt',
  name: 'Taunt',
  description: 'Calls out nearby foes within 2 tiles in sight, forcing them to attack the Vanguard for 3 turns.',
  hint: 'Unlocked in the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['control'],
  target: 'enemiesAround',
  radius: 2,
  cooldown: 12,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.taunted', turns: 3, to: 'other' } }],
  useWhen: [
    [{ kind: 'hitsAlly', allyBelow: 60 }, { kind: 'statusWouldLand' }],
    [{ kind: 'hitsAlly', atLeast: 2 }, { kind: 'statusWouldLand' }],
  ],
});

export const ABILITY_VANGUARD_SHIELD_WALL = defineAbility({
  id: 'ability.vanguard_shield_wall',
  name: 'Shield Wall',
  description: 'Locks the shield in place, becoming Fortified (+2 armor) for 5 turns.',
  hint: 'Unlocked in the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shield'],
  abilityTags: ['buff'],
  target: 'self',
  cooldown: 18,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.fortified', turns: 5, potency: 2, to: 'self' } }],
  useWhen: [
    [{ kind: 'foesNear', within: 1, atLeast: 2 }, { kind: 'lacksStatus', status: 'status.fortified' }],
    [{ kind: 'selfHpBelow', percent: 50 }, { kind: 'foesNear', within: 1, atLeast: 1 }, { kind: 'lacksStatus', status: 'status.fortified' }],
  ],
});

export const ABILITY_VANGUARD_GUARDIAN = defineAbility({
  id: 'ability.vanguard_guardian',
  name: 'Guardian',
  description: 'Steps beside an adjacent ally for 4 turns so blows aimed at them strike the Vanguard instead.',
  hint: 'Unlocked in the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shield'],
  abilityTags: ['buff'],
  target: 'ally',
  notSelf: true,
  range: 1,
  cooldown: 15,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.guarded', turns: 4, to: 'other' } }],
  useWhen: [[{ kind: 'allyBeingHit', percent: 40 }, { kind: 'lacksStatus', status: 'status.guarded' }]],
  prefer: ['lowestHp'],
});

export const ABILITY_VANGUARD_UNYIELDING = defineAbility({
  id: 'ability.vanguard_unyielding',
  name: 'Unyielding',
  description: 'Once per floor, lethal damage that would drop the Vanguard to 0 HP leaves them standing at 1 HP.',
  hint: 'Pick-one choice in the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['buff'],
  trigger: 'selfWouldFall',
  intercept: { leaveAt: 1 },
  oncePerFloor: true,
  cooldown: 1,
  effects: [],
});

export const ABILITY_VANGUARD_LAST_BASTION = defineAbility({
  id: 'ability.vanguard_last_bastion',
  name: 'Last Bastion',
  description: 'When an ally within 3 tiles would fall, keeps them at 1 HP, Guards them for 3 turns, and braces with Shield Wall (+2 armor for 5 turns).',
  hint: 'Capstone of the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shield'],
  abilityTags: ['buff'],
  trigger: 'allyWouldFall',
  radius: 3,
  cooldown: 50,
  intercept: { leaveAt: 1 },
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.guarded', turns: 3, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.fortified', turns: 5, potency: 2, to: 'self' }, fromAbility: ABILITY_VANGUARD_SHIELD_WALL.id },
  ],
});

// --- Warlord ------------------------------------------------------------------------------------

export const ABILITY_VANGUARD_RALLYING_CRY = defineAbility({
  id: 'ability.vanguard_rallying_cry',
  name: 'Rallying Cry',
  description: 'Rallies allies within 4 tiles, making everyone Inspired (+1 accuracy, +1 damage) for 6 turns.',
  hint: 'Unlocked in the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['buff', 'area'],
  target: 'alliesAround',
  radius: 4,
  cooldown: 20,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.inspired', turns: 6, to: 'other' } }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }, { kind: 'foesInSight', atLeast: 2 }, { kind: 'lacksStatus', status: 'status.inspired' }]],
});

export const ABILITY_VANGUARD_HOLD_FAST = defineAbility({
  id: 'ability.vanguard_hold_fast',
  name: 'Hold Fast',
  description: 'Raises a Ward over allies within 4 tiles that absorbs 4 plus the Vanguard’s level for 8 turns.',
  hint: 'Unlocked in the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['buff', 'area'],
  target: 'alliesAround',
  radius: 4,
  cooldown: 25,
  effects: [{ effect: { kind: 'ward', amount: 4, turns: 8, to: 'other' }, scale: { from: 'level', per: 1 } }],
  useWhen: [
    [{ kind: 'hpBelow', percent: 70, atLeast: 2 }, { kind: 'lacksStatus', status: 'status.warded' }],
    [{ kind: 'foesInSight', atLeast: 3 }, { kind: 'lacksStatus', status: 'status.warded' }],
  ],
});

export const ABILITY_VANGUARD_BATTLE_ORDERS = defineAbility({
  id: 'ability.vanguard_battle_orders',
  name: 'Battle Orders',
  description: 'Drives an ally within 5 tiles forward, leaving them Hasted for 3 turns.',
  hint: 'Unlocked in the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['buff'],
  target: 'ally',
  notSelf: true,
  range: 5,
  cooldown: 25,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'other' } }],
  useWhen: [
    [{ kind: 'fightingFoeBelow', percent: 50 }, { kind: 'lacksStatus', status: 'status.hasted' }],
    [{ kind: 'isHealerWithAllyBelow', percent: 40 }, { kind: 'lacksStatus', status: 'status.hasted' }],
  ],
  prefer: ['lowestHp'],
});

export const ABILITY_VANGUARD_BANNER_OF_THE_GUILD = defineAbility({
  id: 'ability.vanguard_banner_of_the_guild',
  name: 'Banner of the Guild',
  description: 'Plants the guild banner on a tile in sight for 12 turns: allies within 3 tiles are Inspired and Fortified (+2 armor).',
  hint: 'Capstone of the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['buff', 'area'],
  target: 'tile',
  range: 5,
  radius: 3,
  cooldown: 60,
  effects: [
    {
      effect: {
        kind: 'createZone',
        name: 'Banner of the Guild',
        radius: 3,
        turns: 12,
        affects: 'allies',
        effects: [
          { kind: 'applyStatus', status: 'status.inspired', turns: 2 },
          { kind: 'applyStatus', status: 'status.fortified', turns: 2, potency: 2 },
        ],
      },
    },
  ],
  useWhen: [[{ kind: 'foesInSight', atLeast: 3 }, { kind: 'affectedAtLeast', n: 2 }]],
});

// --- Breaker ------------------------------------------------------------------------------------

export const ABILITY_VANGUARD_SUNDER = defineAbility({
  id: 'ability.vanguard_sunder',
  name: 'Sunder',
  description: 'Smashes through armor with a melee blow, leaving the foe Exposed (−2 armor) for 6 turns on a hit.',
  hint: 'Unlocked in the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['debuff', 'damage'],
  target: 'enemy',
  range: 1,
  cooldown: 10,
  strike: { weapon: 'melee' },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.exposed', turns: 6, potency: 2, to: 'other' }, when: 'hit' }],
  useWhen: [
    [{ kind: 'armorAtLeast', armor: 1 }, { kind: 'lacksStatus', status: 'status.exposed' }],
    [{ kind: 'isStrongestAdjacent' }, { kind: 'lacksStatus', status: 'status.exposed' }],
  ],
  prefer: ['strongest'],
});

export const ABILITY_VANGUARD_OVERPOWER = defineAbility({
  id: 'ability.vanguard_overpower',
  name: 'Overpower',
  description: 'Shoves an adjacent foe back 1 tile and leaves it Hobbled for 3 turns.',
  hint: 'Unlocked in the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['control'],
  target: 'enemy',
  range: 1,
  cooldown: 12,
  effects: [
    { effect: { kind: 'pushBack', tiles: 1, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.hobbled', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'hitsAlly', allyBelow: 60 }], [{ kind: 'isCaster' }]],
  prefer: ['hitsAlly', 'caster'],
});

export const ABILITY_VANGUARD_CRUSHING_BLOW = defineAbility({
  id: 'ability.vanguard_crushing_blow',
  name: 'Crushing Blow',
  description: 'A heavy melee blow with +4 damage.',
  hint: 'Unlocked in the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage'],
  target: 'enemy',
  range: 1,
  cooldown: 8,
  strike: { weapon: 'melee', damage: 4 },
  effects: [],
  useWhen: [[{ kind: 'survivesNormalBlow' }]],
  prefer: ['strongest'],
});

export const ABILITY_VANGUARD_EARTHSHAKER = defineAbility({
  id: 'ability.vanguard_earthshaker',
  name: 'Earthshaker',
  description: 'Slams the ground, leaving every foe within 2 tiles Stunned for 1 turn and Exposed (−2 armor) for 6 turns.',
  hint: 'Capstone of the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['control', 'area'],
  target: 'enemiesAround',
  radius: 2,
  cooldown: 40,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.stunned', turns: 1, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.exposed', turns: 6, potency: 2, to: 'other' } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 3 }]],
});
