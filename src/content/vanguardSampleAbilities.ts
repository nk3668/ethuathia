/**
 * Sample Vanguard abilities for ETH-088 (12 abilities across Bulwark, Warlord and Breaker).
 * Uses existing ETH-037 ability primitives; ETH-200 refines and expands class abilities later.
 */
import { defineAbility } from './abilities';

// --- Bulwark ------------------------------------------------------------------------------------

export const ABILITY_VANGUARD_SHIELD_SLAM = defineAbility({
  id: 'ability.vanguard_shield_slam',
  name: 'Shield Slam',
  description: 'A heavy boss-first blow that rattles the foe and leaves them stunned for a turn.',
  hint: 'Unlocked in the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shield'],
  abilityTags: ['control', 'damage'],
  target: 'enemy',
  range: 1,
  cooldown: 3,
  mp: 3,
  strike: { weapon: 'melee', damage: 2 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.stunned', turns: 2, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'foesNear', within: 1, atLeast: 1 }]],
  prefer: ['strongest', 'caster'],
});

export const ABILITY_VANGUARD_TAUNTING_ROAR = defineAbility({
  id: 'ability.vanguard_taunting_roar',
  name: 'Taunting Roar',
  description: 'Calls out nearby foes so they turn on the Vanguard, while bracing behind raised armor.',
  hint: 'Pick-one choice in the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['control', 'buff', 'area'],
  target: 'enemiesAround',
  radius: 3,
  cooldown: 6,
  mp: 4,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.taunted', turns: 3, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.fortified', turns: 3 } },
  ],
  useWhen: [[{ kind: 'foesNear', within: 3, atLeast: 1 }]],
});

export const ABILITY_VANGUARD_SHIELD_WALL = defineAbility({
  id: 'ability.vanguard_shield_wall',
  name: 'Shield Wall',
  description: 'Locks shields with nearby companions, guarding the company and raising a protective ward.',
  hint: 'Pick-one choice in the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shield'],
  abilityTags: ['buff', 'area'],
  target: 'alliesAround',
  radius: 2,
  cooldown: 6,
  mp: 4,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.guarded', turns: 3, to: 'other' } },
    { effect: { kind: 'ward', amount: 5, turns: 3 } },
  ],
  useWhen: [[{ kind: 'foesInSight', atLeast: 1 }, { kind: 'lacksStatus', status: 'status.guarded', atLeast: 1 }]],
});

export const ABILITY_VANGUARD_GUARDIAN_VOW = defineAbility({
  id: 'ability.vanguard_guardian_vow',
  name: "Guardian's Vow",
  description: 'Steps into a lethal blow aimed at an ally in reach, keeping them standing and wrapped in a ward.',
  hint: 'Capstone of the Vanguard Bulwark talent tree once Training Grounds is open.',
  tags: ['martial', 'shield'],
  abilityTags: ['buff', 'heal'],
  trigger: 'allyWouldFall',
  radius: 3,
  cooldown: 30,
  intercept: { leaveAt: 1 },
  effects: [
    { effect: { kind: 'ward', amount: 6, turns: 2, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.fortified', turns: 2 } },
  ],
});

// --- Warlord ------------------------------------------------------------------------------------

export const ABILITY_VANGUARD_RALLYING_CRY = defineAbility({
  id: 'ability.vanguard_rallying_cry',
  name: 'Rallying Cry',
  description: 'Steadies companions within earshot, restoring their breath and sharpening their strikes.',
  hint: 'Unlocked in the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['heal', 'buff', 'area'],
  target: 'alliesAround',
  radius: 3,
  cooldown: 6,
  mp: 4,
  effects: [
    { effect: { kind: 'heal', amount: 4, to: 'other' }, scale: { from: 'grit', per: 0.25 } },
    { effect: { kind: 'applyStatus', status: 'status.inspired', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'hpBelow', percent: 85, atLeast: 1 }], [{ kind: 'foesInSight', atLeast: 1 }, { kind: 'lacksStatus', status: 'status.inspired', atLeast: 1 }]],
});

export const ABILITY_VANGUARD_WAR_HORN = defineAbility({
  id: 'ability.vanguard_war_horn',
  name: 'War Horn',
  description: 'A sharp brass blast that spurs nearby allies to push forward faster and hit harder.',
  hint: 'Pick-one choice in the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['buff', 'area'],
  target: 'alliesAround',
  radius: 3,
  cooldown: 7,
  mp: 5,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.emboldened', turns: 3, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.hasted', turns: 2, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesInSight', atLeast: 1 }, { kind: 'lacksStatus', status: 'status.emboldened', atLeast: 1 }]],
});

export const ABILITY_VANGUARD_DREAD_SHOUT = defineAbility({
  id: 'ability.vanguard_dread_shout',
  name: 'Dread Shout',
  description: 'Bellows across the room, shaking nearby foes with dread and leaving their guard wide open.',
  hint: 'Pick-one choice in the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'shout'],
  abilityTags: ['debuff', 'control', 'area'],
  target: 'enemiesAround',
  radius: 3,
  cooldown: 7,
  mp: 5,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.feared', turns: 2, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.exposed', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesNear', within: 3, atLeast: 1 }]],
});

export const ABILITY_VANGUARD_WARLORDS_BANNER = defineAbility({
  id: 'ability.vanguard_warlords_banner',
  name: "Warlord's Banner",
  description: 'Plants the company standard, mending allies within reach while hardening their ranks.',
  hint: 'Capstone of the Vanguard Warlord talent tree once Training Grounds is open.',
  tags: ['martial', 'banner'],
  abilityTags: ['heal', 'buff', 'area'],
  target: 'alliesAround',
  radius: 4,
  cooldown: 10,
  mp: 6,
  effects: [
    { effect: { kind: 'heal', amount: 6, to: 'other' }, scale: { from: 'grit', per: 0.35 } },
    { effect: { kind: 'applyStatus', status: 'status.fortified', turns: 4, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.inspired', turns: 4, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesInSight', atLeast: 1 }], [{ kind: 'hpBelow', percent: 80, atLeast: 1 }]],
});

// --- Breaker ------------------------------------------------------------------------------------

export const ABILITY_VANGUARD_CRUSHING_STRIKE = defineAbility({
  id: 'ability.vanguard_crushing_strike',
  name: 'Crushing Strike',
  description: 'Brings the weapon down through armor, dealing bonus damage and leaving the target exposed.',
  hint: 'Unlocked in the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'debuff'],
  target: 'enemy',
  range: 1,
  cooldown: 4,
  mp: 3,
  strike: { weapon: 'melee', damage: 3 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.exposed', turns: 3, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'foesNear', within: 1, atLeast: 1 }]],
  prefer: ['strongest', 'lowestHp'],
});

export const ABILITY_VANGUARD_BULL_RUSH = defineAbility({
  id: 'ability.vanguard_bull_rush',
  name: 'Bull Rush',
  description: 'Drives a shoulder into an adjacent foe, knocking them back two tiles and hobbling their footing.',
  hint: 'Pick-one choice in the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'control'],
  target: 'enemy',
  range: 1,
  cooldown: 5,
  mp: 4,
  strike: { weapon: 'melee', damage: 2 },
  effects: [
    { effect: { kind: 'pushBack', tiles: 2, to: 'other' }, when: 'hit' },
    { effect: { kind: 'applyStatus', status: 'status.hobbled', turns: 2, to: 'other' }, when: 'hit' },
  ],
  useWhen: [[{ kind: 'foesNear', within: 1, atLeast: 1 }]],
  prefer: ['strongest', 'caster'],
});

export const ABILITY_VANGUARD_SWEEPING_ARC = defineAbility({
  id: 'ability.vanguard_sweeping_arc',
  name: 'Sweeping Arc',
  description: 'Cleaves through every adjacent enemy in a wide arc, opening bleeding wounds.',
  hint: 'Pick-one choice in the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['damage', 'area', 'debuff'],
  target: 'enemiesAround',
  radius: 1,
  cooldown: 5,
  mp: 4,
  effects: [
    { effect: { kind: 'damage', amount: 5, to: 'other' }, scale: { from: 'brawn', per: 0.35 } },
    { effect: { kind: 'applyStatus', status: 'status.bleeding', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }], [{ kind: 'foesNear', within: 1, atLeast: 1 }]],
});

export const ABILITY_VANGUARD_DECISIVE_FINISH = defineAbility({
  id: 'ability.vanguard_decisive_finish',
  name: 'Decisive Finish',
  description: 'Felling a foe catches your breath at once, healing a little and hastening the next stride.',
  hint: 'Capstone of the Vanguard Breaker talent tree once Training Grounds is open.',
  tags: ['martial'],
  abilityTags: ['buff', 'heal'],
  trigger: 'kill',
  cooldown: 1,
  effects: [
    { effect: { kind: 'heal', amount: 4 } },
    { effect: { kind: 'applyStatus', status: 'status.hasted', turns: 2 } },
  ],
});
