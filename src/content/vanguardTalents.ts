/**
 * Vanguard talent trees (ETH-200): Bulwark, Warlord and Breaker (79 spendable points across
 * 38 nodes), matching `docs/design/m4-classes.html`.
 */
import { defineTalent, defineTalentTree } from './talents';
import {
  ABILITY_VANGUARD_BANNER_OF_THE_GUILD,
  ABILITY_VANGUARD_BATTLE_ORDERS,
  ABILITY_VANGUARD_CRUSHING_BLOW,
  ABILITY_VANGUARD_EARTHSHAKER,
  ABILITY_VANGUARD_GUARDIAN,
  ABILITY_VANGUARD_HOLD_FAST,
  ABILITY_VANGUARD_LAST_BASTION,
  ABILITY_VANGUARD_OVERPOWER,
  ABILITY_VANGUARD_RALLYING_CRY,
  ABILITY_VANGUARD_SHIELD_WALL,
  ABILITY_VANGUARD_SUNDER,
  ABILITY_VANGUARD_TAUNT,
  ABILITY_VANGUARD_UNYIELDING,
} from './vanguardAbilities';

const HINT_BULWARK = 'A Vanguard talent in the Bulwark tree.';
const HINT_WARLORD = 'A Vanguard talent in the Warlord tree.';
const HINT_BREAKER = 'A Vanguard talent in the Breaker tree.';

// --- Trees --------------------------------------------------------------------------------------

export const TREE_VANGUARD_BULWARK = defineTalentTree({
  id: 'talent_tree.vanguard_bulwark',
  name: 'Bulwark',
  description: 'Holding the front: draw blows, take them, cover allies.',
  hint: 'The Vanguard’s tanking talent tree: taunts, guards, and unyielding defense.',
  tags: ['defense', 'tanking'],
  classId: 'class.vanguard',
  order: 0,
});

export const TREE_VANGUARD_WARLORD = defineTalentTree({
  id: 'talent_tree.vanguard_warlord',
  name: 'Warlord',
  description: 'Leading the party: shouts, orders and staying power for everyone.',
  hint: 'The Vanguard’s support talent tree: shouts, wards, and party auras.',
  tags: ['support', 'buff'],
  classId: 'class.vanguard',
  order: 1,
});

export const TREE_VANGUARD_BREAKER = defineTalentTree({
  id: 'talent_tree.vanguard_breaker',
  name: 'Breaker',
  description: 'Breaking the enemy: armor, footing and nerve.',
  hint: 'The Vanguard’s offense talent tree: heavy blows, shoves, and broken armor.',
  tags: ['offense', 'control'],
  classId: 'class.vanguard',
  order: 2,
});

// --- Bulwark (26 points) ------------------------------------------------------------------------

export const TALENT_VANGUARD_TAUNT = defineTalent({
  id: 'talent.vanguard_taunt',
  name: 'Taunt',
  kind: 'ability',
  description: 'Teaches Taunt: foes within 2 tiles in sight are Taunted for 3 turns.',
  hint: HINT_BULWARK,
  tags: ['control', 'tanking'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 1,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_TAUNT.id }],
});

export const TALENT_VANGUARD_THICK_HIDE = defineTalent({
  id: 'talent.vanguard_thick_hide',
  name: 'Thick Hide',
  kind: 'passive',
  description: 'Grants +3 max HP per rank.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 1,
  column: 1,
  maxRank: 5,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] } }],
});

export const TALENT_VANGUARD_SHIELD_WALL = defineTalent({
  id: 'talent.vanguard_shield_wall',
  name: 'Shield Wall',
  kind: 'ability',
  description: 'Teaches Shield Wall: Fortified (+2 armor) for 5 turns.',
  hint: HINT_BULWARK,
  tags: ['defense', 'buff'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 2,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_SHIELD_WALL.id }],
});

export const TALENT_VANGUARD_WIDE_TAUNT = defineTalent({
  id: 'talent.vanguard_wide_taunt',
  name: 'Wide Taunt',
  kind: 'upgrade',
  description: 'Taunt: +1 radius at ranks 2 and 3, and −2 cooldown per rank.',
  hint: HINT_BULWARK,
  tags: ['control', 'tanking'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 2,
  column: 1,
  maxRank: 3,
  requires: [TALENT_VANGUARD_TAUNT.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_TAUNT.id], radiusByRank: [0, 1, 2], cooldownAdd: -2 }],
});

export const TALENT_VANGUARD_STEADFAST = defineTalent({
  id: 'talent.vanguard_steadfast',
  name: 'Steadfast',
  kind: 'passive',
  description: '+5% status resistance per rank.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 2,
  column: 2,
  maxRank: 5,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});

export const TALENT_VANGUARD_GUARDIAN = defineTalent({
  id: 'talent.vanguard_guardian',
  name: 'Guardian',
  kind: 'ability',
  description: 'Teaches Guardian: Guards an adjacent ally for 4 turns so blows aimed at them strike the Vanguard.',
  hint: HINT_BULWARK,
  tags: ['defense', 'buff'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 3,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_GUARDIAN.id }],
});

export const TALENT_VANGUARD_UNYIELDING = defineTalent({
  id: 'talent.vanguard_unyielding',
  name: 'Unyielding',
  kind: 'passive',
  description: 'Once a floor, a blow that would drop the Vanguard to 0 leaves 1 HP. Pick this or Second Breath.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 3,
  column: 1,
  exclusiveGroup: 'talent_tree.vanguard_bulwark.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_UNYIELDING.id }],
});

export const TALENT_VANGUARD_SECOND_BREATH = defineTalent({
  id: 'talent.vanguard_second_breath',
  name: 'Second Breath',
  kind: 'upgrade',
  description: 'Second Wind heals half again as much and its cooldown drops by 10. Pick this or Unyielding.',
  hint: HINT_BULWARK,
  tags: ['heal'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 3,
  column: 2,
  exclusiveGroup: 'talent_tree.vanguard_bulwark.row3',
  grants: [{ kind: 'abilityMod', abilities: ['ability.second_wind'], effectAmountPct: 50, cooldownAdd: -10 }],
});

export const TALENT_VANGUARD_BASTION = defineTalent({
  id: 'talent.vanguard_bastion',
  name: 'Bastion',
  kind: 'upgrade',
  description: 'Shield Wall: +1 armor and +1 turn per rank.',
  hint: HINT_BULWARK,
  tags: ['defense'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 4,
  column: 0,
  maxRank: 3,
  requires: [TALENT_VANGUARD_SHIELD_WALL.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_SHIELD_WALL.id], statusPotencyAdd: 1, effectTurnsAdd: 1 }],
});

export const TALENT_VANGUARD_DRILLED_REFLEXES = defineTalent({
  id: 'talent.vanguard_drilled_reflexes',
  name: 'Drilled Reflexes',
  kind: 'passive',
  description: 'Taunt, Shield Wall and Guardian cooldowns −10% per rank.',
  hint: HINT_BULWARK,
  tags: ['defense', 'tanking'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 4,
  column: 1,
  maxRank: 5,
  grants: [
    {
      kind: 'abilityMod',
      abilities: [ABILITY_VANGUARD_TAUNT.id, ABILITY_VANGUARD_SHIELD_WALL.id, ABILITY_VANGUARD_GUARDIAN.id],
      cooldownPct: -10,
    },
  ],
});

export const TALENT_VANGUARD_LAST_BASTION = defineTalent({
  id: 'talent.vanguard_last_bastion',
  name: 'Last Bastion',
  kind: 'capstone',
  description: 'Teaches Last Bastion: when an ally within 3 would fall, they stay at 1 HP and are Guarded for 3 turns, and the Vanguard gains Shield Wall.',
  hint: HINT_BULWARK,
  tags: ['defense', 'buff'],
  tree: TREE_VANGUARD_BULWARK.id,
  row: 5,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_LAST_BASTION.id }],
});

// --- Warlord (27 points) ------------------------------------------------------------------------

export const TALENT_VANGUARD_RALLYING_CRY = defineTalent({
  id: 'talent.vanguard_rallying_cry',
  name: 'Rallying Cry',
  kind: 'ability',
  description: 'Teaches Rallying Cry: allies within 4 tiles are Inspired (+1 accuracy, +1 damage) for 6 turns.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff', 'area'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 1,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_RALLYING_CRY.id }],
});

export const TALENT_VANGUARD_LONG_CAMPAIGN = defineTalent({
  id: 'talent.vanguard_long_campaign',
  name: 'Long Campaign',
  kind: 'passive',
  description: '+1 max HP per rank for every party member.',
  hint: HINT_WARLORD,
  tags: ['support'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 1,
  column: 1,
  maxRank: 5,
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_HOLD_FAST = defineTalent({
  id: 'talent.vanguard_hold_fast',
  name: 'Hold Fast',
  kind: 'ability',
  description: 'Teaches Hold Fast: a Ward on each ally within 4 tiles that absorbs 4 + level for 8 turns.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff', 'area'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 2,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_HOLD_FAST.id }],
});

export const TALENT_VANGUARD_COMMANDING_VOICE = defineTalent({
  id: 'talent.vanguard_commanding_voice',
  name: 'Commanding Voice',
  kind: 'upgrade',
  description: 'Rallying Cry: +1 radius and +2 turns per rank.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 2,
  column: 1,
  maxRank: 3,
  requires: [TALENT_VANGUARD_RALLYING_CRY.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_RALLYING_CRY.id], radiusAdd: 1, effectTurnsAdd: 2 }],
});

export const TALENT_VANGUARD_CAMPAIGNER = defineTalent({
  id: 'talent.vanguard_campaigner',
  name: 'Campaigner',
  kind: 'passive',
  description: 'Every other party member heals 1 more HP from each heal they receive, per rank.',
  hint: HINT_WARLORD,
  tags: ['support', 'heal'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 2,
  column: 2,
  maxRank: 3,
  grants: [{ kind: 'bundle', scope: 'allies', bundle: { modifiers: [{ stat: 'healingReceived', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_BATTLE_ORDERS = defineTalent({
  id: 'talent.vanguard_battle_orders',
  name: 'Battle Orders',
  kind: 'ability',
  description: 'Teaches Battle Orders: Hasted for 3 turns on an ally within 5 tiles.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 3,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_BATTLE_ORDERS.id }],
});

export const TALENT_VANGUARD_DRILLMASTER = defineTalent({
  id: 'talent.vanguard_drillmaster',
  name: 'Drillmaster',
  kind: 'passive',
  description: '+1 accuracy per rank for the Vanguard.',
  hint: HINT_WARLORD,
  tags: ['offense'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 3,
  column: 1,
  maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_SHARED_WIND = defineTalent({
  id: 'talent.vanguard_shared_wind',
  name: 'Shared Wind',
  kind: 'upgrade',
  description: 'Second Wind also heals adjacent allies for half as much. Pick this or Iron Discipline.',
  hint: HINT_WARLORD,
  tags: ['support', 'heal'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 3,
  column: 2,
  exclusiveGroup: 'talent_tree.vanguard_warlord.row3',
  grants: [{ kind: 'abilityMod', abilities: ['ability.second_wind'], allySplashRadius: 1, allySplashPct: 50 }],
});

export const TALENT_VANGUARD_IRON_DISCIPLINE = defineTalent({
  id: 'talent.vanguard_iron_discipline',
  name: 'Iron Discipline',
  kind: 'upgrade',
  description: 'Inspired also gives +10% status resistance. Pick this or Shared Wind.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 3,
  column: 3,
  exclusiveGroup: 'talent_tree.vanguard_warlord.row3',
  grants: [
    {
      kind: 'statusMod',
      status: 'status.inspired',
      scope: 'party',
      modifiers: [{ stat: 'statusResist', op: 'add', value: 10 }],
    },
  ],
});

export const TALENT_VANGUARD_WARLORDS_PRESENCE = defineTalent({
  id: 'talent.vanguard_warlords_presence',
  name: 'Warlord’s Presence',
  kind: 'upgrade',
  description: 'Inspired gives +1 more damage per rank.',
  hint: HINT_WARLORD,
  tags: ['support', 'offense'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 4,
  column: 0,
  maxRank: 2,
  grants: [
    {
      kind: 'statusMod',
      status: 'status.inspired',
      scope: 'party',
      modifiers: [{ stat: 'damage', op: 'add', value: 1 }],
    },
  ],
});

export const TALENT_VANGUARD_QUARTERMASTER = defineTalent({
  id: 'talent.vanguard_quartermaster',
  name: 'Quartermaster',
  kind: 'upgrade',
  description: 'Hold Fast’s Ward absorbs 2 more per rank.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 4,
  column: 1,
  maxRank: 3,
  requires: [TALENT_VANGUARD_HOLD_FAST.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_HOLD_FAST.id], effectAmountAdd: 2 }],
});

export const TALENT_VANGUARD_ORDERS_RING_OUT = defineTalent({
  id: 'talent.vanguard_orders_ring_out',
  name: 'Orders Ring Out',
  kind: 'upgrade',
  description: 'Battle Orders: −3 cooldown per rank and +1 turn of haste at rank 3.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 4,
  column: 2,
  maxRank: 3,
  requires: [TALENT_VANGUARD_BATTLE_ORDERS.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_BATTLE_ORDERS.id], cooldownAdd: -3, effectTurnsByRank: [0, 0, 1] }],
});

export const TALENT_VANGUARD_BANNER_OF_THE_GUILD = defineTalent({
  id: 'talent.vanguard_banner_of_the_guild',
  name: 'Banner of the Guild',
  kind: 'capstone',
  description: 'Teaches Banner of the Guild: plants a banner for 12 turns so allies within 3 tiles are Inspired and Fortified.',
  hint: HINT_WARLORD,
  tags: ['support', 'buff', 'area'],
  tree: TREE_VANGUARD_WARLORD.id,
  row: 5,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_BANNER_OF_THE_GUILD.id }],
});

// --- Breaker (26 points) ------------------------------------------------------------------------

export const TALENT_VANGUARD_SUNDER = defineTalent({
  id: 'talent.vanguard_sunder',
  name: 'Sunder',
  kind: 'ability',
  description: 'Teaches Sunder: a melee blow that leaves the foe Exposed (−2 armor) for 6 turns.',
  hint: HINT_BREAKER,
  tags: ['offense', 'debuff'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 1,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_SUNDER.id }],
});

export const TALENT_VANGUARD_HEAVY_HANDS = defineTalent({
  id: 'talent.vanguard_heavy_hands',
  name: 'Heavy Hands',
  kind: 'passive',
  description: 'Grants +1 damage per rank.',
  hint: HINT_BREAKER,
  tags: ['offense'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 1,
  column: 1,
  maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_BRUTAL_PRECISION = defineTalent({
  id: 'talent.vanguard_brutal_precision',
  name: 'Brutal Precision',
  kind: 'passive',
  description: 'Grants +1 accuracy per rank.',
  hint: HINT_BREAKER,
  tags: ['offense'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 1,
  column: 2,
  maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_CONCUSSIVE_BASH = defineTalent({
  id: 'talent.vanguard_concussive_bash',
  name: 'Concussive Bash',
  kind: 'upgrade',
  description: 'Shield Bash: +1 stun turn and −2 cooldown per rank.',
  hint: HINT_BREAKER,
  tags: ['control'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 2,
  column: 0,
  maxRank: 2,
  grants: [{ kind: 'abilityMod', abilities: ['ability.shield_bash'], effectTurnsAdd: 1, cooldownAdd: -2 }],
});

export const TALENT_VANGUARD_OVERPOWER = defineTalent({
  id: 'talent.vanguard_overpower',
  name: 'Overpower',
  kind: 'ability',
  description: 'Teaches Overpower: knocks an adjacent foe back 1 tile and leaves it Hobbled for 3 turns.',
  hint: HINT_BREAKER,
  tags: ['control'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 2,
  column: 1,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_OVERPOWER.id }],
});

export const TALENT_VANGUARD_BULLY = defineTalent({
  id: 'talent.vanguard_bully',
  name: 'Bully',
  kind: 'passive',
  description: '+1 damage per rank against Stunned or Hobbled foes.',
  hint: HINT_BREAKER,
  tags: ['offense'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 2,
  column: 2,
  maxRank: 3,
  grants: [
    {
      kind: 'bundle',
      bundle: {
        conditional: [
          { stat: 'damage', op: 'add', value: 1, when: [{ kind: 'status', statuses: ['status.stunned', 'status.hobbled'] }] },
          {
            stat: 'damage',
            op: 'add',
            value: 1,
            abilities: ['ability.shield_bash', ABILITY_VANGUARD_SUNDER.id, ABILITY_VANGUARD_CRUSHING_BLOW.id],
            when: [{ kind: 'status', statuses: ['status.stunned', 'status.hobbled'] }],
          },
        ],
      },
    },
  ],
});

export const TALENT_VANGUARD_CRUSHING_BLOW = defineTalent({
  id: 'talent.vanguard_crushing_blow',
  name: 'Crushing Blow',
  kind: 'ability',
  description: 'Teaches Crushing Blow: a melee blow with +4 damage.',
  hint: HINT_BREAKER,
  tags: ['offense'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 3,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_CRUSHING_BLOW.id }],
});

export const TALENT_VANGUARD_FOLLOW_THROUGH = defineTalent({
  id: 'talent.vanguard_follow_through',
  name: 'Follow Through',
  kind: 'upgrade',
  description: 'Crushing Blow: −2 cooldown per rank.',
  hint: HINT_BREAKER,
  tags: ['offense'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 3,
  column: 1,
  maxRank: 2,
  requires: [TALENT_VANGUARD_CRUSHING_BLOW.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_CRUSHING_BLOW.id], cooldownAdd: -2 }],
});

export const TALENT_VANGUARD_RINGING_BLOWS = defineTalent({
  id: 'talent.vanguard_ringing_blows',
  name: 'Ringing Blows',
  kind: 'passive',
  description: 'Blows against a Stunned foe deal +2 damage. Pick this or Shatter.',
  hint: HINT_BREAKER,
  tags: ['offense'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 3,
  column: 2,
  exclusiveGroup: 'talent_tree.vanguard_breaker.row3',
  grants: [
    {
      kind: 'bundle',
      bundle: {
        conditional: [
          { stat: 'damage', op: 'add', value: 2, when: [{ kind: 'status', statuses: ['status.stunned'] }] },
          {
            stat: 'damage',
            op: 'add',
            value: 2,
            abilities: ['ability.shield_bash', ABILITY_VANGUARD_SUNDER.id, ABILITY_VANGUARD_CRUSHING_BLOW.id],
            when: [{ kind: 'status', statuses: ['status.stunned'] }],
          },
        ],
      },
    },
  ],
});

export const TALENT_VANGUARD_SHATTER = defineTalent({
  id: 'talent.vanguard_shatter',
  name: 'Shatter',
  kind: 'upgrade',
  description: 'Sunder’s Exposed lasts until the foe dies and stacks twice. Pick this or Ringing Blows.',
  hint: HINT_BREAKER,
  tags: ['offense', 'debuff'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 3,
  column: 3,
  requires: [TALENT_VANGUARD_SUNDER.id],
  exclusiveGroup: 'talent_tree.vanguard_breaker.row3',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_SUNDER.id], statusPermanent: true, statusMaxStacks: 2 }],
});

export const TALENT_VANGUARD_BREAKERS_RHYTHM = defineTalent({
  id: 'talent.vanguard_breakers_rhythm',
  name: 'Breaker’s Rhythm',
  kind: 'passive',
  description: 'Each kill cuts Shield Bash and Sunder cooldowns by 3 per rank.',
  hint: HINT_BREAKER,
  tags: ['offense', 'control'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 4,
  column: 0,
  maxRank: 2,
  grants: [{ kind: 'abilityMod', abilities: ['ability.shield_bash', ABILITY_VANGUARD_SUNDER.id], cutOnKill: 3 }],
});

export const TALENT_VANGUARD_SHIELDBREAKER = defineTalent({
  id: 'talent.vanguard_shieldbreaker',
  name: 'Shieldbreaker',
  kind: 'passive',
  description: 'Exposed also lowers the foe’s evasion by 1 per rank.',
  hint: HINT_BREAKER,
  tags: ['offense', 'debuff'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 4,
  column: 1,
  maxRank: 3,
  grants: [
    {
      kind: 'statusMod',
      status: 'status.exposed',
      scope: 'foes',
      modifiers: [{ stat: 'evasion', op: 'add', value: -1 }],
    },
  ],
});

export const TALENT_VANGUARD_RUIN = defineTalent({
  id: 'talent.vanguard_ruin',
  name: 'Ruin',
  kind: 'upgrade',
  description: 'Crushing Blow: +2 damage per rank.',
  hint: HINT_BREAKER,
  tags: ['offense'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 4,
  column: 2,
  maxRank: 3,
  requires: [TALENT_VANGUARD_CRUSHING_BLOW.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_CRUSHING_BLOW.id], strikeDamageAdd: 2 }],
});

export const TALENT_VANGUARD_EARTHSHAKER = defineTalent({
  id: 'talent.vanguard_earthshaker',
  name: 'Earthshaker',
  kind: 'capstone',
  description: 'Teaches Earthshaker: stuns every foe within 2 tiles for 1 turn and leaves them Exposed for 6 turns.',
  hint: HINT_BREAKER,
  tags: ['control', 'area'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 5,
  column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_EARTHSHAKER.id }],
});
