/**
 * Sample Vanguard talent trees for ETH-088 (Bulwark, Warlord and Breaker: 78 spendable points,
 * 12 sample abilities, and a 40-point default build). ETH-200 refines and completes class trees later.
 */
import { defineTalent, defineTalentDefault, defineTalentTree } from './talents';
import {
  ABILITY_VANGUARD_BULL_RUSH,
  ABILITY_VANGUARD_CRUSHING_STRIKE,
  ABILITY_VANGUARD_DECISIVE_FINISH,
  ABILITY_VANGUARD_DREAD_SHOUT,
  ABILITY_VANGUARD_GUARDIAN_VOW,
  ABILITY_VANGUARD_RALLYING_CRY,
  ABILITY_VANGUARD_SHIELD_SLAM,
  ABILITY_VANGUARD_SHIELD_WALL,
  ABILITY_VANGUARD_SWEEPING_ARC,
  ABILITY_VANGUARD_TAUNTING_ROAR,
  ABILITY_VANGUARD_WARLORDS_BANNER,
  ABILITY_VANGUARD_WAR_HORN,
} from './vanguardSampleAbilities';

const HINT_BULWARK = 'Spend Mastery points in the Bulwark tree once Training Grounds is open.';
const HINT_WARLORD = 'Spend Mastery points in the Warlord tree once Training Grounds is open.';
const HINT_BREAKER = 'Spend Mastery points in the Breaker tree once Training Grounds is open.';

// --- Trees --------------------------------------------------------------------------------------

export const TREE_VANGUARD_BULWARK = defineTalentTree({
  id: 'talent_tree.vanguard_bulwark',
  name: 'Bulwark',
  description: 'Shield craft, bracing stances and vows that keep allies alive at the front.',
  tags: ['defense', 'shield'],
  classId: 'class.vanguard',
  order: 0,
});

export const TREE_VANGUARD_WARLORD = defineTalentTree({
  id: 'talent_tree.vanguard_warlord',
  name: 'Warlord',
  description: 'Battlefield commands, carrying shouts and aura banners that lift the whole company.',
  tags: ['support', 'party'],
  classId: 'class.vanguard',
  order: 1,
});

export const TREE_VANGUARD_BREAKER = defineTalentTree({
  id: 'talent_tree.vanguard_breaker',
  name: 'Breaker',
  description: 'Punishing blows, shockwaves and relentless follow-through that scatter the line.',
  tags: ['offense', 'control'],
  classId: 'class.vanguard',
  order: 2,
});

// --- Bulwark nodes (26 spendable points) --------------------------------------------------------

export const TALENT_VANGUARD_IRON_SKIN = defineTalent({
  id: 'talent.vanguard_iron_skin', name: 'Iron Skin', kind: 'passive',
  description: 'Hardens the body against first blows: +3 max HP and +1 Armor per rank.', hint: HINT_BULWARK,
  tags: ['defense'], tree: TREE_VANGUARD_BULWARK.id, row: 1, column: 0, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }, { stat: 'armor', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_STEADFAST = defineTalent({
  id: 'talent.vanguard_steadfast', name: 'Steadfast', kind: 'passive',
  description: 'Plants the boots and shrugs off hexes: +8% Status Resist and +2 Evasion per rank.', hint: HINT_BULWARK,
  tags: ['defense'], tree: TREE_VANGUARD_BULWARK.id, row: 1, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 8 }, { stat: 'evasion', op: 'add', value: 2 }] } }],
});

export const TALENT_VANGUARD_SHIELD_SLAM = defineTalent({
  id: 'talent.vanguard_shield_slam', name: 'Shield Slam', kind: 'ability',
  description: 'Teaches Shield Slam: a melee strike with bonus damage that stuns the target.', hint: HINT_BULWARK,
  tags: ['control'], tree: TREE_VANGUARD_BULWARK.id, row: 2, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_SHIELD_SLAM.id }],
});

export const TALENT_VANGUARD_CONCUSSIVE_BLOWS = defineTalent({
  id: 'talent.vanguard_concussive_blows', name: 'Concussive Blows', kind: 'upgrade',
  description: 'Improves Shield Slam with +1 bonus damage and +5 accuracy per rank.', hint: HINT_BULWARK,
  tags: ['damage', 'control'], tree: TREE_VANGUARD_BULWARK.id, row: 2, column: 1, maxRank: 3,
  requires: [TALENT_VANGUARD_SHIELD_SLAM.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_SHIELD_SLAM.id], strikeDamageAdd: 1, strikeAccuracyAdd: 5 }],
});

export const TALENT_VANGUARD_BRACE = defineTalent({
  id: 'talent.vanguard_brace', name: 'Brace', kind: 'passive',
  description: 'Taking a hit raises a quick ward: +1 Armor and a 2-damage ward for 2 turns when struck.', hint: HINT_BULWARK,
  tags: ['defense'], tree: TREE_VANGUARD_BULWARK.id, row: 2, column: 2, maxRank: 2,
  requires: [TALENT_VANGUARD_IRON_SKIN.id],
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }], triggers: [{ on: 'trigger.struck', effects: [{ kind: 'ward', amount: 2, turns: 2 }] }] } }],
});

export const TALENT_VANGUARD_TAUNTING_ROAR = defineTalent({
  id: 'talent.vanguard_taunting_roar', name: 'Taunting Roar', kind: 'ability',
  description: 'Teaches Taunting Roar, drawing nearby enemies onto yourself while fortifying your guard. Pick this or Shield Wall.', hint: HINT_BULWARK,
  tags: ['control', 'defense'], tree: TREE_VANGUARD_BULWARK.id, row: 3, column: 0,
  requires: [TALENT_VANGUARD_SHIELD_SLAM.id], exclusiveGroup: 'talent_tree.vanguard_bulwark.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_TAUNTING_ROAR.id }],
});

export const TALENT_VANGUARD_SHIELD_WALL = defineTalent({
  id: 'talent.vanguard_shield_wall', name: 'Shield Wall', kind: 'ability',
  description: 'Teaches Shield Wall, guarding nearby allies while raising a ward over yourself. Pick this or Taunting Roar.', hint: HINT_BULWARK,
  tags: ['defense', 'party'], tree: TREE_VANGUARD_BULWARK.id, row: 3, column: 1,
  requires: [TALENT_VANGUARD_SHIELD_SLAM.id], exclusiveGroup: 'talent_tree.vanguard_bulwark.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_SHIELD_WALL.id }],
});

export const TALENT_VANGUARD_DEEP_GUARDS = defineTalent({
  id: 'talent.vanguard_deep_guards', name: 'Deep Guards', kind: 'passive',
  description: 'Thickens plate and padding for long delvings: +5 max HP and +1 Armor per rank.', hint: HINT_BULWARK,
  tags: ['defense'], tree: TREE_VANGUARD_BULWARK.id, row: 3, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 5 }, { stat: 'armor', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_HEAVY_IMPACT = defineTalent({
  id: 'talent.vanguard_heavy_impact', name: 'Heavy Impact', kind: 'upgrade',
  description: 'Shortens Shield Slam cooldown by 1 turn and lengthens its stun by 1 turn per rank.', hint: HINT_BULWARK,
  tags: ['control'], tree: TREE_VANGUARD_BULWARK.id, row: 3, column: 3, maxRank: 2,
  requires: [TALENT_VANGUARD_CONCUSSIVE_BLOWS.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_SHIELD_SLAM.id], cooldownAdd: -1, effectTurnsAdd: 1 }],
});

export const TALENT_VANGUARD_TOWERING_PRESENCE = defineTalent({
  id: 'talent.vanguard_towering_presence', name: 'Towering Presence', kind: 'passive',
  description: 'Anchors the front rank: +8 max HP and +4% Status Resist per rank.', hint: HINT_BULWARK,
  tags: ['defense'], tree: TREE_VANGUARD_BULWARK.id, row: 4, column: 0, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 8 }, { stat: 'statusResist', op: 'add', value: 4 }] } }],
});

export const TALENT_VANGUARD_SHIELD_DISCIPLINE = defineTalent({
  id: 'talent.vanguard_shield_discipline', name: 'Shield Discipline', kind: 'passive',
  description: 'Conserves breath behind the boss: +4 max MP and +1 Armor per rank.', hint: HINT_BULWARK,
  tags: ['defense'], tree: TREE_VANGUARD_BULWARK.id, row: 4, column: 1, maxRank: 2,
  requires: [TALENT_VANGUARD_DEEP_GUARDS.id],
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 4 }, { stat: 'armor', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_BASTION_RESERVE = defineTalent({
  id: 'talent.vanguard_bastion_reserve', name: 'Bastion Reserve', kind: 'passive',
  description: 'Adds +5 max HP and knits back 1 HP at the start of every turn.', hint: HINT_BULWARK,
  tags: ['defense', 'heal'], tree: TREE_VANGUARD_BULWARK.id, row: 4, column: 2,
  requires: [TALENT_VANGUARD_BRACE.id],
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 5 }], triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'heal', amount: 1 }] }] } }],
});

export const TALENT_VANGUARD_GUARDIAN_VOW = defineTalent({
  id: 'talent.vanguard_guardian_vow', name: "Guardian's Vow", kind: 'capstone',
  description: "Teaches Guardian's Vow, intercepting lethal harm for an ally within 3 tiles.", hint: HINT_BULWARK,
  tags: ['defense', 'party'], tree: TREE_VANGUARD_BULWARK.id, row: 5, column: 0,
  requires: [TALENT_VANGUARD_TOWERING_PRESENCE.id],
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_GUARDIAN_VOW.id }],
});

export const TALENT_VANGUARD_LIVING_BASTION = defineTalent({
  id: 'talent.vanguard_living_bastion', name: 'Living Bastion', kind: 'capstone',
  description: 'The whole party stands steadier beside you: +8 max HP and +1 Armor for every companion.', hint: HINT_BULWARK,
  tags: ['defense', 'party'], tree: TREE_VANGUARD_BULWARK.id, row: 5, column: 2,
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 8 }, { stat: 'armor', op: 'add', value: 1 }] } }],
});

// --- Warlord nodes (26 spendable points) --------------------------------------------------------

export const TALENT_VANGUARD_BATTLE_VOICE = defineTalent({
  id: 'talent.vanguard_battle_voice', name: 'Battle Voice', kind: 'passive',
  description: 'Keeps calls crisp over steel: +2 max MP and +3 Accuracy per rank.', hint: HINT_WARLORD,
  tags: ['support'], tree: TREE_VANGUARD_WARLORD.id, row: 1, column: 0, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 2 }, { stat: 'accuracy', op: 'add', value: 3 }] } }],
});

export const TALENT_VANGUARD_DRILLMASTER = defineTalent({
  id: 'talent.vanguard_drillmaster', name: 'Drillmaster', kind: 'passive',
  description: 'Sharpens the company aim together: +2 Accuracy per rank for the entire party.', hint: HINT_WARLORD,
  tags: ['support', 'party'], tree: TREE_VANGUARD_WARLORD.id, row: 1, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 2 }] } }],
});

export const TALENT_VANGUARD_RALLYING_CRY = defineTalent({
  id: 'talent.vanguard_rallying_cry', name: 'Rallying Cry', kind: 'ability',
  description: 'Teaches Rallying Cry, healing nearby allies and leaving them Inspired.', hint: HINT_WARLORD,
  tags: ['heal', 'buff'], tree: TREE_VANGUARD_WARLORD.id, row: 2, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_RALLYING_CRY.id }],
});

export const TALENT_VANGUARD_CARRYING_CADENCE = defineTalent({
  id: 'talent.vanguard_carrying_cadence', name: 'Carrying Cadence', kind: 'upgrade',
  description: 'Rallying Cry reaches 1 tile farther and heals 2 more HP per rank.', hint: HINT_WARLORD,
  tags: ['heal', 'area'], tree: TREE_VANGUARD_WARLORD.id, row: 2, column: 1, maxRank: 2,
  requires: [TALENT_VANGUARD_RALLYING_CRY.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_RALLYING_CRY.id], radiusAdd: 1, effectAmountAdd: 2 }],
});

export const TALENT_VANGUARD_BANNER_MARCH = defineTalent({
  id: 'talent.vanguard_banner_march', name: 'Banner March', kind: 'passive',
  description: 'Sets an even marching beat: +2 Speed and +2 max HP per rank for the whole party.', hint: HINT_WARLORD,
  tags: ['support', 'party'], tree: TREE_VANGUARD_WARLORD.id, row: 2, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'speed', op: 'add', value: 2 }, { stat: 'hp', op: 'add', value: 2 }] } }],
});

export const TALENT_VANGUARD_WAR_HORN = defineTalent({
  id: 'talent.vanguard_war_horn', name: 'War Horn', kind: 'ability',
  description: 'Teaches War Horn, emboldening and hastening nearby allies. Pick this or Dread Shout.', hint: HINT_WARLORD,
  tags: ['buff', 'party'], tree: TREE_VANGUARD_WARLORD.id, row: 3, column: 0,
  requires: [TALENT_VANGUARD_RALLYING_CRY.id], exclusiveGroup: 'talent_tree.vanguard_warlord.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_WAR_HORN.id }],
});

export const TALENT_VANGUARD_DREAD_SHOUT = defineTalent({
  id: 'talent.vanguard_dread_shout', name: 'Dread Shout', kind: 'ability',
  description: 'Teaches Dread Shout, striking nearby enemies with fear and leaving them exposed. Pick this or War Horn.', hint: HINT_WARLORD,
  tags: ['debuff', 'control'], tree: TREE_VANGUARD_WARLORD.id, row: 3, column: 1,
  requires: [TALENT_VANGUARD_RALLYING_CRY.id], exclusiveGroup: 'talent_tree.vanguard_warlord.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_DREAD_SHOUT.id }],
});

export const TALENT_VANGUARD_FIELD_SURGEONS = defineTalent({
  id: 'talent.vanguard_field_surgeons', name: 'Field Readiness', kind: 'passive',
  description: 'Tightens pack straps and dressings: +4 max HP and +1 Speed per rank for every party member.', hint: HINT_WARLORD,
  tags: ['support', 'party'], tree: TREE_VANGUARD_WARLORD.id, row: 3, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 4 }, { stat: 'speed', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_DEEP_RESERVES = defineTalent({
  id: 'talent.vanguard_deep_reserves', name: 'Deep Reserves', kind: 'passive',
  description: 'Builds stamina for long commands: +3 max MP and +4 max HP per rank.', hint: HINT_WARLORD,
  tags: ['support'], tree: TREE_VANGUARD_WARLORD.id, row: 3, column: 3, maxRank: 2,
  requires: [TALENT_VANGUARD_BATTLE_VOICE.id],
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 3 }, { stat: 'hp', op: 'add', value: 4 }] } }],
});

export const TALENT_VANGUARD_TACTICAL_TEMPO = defineTalent({
  id: 'talent.vanguard_tactical_tempo', name: 'Tactical Tempo', kind: 'upgrade',
  description: 'Shortens Rallying Cry cooldown by 1 turn and increases its healing by 15% per rank.', hint: HINT_WARLORD,
  tags: ['heal', 'support'], tree: TREE_VANGUARD_WARLORD.id, row: 4, column: 0, maxRank: 3,
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_RALLYING_CRY.id], cooldownAdd: -1, effectAmountPct: 15 }],
});

export const TALENT_VANGUARD_UNITED_FRONT = defineTalent({
  id: 'talent.vanguard_united_front', name: 'United Front', kind: 'passive',
  description: 'Coordinated flanks lift the whole squad: +1 Damage and +1 Armor per rank for the party.', hint: HINT_WARLORD,
  tags: ['support', 'party'], tree: TREE_VANGUARD_WARLORD.id, row: 4, column: 1, maxRank: 2,
  requires: [TALENT_VANGUARD_FIELD_SURGEONS.id],
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }, { stat: 'armor', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_SECOND_WIND = defineTalent({
  id: 'talent.vanguard_second_wind', name: 'Second Wind', kind: 'passive',
  description: 'Steadies breathing after every action: +4 max MP and restores 1 HP at the end of each turn.', hint: HINT_WARLORD,
  tags: ['heal', 'support'], tree: TREE_VANGUARD_WARLORD.id, row: 4, column: 2,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 4 }], triggers: [{ on: 'trigger.turn_end', effects: [{ kind: 'heal', amount: 1 }] }] } }],
});

export const TALENT_VANGUARD_WARLORDS_BANNER = defineTalent({
  id: 'talent.vanguard_warlords_banner', name: "Warlord's Banner", kind: 'capstone',
  description: "Teaches Warlord's Banner, healing companions within 4 tiles while fortifying and inspiring them.", hint: HINT_WARLORD,
  tags: ['heal', 'buff', 'party'], tree: TREE_VANGUARD_WARLORD.id, row: 5, column: 0,
  requires: [TALENT_VANGUARD_TACTICAL_TEMPO.id],
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_WARLORDS_BANNER.id }],
});

export const TALENT_VANGUARD_COMMAND_PRESENCE = defineTalent({
  id: 'talent.vanguard_command_presence', name: 'Command Presence', kind: 'capstone',
  description: 'A seasoned veteran steadies every companion: +10 max HP, +2 Damage, +2 Armor and +5 Speed for the party.', hint: HINT_WARLORD,
  tags: ['support', 'party'], tree: TREE_VANGUARD_WARLORD.id, row: 5, column: 2,
  grants: [{ kind: 'bundle', scope: 'party', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 10 }, { stat: 'damage', op: 'add', value: 2 }, { stat: 'armor', op: 'add', value: 2 }, { stat: 'speed', op: 'add', value: 5 }] } }],
});

// --- Breaker nodes (26 spendable points) --------------------------------------------------------

export const TALENT_VANGUARD_HEAVY_HAND = defineTalent({
  id: 'talent.vanguard_heavy_hand', name: 'Heavy Hand', kind: 'passive',
  description: 'Puts shoulder behind every swing: +1 Damage and +2 Accuracy per rank.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 1, column: 0, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }, { stat: 'accuracy', op: 'add', value: 2 }] } }],
});

export const TALENT_VANGUARD_SWIFT_STEP = defineTalent({
  id: 'talent.vanguard_swift_step', name: 'Swift Step', kind: 'passive',
  description: 'Closes the distance before shields lift: +4 Speed and +1 max HP per rank.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 1, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'speed', op: 'add', value: 4 }, { stat: 'hp', op: 'add', value: 1 }] } }],
});

export const TALENT_VANGUARD_CRUSHING_STRIKE = defineTalent({
  id: 'talent.vanguard_crushing_strike', name: 'Crushing Strike', kind: 'ability',
  description: 'Teaches Crushing Strike, a heavy melee blow that leaves the target exposed.', hint: HINT_BREAKER,
  tags: ['offense', 'debuff'], tree: TREE_VANGUARD_BREAKER.id, row: 2, column: 0,
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_CRUSHING_STRIKE.id }],
});

export const TALENT_VANGUARD_BRUTAL_FOLLOWTHROUGH = defineTalent({
  id: 'talent.vanguard_brutal_followthrough', name: 'Brutal Followthrough', kind: 'upgrade',
  description: 'Crushing Strike deals +2 bonus damage and +15% weapon blow damage per rank.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 2, column: 1, maxRank: 3,
  requires: [TALENT_VANGUARD_CRUSHING_STRIKE.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_CRUSHING_STRIKE.id], strikeDamageAdd: 2, strikeDamagePct: 15 }],
});

export const TALENT_VANGUARD_OPENING_MOMENTUM = defineTalent({
  id: 'talent.vanguard_opening_momentum', name: 'Opening Momentum', kind: 'passive',
  description: 'Drives straight into contact: +4 Accuracy and +3 Speed per rank.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 2, column: 2, maxRank: 2,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 4 }, { stat: 'speed', op: 'add', value: 3 }] } }],
});

export const TALENT_VANGUARD_BULL_RUSH = defineTalent({
  id: 'talent.vanguard_bull_rush', name: 'Bull Rush', kind: 'ability',
  description: 'Teaches Bull Rush, slamming a foe two tiles back and hobbling them. Pick this or Sweeping Arc.', hint: HINT_BREAKER,
  tags: ['control', 'offense'], tree: TREE_VANGUARD_BREAKER.id, row: 3, column: 0,
  requires: [TALENT_VANGUARD_CRUSHING_STRIKE.id], exclusiveGroup: 'talent_tree.vanguard_breaker.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_BULL_RUSH.id }],
});

export const TALENT_VANGUARD_SWEEPING_ARC = defineTalent({
  id: 'talent.vanguard_sweeping_arc', name: 'Sweeping Arc', kind: 'ability',
  description: 'Teaches Sweeping Arc, slashing every adjacent foe and leaving them bleeding. Pick this or Bull Rush.', hint: HINT_BREAKER,
  tags: ['offense', 'area'], tree: TREE_VANGUARD_BREAKER.id, row: 3, column: 1,
  requires: [TALENT_VANGUARD_CRUSHING_STRIKE.id], exclusiveGroup: 'talent_tree.vanguard_breaker.row3',
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_SWEEPING_ARC.id }],
});

export const TALENT_VANGUARD_ARMOR_REND = defineTalent({
  id: 'talent.vanguard_armor_rend', name: 'Armor Rend', kind: 'passive',
  description: 'Finds seams in plate and hide: +1 Damage and +3 Accuracy per rank.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 3, column: 2, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }, { stat: 'accuracy', op: 'add', value: 3 }] } }],
});

export const TALENT_VANGUARD_RELENTLESS_EDGE = defineTalent({
  id: 'talent.vanguard_relentless_edge', name: 'Relentless Edge', kind: 'upgrade',
  description: 'Reduces Crushing Strike cooldown by 1 turn and adds +10 accuracy per rank.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 3, column: 3, maxRank: 2,
  requires: [TALENT_VANGUARD_BRUTAL_FOLLOWTHROUGH.id],
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_CRUSHING_STRIKE.id], cooldownAdd: -1, strikeAccuracyAdd: 10 }],
});

export const TALENT_VANGUARD_EXECUTIONERS_FOCUS = defineTalent({
  id: 'talent.vanguard_executioners_focus', name: "Executioner's Focus", kind: 'passive',
  description: 'Commits cleanly without losing balance: +2 Damage and +2 Evasion per rank.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 4, column: 0, maxRank: 3,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 2 }, { stat: 'evasion', op: 'add', value: 2 }] } }],
});

export const TALENT_VANGUARD_BLOODIED_KNUCKLES = defineTalent({
  id: 'talent.vanguard_bloodied_knuckles', name: 'Rattling Strikes', kind: 'passive',
  description: 'Each landed weapon blow adds +4 Accuracy and leaves the target Exposed for 2 turns.', hint: HINT_BREAKER,
  tags: ['offense', 'debuff'], tree: TREE_VANGUARD_BREAKER.id, row: 4, column: 1, maxRank: 2,
  requires: [TALENT_VANGUARD_ARMOR_REND.id],
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 4 }], triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.exposed', turns: 2, to: 'other' }] }] } }],
});

export const TALENT_VANGUARD_SPRINT_RECOVERY = defineTalent({
  id: 'talent.vanguard_sprint_recovery', name: 'Sprint Recovery', kind: 'passive',
  description: 'Sets a relentless pace through every skirmish: +5 max MP and +6 Speed.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 4, column: 2,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 5 }, { stat: 'speed', op: 'add', value: 6 }] } }],
});

export const TALENT_VANGUARD_DECISIVE_FINISH = defineTalent({
  id: 'talent.vanguard_decisive_finish', name: 'Decisive Finish', kind: 'capstone',
  description: 'Teaches Decisive Finish, recovering 4 HP and gaining Haste whenever you fell a foe.', hint: HINT_BREAKER,
  tags: ['offense', 'buff'], tree: TREE_VANGUARD_BREAKER.id, row: 5, column: 0,
  requires: [TALENT_VANGUARD_EXECUTIONERS_FOCUS.id],
  grants: [{ kind: 'ability', ability: ABILITY_VANGUARD_DECISIVE_FINISH.id }],
});

export const TALENT_VANGUARD_WRECKING_FORCE = defineTalent({
  id: 'talent.vanguard_wrecking_force', name: 'Wrecking Force', kind: 'capstone',
  description: 'Peak martial conditioning: +4 Damage, +10 Accuracy and +10 Speed.', hint: HINT_BREAKER,
  tags: ['offense'], tree: TREE_VANGUARD_BREAKER.id, row: 5, column: 2,
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 4 }, { stat: 'accuracy', op: 'add', value: 10 }, { stat: 'speed', op: 'add', value: 10 }] } }],
});

// --- 40-point default Vanguard build (22 Bulwark + 18 Warlord) ----------------------------------

export const VANGUARD_DEFAULT_TALENTS = defineTalentDefault('class.vanguard', [
  TALENT_VANGUARD_IRON_SKIN.id, TALENT_VANGUARD_IRON_SKIN.id, TALENT_VANGUARD_IRON_SKIN.id, TALENT_VANGUARD_STEADFAST.id,
  TALENT_VANGUARD_SHIELD_SLAM.id, TALENT_VANGUARD_CONCUSSIVE_BLOWS.id, TALENT_VANGUARD_CONCUSSIVE_BLOWS.id, TALENT_VANGUARD_CONCUSSIVE_BLOWS.id,
  TALENT_VANGUARD_TAUNTING_ROAR.id, TALENT_VANGUARD_HEAVY_IMPACT.id, TALENT_VANGUARD_HEAVY_IMPACT.id, TALENT_VANGUARD_DEEP_GUARDS.id, TALENT_VANGUARD_DEEP_GUARDS.id,
  TALENT_VANGUARD_TOWERING_PRESENCE.id, TALENT_VANGUARD_TOWERING_PRESENCE.id, TALENT_VANGUARD_TOWERING_PRESENCE.id,
  TALENT_VANGUARD_BRACE.id, TALENT_VANGUARD_BASTION_RESERVE.id, TALENT_VANGUARD_SHIELD_DISCIPLINE.id, TALENT_VANGUARD_SHIELD_DISCIPLINE.id,
  TALENT_VANGUARD_GUARDIAN_VOW.id, TALENT_VANGUARD_LIVING_BASTION.id,
  TALENT_VANGUARD_BATTLE_VOICE.id, TALENT_VANGUARD_BATTLE_VOICE.id, TALENT_VANGUARD_BATTLE_VOICE.id, TALENT_VANGUARD_DRILLMASTER.id,
  TALENT_VANGUARD_RALLYING_CRY.id, TALENT_VANGUARD_CARRYING_CADENCE.id, TALENT_VANGUARD_CARRYING_CADENCE.id, TALENT_VANGUARD_BANNER_MARCH.id,
  TALENT_VANGUARD_WAR_HORN.id, TALENT_VANGUARD_FIELD_SURGEONS.id, TALENT_VANGUARD_FIELD_SURGEONS.id, TALENT_VANGUARD_FIELD_SURGEONS.id,
  TALENT_VANGUARD_BANNER_MARCH.id, TALENT_VANGUARD_UNITED_FRONT.id, TALENT_VANGUARD_UNITED_FRONT.id,
  TALENT_VANGUARD_TACTICAL_TEMPO.id, TALENT_VANGUARD_TACTICAL_TEMPO.id, TALENT_VANGUARD_SECOND_WIND.id,
]);
