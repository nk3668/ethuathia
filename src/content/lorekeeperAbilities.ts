/**
 * The ten abilities the Lorekeeper's talent trees grant (ETH-203), with the numbers Nate approved
 * on the M4 class design page (`docs/design/m4-classes.html`, stage 2). Every one is data for the
 * ability engine: the AI has no code for any of them. Nothing here is a starting ability; a talent
 * node grants each (`lorekeeperTalents.ts`, `lorekeeperHexcraft.ts`, `lorekeeperInsight.ts`).
 * Call Back, the Mending capstone, arrives with ETH-173.
 */
import { defineAbility } from './abilities';
import type { AbilityDef, AbilityScale } from './abilities';
import { ITEM_CALLING_SALT } from './reagentItems';
import { STATUS_FRAIL, UNRAVEL_STATUSES } from './lorekeeperStatuses';

/** Renewing's strength: potency 1 + Wits/26, rounded, so it heals 2 a turn at Wits 13. */
export const RENEWING_SCALE: AbilityScale = { from: 'wits', per: 1 / 26, into: 'potency', round: 'round' };

/** How many turns Frail lasts after Call Back brings an ally back (also clears on leaving the floor). */
export const CALL_BACK_FRAIL_TURNS = 20;

// --- Mending -------------------------------------------------------------------------------------

export const ABILITY_RENEW: AbilityDef = defineAbility({
  id: 'ability.renew',
  name: 'Renew',
  description:
    'A slow, steady mending. Leaves an ally in sight within 5 tiles Renewing for 8 turns: it heals a little every turn, 2 HP at Wits 13. ' +
    'Used on an ally below 80% HP who is not already Renewing, preferring one who is being hit.',
  hint: 'Closes the wound a little more with every breath.',
  tags: [],
  abilityTags: ['heal'],
  target: 'ally',
  range: 5,
  cooldown: 8,
  mp: 3,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.renewing', turns: 8, to: 'other' }, scale: RENEWING_SCALE }],
  useWhen: [[{ kind: 'hpBelow', percent: 80 }, { kind: 'lacksStatus', status: 'status.renewing' }]],
  prefer: ['engaged', 'lowestHp'],
});

export const ABILITY_SANCTUARY_WARD: AbilityDef = defineAbility({
  id: 'ability.sanctuary_ward',
  name: 'Sanctuary Ward',
  description:
    'Raises a shell of light around an ally in sight within 5 tiles: a Ward that soaks up 5 plus half of Wits damage and lasts 8 turns. ' +
    'Used on an ally below 60% HP who is being hit and has no Ward.',
  hint: 'A hand of light between the blow and the wound.',
  tags: [],
  abilityTags: ['buff'],
  target: 'ally',
  range: 5,
  cooldown: 18,
  mp: 4,
  effects: [{ effect: { kind: 'ward', amount: 5, turns: 8, to: 'other' }, scale: { from: 'wits', per: 0.5 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 60 }, { kind: 'engaged' }, { kind: 'lacksStatus', status: 'status.warded' }]],
  prefer: ['engaged', 'lowestHp'],
});

export const ABILITY_CALL_BACK: AbilityDef = defineAbility({
  id: 'ability.call_back',
  name: 'Call Back',
  description:
    'The Mending capstone. Calls an adjacent fallen ally back to their feet at a third of their HP, leaving them Frail for 20 turns (or until leaving the floor). ' +
    'Costs 12 MP and one Calling salt; usable once per floor when no foe is within 3 tiles.',
  hint: 'A quiet litany spoken over hearth-salt to pull a companion back from the edge.',
  tags: [],
  abilityTags: ['heal'],
  target: 'fallenAlly',
  range: 1,
  cooldown: 1,
  mp: 12,
  reagent: ITEM_CALLING_SALT.id,
  oncePerFloor: true,
  effects: [{ effect: { kind: 'revive', hpShare: 1 / 3, status: STATUS_FRAIL.id, turns: CALL_BACK_FRAIL_TURNS, to: 'other' } }],
  useWhen: [[{ kind: 'foesNear', within: 3, atMost: 0 }]],
  prefer: ['nearest'],
});

// --- Hexcraft ------------------------------------------------------------------------------------

export const ABILITY_FRAILTY: AbilityDef = defineAbility({
  id: 'ability.frailty',
  name: 'Frailty',
  description:
    'A curse that saps a foe in sight within 6 tiles: Weakened (it deals less damage) and Exposed (less armor) for 5 turns. ' +
    'Used on a foe that is hitting an ally and is not already Weakened, the strongest first.',
  hint: 'Whispers the foe’s own weakness back at it.',
  tags: [],
  abilityTags: ['debuff'],
  target: 'enemy',
  range: 6,
  cooldown: 10,
  mp: 2,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.weakened', turns: 5, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.exposed', turns: 5, to: 'other' } },
  ],
  useWhen: [[{ kind: 'hitsAlly' }, { kind: 'lacksStatus', status: 'status.weakened' }]],
  prefer: ['strongest'],
});

export const ABILITY_HUSH: AbilityDef = defineAbility({
  id: 'ability.hush',
  name: 'Hush',
  description:
    'Closes a caster’s throat. A foe in sight within 6 tiles is Silenced for 3 turns: no abilities or monster powers. ' +
    'Used on a caster that can be Silenced (not one that has just recovered its voice).',
  hint: 'The spell dies unspoken.',
  tags: [],
  abilityTags: ['control'],
  target: 'enemy',
  range: 6,
  cooldown: 14,
  mp: 3,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.silenced', turns: 3, to: 'other' } }],
  useWhen: [[{ kind: 'isCaster' }, { kind: 'statusWouldLand' }]],
  prefer: ['caster'],
});

export const ABILITY_LEADEN_LIMBS: AbilityDef = defineAbility({
  id: 'ability.leaden_limbs',
  name: 'Leaden Limbs',
  description:
    'A curse of heaviness on a foe in sight within 6 tiles and every foe within 1 tile of it: Chilled (acts more slowly) for 4 turns. ' +
    'Used when at least 2 foes would be slowed.',
  hint: 'Every step costs twice what it should.',
  tags: [],
  abilityTags: ['control', 'area'],
  target: 'enemy',
  range: 6,
  radius: 1,
  cooldown: 18,
  mp: 5,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.chilled', turns: 4, to: 'other' } }],
  useWhen: [[{ kind: 'affectedAtLeast', n: 2 }, { kind: 'statusWouldLand', atLeast: 2 }]],
});

export const ABILITY_UNMAKING: AbilityDef = defineAbility({
  id: 'ability.unmaking',
  name: 'Unmaking',
  description:
    'The Hexcraft capstone. Unpicks a foe in sight within 6 tiles and every foe within 2 tiles of it: Silenced for 3 turns, and Weakened and Exposed for 6. ' +
    'Used when at least 3 foes would be affected.',
  hint: 'Pulls the thread and the whole garment comes apart.',
  tags: [],
  abilityTags: ['debuff', 'area'],
  target: 'enemy',
  range: 6,
  radius: 2,
  cooldown: 45,
  mp: 8,
  effects: [
    { effect: { kind: 'applyStatus', status: 'status.silenced', turns: 3, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.weakened', turns: 6, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.exposed', turns: 6, to: 'other' } },
  ],
  useWhen: [[{ kind: 'affectedAtLeast', n: 3 }, { kind: 'statusWouldLand', atLeast: 3 }]],
});

// --- Insight -------------------------------------------------------------------------------------

export const ABILITY_CLARITY: AbilityDef = defineAbility({
  id: 'ability.clarity',
  name: 'Clarity',
  description:
    'A moment of stillness that clears the mind: the user recovers 4 plus a quarter of Wits MP. ' +
    'Used when its MP is below a third and a foe is in sight, or an ally in sight is below 60% HP.',
  hint: 'Breathe in, and the well fills.',
  tags: [],
  abilityTags: ['buff'],
  target: 'self',
  cooldown: 30,
  effects: [{ effect: { kind: 'restoreMp', amount: 4, to: 'self' }, scale: { from: 'wits', per: 0.25 } }],
  useWhen: [
    [{ kind: 'selfMpBelow', percent: 33 }, { kind: 'foesInSight' }],
    [{ kind: 'selfMpBelow', percent: 33 }, { kind: 'partyHpBelow', percent: 60 }],
  ],
});

export const ABILITY_FORESIGHT: AbilityDef = defineAbility({
  id: 'ability.foresight',
  name: 'Foresight',
  description:
    'Shows an ally in sight within 5 tiles the blow before it lands: Foreseen (+2 evasion) for 5 turns. ' +
    'Used on an ally who is being hit and is not already Foreseen.',
  hint: 'A glimpse of the next heartbeat.',
  tags: [],
  abilityTags: ['buff'],
  target: 'ally',
  range: 5,
  cooldown: 15,
  mp: 3,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.foreseen', turns: 5, to: 'other' } }],
  useWhen: [[{ kind: 'engaged' }, { kind: 'lacksStatus', status: 'status.foreseen' }]],
  prefer: ['lowestHp'],
});

export const ABILITY_UNRAVEL: AbilityDef = defineAbility({
  id: 'ability.unravel',
  name: 'Unravel',
  description:
    'Pulls the helpful magic off a foe in sight within 6 tiles: Emboldened, Hasted, Warded, Fortified, Regenerating and Inspired are stripped. ' +
    'Used on a foe that has one of them.',
  hint: 'Every bolstering word, undone.',
  tags: [],
  abilityTags: ['debuff'],
  target: 'enemy',
  range: 6,
  cooldown: 15,
  mp: 3,
  effects: [{ effect: { kind: 'removeStatus', statuses: UNRAVEL_STATUSES, to: 'other' } }],
  useWhen: [[{ kind: 'hasStatus', statuses: UNRAVEL_STATUSES }]],
});

export const ABILITY_MOMENT_OF_CLARITY: AbilityDef = defineAbility({
  id: 'ability.moment_of_clarity',
  name: 'Moment of Clarity',
  description:
    'The Insight capstone. Everything in the room slows to a crawl: every ally within 4 tiles, the user included, has every other running ability cooldown cut by 6 turns and regains 4 MP. ' +
    'Used when 3 or more foes are in sight and 2 or more abilities are recovering.',
  hint: 'The whole party catches its breath at once.',
  tags: [],
  abilityTags: ['buff', 'area'],
  target: 'alliesAround',
  radius: 4,
  cooldown: 60,
  effects: [
    { effect: { kind: 'cutCooldowns', turns: 6, to: 'other' } },
    { effect: { kind: 'restoreMp', amount: 4, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesInSight', atLeast: 3 }, { kind: 'abilitiesRecovering', atLeast: 2 }]],
});
