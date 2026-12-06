/**
 * Vanguard Warlord talent tree (ETH-200): 13 nodes, 27 spendable points, matching
 * `docs/design/m4-classes.html`.
 */
import { defineTalent, defineTalentTree } from './talents';
import {
  ABILITY_VANGUARD_BANNER_OF_THE_GUILD,
  ABILITY_VANGUARD_BATTLE_ORDERS,
  ABILITY_VANGUARD_HOLD_FAST,
  ABILITY_VANGUARD_RALLYING_CRY,
} from './vanguardAbilities';

const HINT_WARLORD = 'A Vanguard talent in the Warlord tree.';

export const TREE_VANGUARD_WARLORD = defineTalentTree({
  id: 'talent_tree.vanguard_warlord',
  name: 'Warlord',
  description: 'Leading the party: shouts, orders and staying power for everyone.',
  hint: 'The Vanguard’s support talent tree: shouts, wards, and party auras.',
  tags: ['support', 'buff'],
  classId: 'class.vanguard',
  order: 1,
});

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

export const VANGUARD_WARLORD_TALENTS = [
  TALENT_VANGUARD_RALLYING_CRY,
  TALENT_VANGUARD_LONG_CAMPAIGN,
  TALENT_VANGUARD_HOLD_FAST,
  TALENT_VANGUARD_COMMANDING_VOICE,
  TALENT_VANGUARD_CAMPAIGNER,
  TALENT_VANGUARD_BATTLE_ORDERS,
  TALENT_VANGUARD_DRILLMASTER,
  TALENT_VANGUARD_SHARED_WIND,
  TALENT_VANGUARD_IRON_DISCIPLINE,
  TALENT_VANGUARD_WARLORDS_PRESENCE,
  TALENT_VANGUARD_QUARTERMASTER,
  TALENT_VANGUARD_ORDERS_RING_OUT,
  TALENT_VANGUARD_BANNER_OF_THE_GUILD,
] as const;
