/**
 * Runeward talent-tree abilities (ETH-221): 13 abilities across Aegis (5), Sigilcraft (4),
 * and Spellblade (4). Built purely on origin/main ability primitives.
 */
import { defineAbility } from './abilities';
import type { AbilityDef } from './abilities';

// --- Aegis (5) ----------------------------------------------------------------------------------

export const ABILITY_RUNEWARD_BECKONING_SIGIL: AbilityDef = defineAbility({
  id: 'ability.beckoning_sigil',
  name: 'Beckoning Sigil',
  description:
    'Sketches a stinging ward-mark in the air that draws nearby foes onto the Runeward, forcing them into tunnel vision for 3 turns.',
  hint: 'A flaring rune that pulls every stray blade onto one shield.',
  tags: [],
  abilityTags: ['control'],
  target: 'enemiesAround',
  radius: 2,
  cooldown: 12,
  mp: 3,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.taunted', turns: 3, to: 'other' } }],
  useWhen: [[{ kind: 'hitsAlly', allyBelow: 65 }, { kind: 'statusWouldLand' }], [{ kind: 'affectedAtLeast', n: 2 }, { kind: 'statusWouldLand' }]],
});

export const ABILITY_RUNEWARD_INTERPOSE_WARD: AbilityDef = defineAbility({
  id: 'ability.interpose_ward',
  name: 'Interpose Ward',
  description:
    'Casts a protective ward over a nearby companion (4 plus a quarter of Wits for 7 turns) and guards them so incoming blows strike the Runeward instead.',
  hint: 'A chalk-bound tether that catches blows meant for a companion.',
  tags: [],
  abilityTags: ['buff'],
  target: 'ally',
  notSelf: true,
  range: 2,
  cooldown: 16,
  mp: 4,
  effects: [
    { effect: { kind: 'ward', amount: 4, turns: 7, to: 'other' }, scale: { from: 'wits', per: 0.25 } },
    { effect: { kind: 'applyStatus', status: 'status.guarded', turns: 3, to: 'other' } },
  ],
  useWhen: [
    [{ kind: 'hpBelow', percent: 55 }, { kind: 'lacksStatus', status: 'status.guarded' }],
    [{ kind: 'hpBelow', percent: 45 }, { kind: 'lacksStatus', status: 'status.warded' }],
  ],
  prefer: ['lowestHp'],
});

export const ABILITY_RUNEWARD_SANCTUARY_SHELL: AbilityDef = defineAbility({
  id: 'ability.sanctuary_shell',
  name: 'Sanctuary Shell',
  description:
    'Locks a dense rune shell over the caster, fortifying armor (+2) for 5 turns and washing away 1 harmful status.',
  hint: 'A tight-drawn ward that hardens armor and sheds a lingering hex.',
  tags: [],
  abilityTags: ['buff'],
  target: 'self',
  cooldown: 18,
  mp: 4,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.fortified', turns: 5, potency: 2, to: 'self' } },
    { effect: { kind: 'removeStatus', which: 'harmful', max: 1, to: 'self' } },
  ],
  useWhen: [
    [{ kind: 'foesNear', within: 1, atLeast: 2 }, { kind: 'lacksStatus', status: 'status.fortified' }],
    [{ kind: 'selfHpBelow', percent: 55 }, { kind: 'foesNear', within: 1, atLeast: 1 }, { kind: 'lacksStatus', status: 'status.fortified' }],
  ],
});

export const ABILITY_RUNEWARD_WARD_OF_LAST_BREATH: AbilityDef = defineAbility({
  id: 'ability.ward_of_last_breath',
  name: 'Ward of Last Breath',
  description:
    'Once per floor, a blow that would fell the Runeward stops short at 1 HP and raises a desperate Ward (6 plus a quarter of Wits for 4 turns).',
  hint: 'A final sigil etched beneath the ribs that refuses the last blow.',
  tags: [],
  abilityTags: ['buff'],
  trigger: 'selfWouldFall',
  cooldown: 1,
  oncePerFloor: true,
  intercept: { leaveAt: 1 },
  effects: [{ effect: { kind: 'ward', amount: 6, turns: 4, to: 'self' }, scale: { from: 'wits', per: 0.25 } }],
});

export const ABILITY_RUNEWARD_DOME_OF_CHALK: AbilityDef = defineAbility({
  id: 'ability.dome_of_chalk',
  name: 'Dome of Chalk',
  description:
    'Chalks a lasting sanctuary circle of radius 2 for 10 turns; each turn, allies inside gain a 3-point Ward for 3 turns and Fortified (+2 armor) for 2 turns.',
  hint: 'Capstone of the Aegis tree: a chalked dome that keeps the company standing.',
  tags: [],
  abilityTags: ['buff', 'area'],
  target: 'tile',
  range: 3,
  radius: 2,
  cooldown: 50,
  mp: 8,
  effects: [
    {
      effect: {
        kind: 'createZone',
        name: 'Dome of Chalk',
        radius: 2,
        turns: 10,
        affects: 'allies',
        effects: [
          { kind: 'ward', amount: 3, turns: 3 },
          { kind: 'applyStatus', status: 'status.fortified', turns: 2, potency: 2 },
        ],
      },
    },
  ],
  useWhen: [
    [{ kind: 'affectedAtLeast', n: 2 }, { kind: 'foesInSight', atLeast: 2 }],
    [{ kind: 'selfHpBelow', percent: 50 }, { kind: 'foesNear', within: 2, atLeast: 2 }],
  ],
});

// --- Sigilcraft (4) -----------------------------------------------------------------------------

export const ABILITY_RUNEWARD_SNARE_GLYPH: AbilityDef = defineAbility({
  id: 'ability.snare_glyph',
  name: 'Snare Glyph',
  description:
    'Snaps a cold binding sigil beneath a foe within 3 tiles, leaving it Rooted and Chilled for 3 turns.',
  hint: 'A frost-bitten glyph that pins boots fast to the flagstones.',
  tags: [],
  abilityTags: ['control', 'debuff'],
  target: 'enemy',
  range: 3,
  cooldown: 10,
  mp: 3,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.rooted', turns: 3, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.chilled', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'statusWouldLand' }]],
  prefer: ['hitsAlly', 'strongest'],
});

export const ABILITY_RUNEWARD_NULL_CIRCLE: AbilityDef = defineAbility({
  id: 'ability.null_circle',
  name: 'Null Circle',
  description:
    'Traces an anti-magic circle around a foe within 4 tiles, Silencing enemies in a 1-tile splash for 3 turns and stripping 1 helpful status.',
  hint: 'A hushed rune ring that snaps chants mid-breath and unravels boons.',
  tags: [],
  abilityTags: ['control', 'debuff'],
  target: 'enemy',
  range: 4,
  radius: 1,
  cooldown: 16,
  mp: 4,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.silenced', turns: 3, to: 'other' } },
    { effect: { kind: 'removeStatus', which: 'helpful', max: 1, to: 'other' } },
  ],
  useWhen: [
    [{ kind: 'isCaster' }, { kind: 'statusWouldLand' }],
    [{ kind: 'affectedAtLeast', n: 2 }, { kind: 'statusWouldLand' }],
  ],
  prefer: ['caster', 'strongest'],
});

export const ABILITY_RUNEWARD_MIRE_RUNE: AbilityDef = defineAbility({
  id: 'ability.mire_rune',
  name: 'Mire Rune',
  description:
    'Scribes a dragging mire rune on a tile within 4 tiles for 8 turns; each turn, foes inside are Chilled and Weakened for 2 turns.',
  hint: 'A leaden floor sigil that saps speed and strength from every step.',
  tags: [],
  abilityTags: ['control', 'area'],
  target: 'tile',
  range: 4,
  radius: 2,
  cooldown: 22,
  mp: 5,
  effects: [
    {
      effect: {
        kind: 'createZone',
        name: 'Mire Rune',
        radius: 2,
        turns: 8,
        affects: 'foes',
        effects: [
          { kind: 'applyStatus', status: 'status.chilled', turns: 2 },
          { kind: 'applyStatus', status: 'status.weakened', turns: 2 },
        ],
      },
    },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }, { kind: 'statusWouldLand' }]],
});

export const ABILITY_RUNEWARD_SEAL_OF_REPULSION: AbilityDef = defineAbility({
  id: 'ability.seal_of_repulsion',
  name: 'Seal of Repulsion',
  description:
    'Detonates a broad repulsion seal within 3 tiles, pushing foes back 2 tiles, leaving them Dazzled (4 turns) and Weakened (5 turns), and dealing 3 plus a quarter of Wits damage.',
  hint: 'Capstone of the Sigilcraft tree: a shockwave of chalk and light that clears the room.',
  tags: [],
  abilityTags: ['control', 'area'],
  target: 'enemiesAround',
  radius: 3,
  cooldown: 45,
  mp: 8,
  effects: [
    { effect: { kind: 'pushBack', tiles: 2, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.dazzled', turns: 4, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.weakened', turns: 5, to: 'other' } },
    { effect: { kind: 'damage', amount: 3, to: 'other' }, scale: { from: 'wits', per: 0.25 } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 3 }]],
});

// --- Spellblade (4) -----------------------------------------------------------------------------

export const ABILITY_RUNEWARD_RUNE_STRIKE: AbilityDef = defineAbility({
  id: 'ability.rune_strike',
  name: 'Rune Strike',
  description:
    'Channels a crackling rune through a melee strike (+2 damage) that leaves the target Exposed for 4 turns on a hit, while keeping at least 3 MP in reserve.',
  hint: 'A rune-edged blow that pries open armor for the next hit.',
  tags: [],
  abilityTags: ['damage', 'debuff'],
  target: 'enemy',
  range: 1,
  cooldown: 6,
  mp: 2,
  strike: { weapon: 'melee', damage: 2 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.exposed', turns: 4, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'mpLeft', atLeast: 3 }]],
  prefer: ['strongest'],
});

export const ABILITY_RUNEWARD_ARCANE_LASH: AbilityDef = defineAbility({
  id: 'ability.arcane_lash',
  name: 'Arcane Lash',
  description:
    'Whips a searing ribbon of rune-fire at a foe within 2 tiles, dealing 3 plus a quarter of Wits damage and leaving it Burning for 3 turns.',
  hint: 'A short-reach arc of rune fire that catches robes and hides alight.',
  tags: [],
  abilityTags: ['damage', 'debuff'],
  target: 'enemy',
  range: 2,
  cooldown: 10,
  mp: 3,
  effects: [
    { effect: { kind: 'damage', amount: 3, to: 'other' }, scale: { from: 'wits', per: 0.25 } },
    { effect: { kind: 'applyStatus', status: 'status.burning', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'lacksStatus', status: 'status.burning' }, { kind: 'mpLeft', atLeast: 3 }], [{ kind: 'mpLeft', atLeast: 5 }]],
  prefer: ['caster', 'strongest'],
});

export const ABILITY_RUNEWARD_SHATTERING_SWEEP: AbilityDef = defineAbility({
  id: 'ability.shattering_sweep',
  name: 'Shattering Sweep',
  description:
    'Sweeps a burst of force through every adjacent enemy, dealing 3 plus 30% of Wits damage and shoving them back 1 tile.',
  hint: 'A wide rune-charged arc that bruises and scatters surrounding foes.',
  tags: [],
  abilityTags: ['damage', 'area'],
  target: 'enemiesAround',
  radius: 1,
  cooldown: 14,
  mp: 4,
  effects: [
    { effect: { kind: 'damage', amount: 3, to: 'other' }, scale: { from: 'wits', per: 0.3 } },
    { effect: { kind: 'pushBack', tiles: 1, to: 'other' } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }]],
});

export const ABILITY_RUNEWARD_SUNDER_THE_WARD: AbilityDef = defineAbility({
  id: 'ability.sunder_the_ward',
  name: 'Sunder the Ward',
  description:
    'Breaks a stored ward outward across 2 tiles, dealing 6 plus 40% of Wits damage, leaving foes Exposed (5 turns) and Burning (3 turns), and raising a 4 plus a quarter of Wits self Ward.',
  hint: 'Capstone of the Spellblade tree: turns ward-craft into a blazing blast.',
  tags: [],
  abilityTags: ['damage', 'area'],
  target: 'enemiesAround',
  radius: 2,
  cooldown: 35,
  mp: 8,
  effects: [
    { effect: { kind: 'damage', amount: 6, to: 'other' }, scale: { from: 'wits', per: 0.4 } },
    { effect: { kind: 'applyStatus', status: 'status.exposed', turns: 5, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.burning', turns: 3, to: 'other' } },
    { effect: { kind: 'ward', amount: 4, turns: 4, to: 'self' }, scale: { from: 'wits', per: 0.25 } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 3 }]],
});
