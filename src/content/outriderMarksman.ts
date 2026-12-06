/**
 * Outrider Marksman tree (ETH-201): the bow, careful shots at range and foes pinned where they stand.
 * 25 spendable points over 14 nodes, matching `docs/design/m4-classes.html`.
 */
import { defineTalent, defineTalentTree } from './talents';
import {
  ABILITY_OUTRIDER_MARK_PREY,
  ABILITY_OUTRIDER_PINNING_SHOT,
  ABILITY_OUTRIDER_RAIN_OF_ARROWS,
  damageBonus,
} from './outriderAbilities';

const HINT = 'An Outrider talent in the Marksman tree.';
const AIMED_SHOT = 'ability.aimed_shot';
const PICK_ROW3 = 'talent_tree.outrider_marksman.row3';

export const TREE_OUTRIDER_MARKSMAN = defineTalentTree({
  id: 'talent_tree.outrider_marksman',
  name: 'Marksman',
  description: 'The bow: careful shots at range, and foes pinned where they stand.',
  tags: ['offense', 'ranged'],
  classId: 'class.outrider',
  order: 0,
});

const tree = TREE_OUTRIDER_MARKSMAN.id;

// Row 1 (7 points)
export const TALENT_OUTRIDER_PINNING_SHOT = defineTalent({
  id: 'talent.outrider_pinning_shot', name: 'Pinning Shot', kind: 'ability', hint: HINT, tags: ['control', 'ranged'], tree, row: 1, column: 0,
  description: 'Teaches Pinning Shot: a shot with the bow or sling that leaves the foe Rooted for 3 turns on a hit.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_PINNING_SHOT.id }],
});
export const TALENT_OUTRIDER_STEADY_HANDS = defineTalent({
  id: 'talent.outrider_steady_hands', name: 'Steady Hands', kind: 'passive', hint: HINT, tags: ['offense'], tree, row: 1, column: 1, maxRank: 3,
  description: 'Grants +1 accuracy per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});
export const TALENT_OUTRIDER_HUNTERS_STAMINA = defineTalent({
  id: 'talent.outrider_hunters_stamina', name: 'Hunter’s Stamina', kind: 'passive', hint: HINT, tags: ['defense'], tree, row: 1, column: 2, maxRank: 3,
  description: 'Grants +3 max HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] } }],
});

// Row 2 (7 points)
export const TALENT_OUTRIDER_DEAD_AIM = defineTalent({
  id: 'talent.outrider_dead_aim', name: 'Dead Aim', kind: 'upgrade', hint: HINT, tags: ['offense', 'ranged'], tree, row: 2, column: 0, maxRank: 3,
  description: 'Aimed Shot: +1 damage per rank, and −2 cooldown at rank 3.',
  grants: [{ kind: 'abilityMod', abilities: [AIMED_SHOT], strikeDamageAdd: 1, cooldownByRank: [0, 0, -2] }],
});
export const TALENT_OUTRIDER_BARBED_PINS = defineTalent({
  id: 'talent.outrider_barbed_pins', name: 'Barbed Pins', kind: 'upgrade', hint: HINT, tags: ['control'], tree, row: 2, column: 1, maxRank: 2,
  requires: [TALENT_OUTRIDER_PINNING_SHOT.id],
  description: 'Pinning Shot roots 1 more turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_PINNING_SHOT.id], effectTurnsAdd: 1 }],
});
export const TALENT_OUTRIDER_LONG_DRAW = defineTalent({
  id: 'talent.outrider_long_draw', name: 'Long Draw', kind: 'passive', hint: HINT, tags: ['ranged'], tree, row: 2, column: 2, maxRank: 2,
  description: '+1 range with a wielded bow or sling per rank, for plain shots and every shot ability.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'range', op: 'add', value: 1 }] } }],
});

// Row 3 (5 points: one of the pair)
export const TALENT_OUTRIDER_MARK_PREY = defineTalent({
  id: 'talent.outrider_mark_prey', name: 'Mark Prey', kind: 'ability', hint: HINT, tags: ['debuff', 'ranged'], tree, row: 3, column: 0,
  description: 'Teaches Mark Prey: marks a foe in sight, Exposed (−2 armor) for 8 turns, so every ally’s blows bite deeper.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_MARK_PREY.id }],
});
export const TALENT_OUTRIDER_SHARPENED_FOCUS = defineTalent({
  id: 'talent.outrider_sharpened_focus', name: 'Sharpened Focus', kind: 'passive', hint: HINT, tags: ['offense'], tree, row: 3, column: 1, maxRank: 3,
  description: '+1 damage per rank against Rooted or Exposed foes, with plain blows and every Outrider damage ability.',
  grants: [{ kind: 'bundle', bundle: { conditional: damageBonus(1, [{ kind: 'status', statuses: ['status.rooted', 'status.exposed'] }]) } }],
});
export const TALENT_OUTRIDER_OVERDRAW = defineTalent({
  id: 'talent.outrider_overdraw', name: 'Overdraw', kind: 'upgrade', hint: HINT, tags: ['offense'], tree, row: 3, column: 2, exclusiveGroup: PICK_ROW3,
  description: 'Aimed Shot: +3 damage, but +3 cooldown. Pick this or Quick Release.',
  grants: [{ kind: 'abilityMod', abilities: [AIMED_SHOT], strikeDamageAdd: 3, cooldownAdd: 3 }],
});
export const TALENT_OUTRIDER_QUICK_RELEASE = defineTalent({
  id: 'talent.outrider_quick_release', name: 'Quick Release', kind: 'upgrade', hint: HINT, tags: ['offense'], tree, row: 3, column: 3, exclusiveGroup: PICK_ROW3,
  description: 'Aimed Shot: −3 cooldown. Pick this or Overdraw.',
  grants: [{ kind: 'abilityMod', abilities: [AIMED_SHOT], cooldownAdd: -3 }],
});

// Row 4 (5 points)
export const TALENT_OUTRIDER_PINNING_VOLLEY = defineTalent({
  id: 'talent.outrider_pinning_volley', name: 'Pinning Volley', kind: 'upgrade', hint: HINT, tags: ['control'], tree, row: 4, column: 0, maxRank: 2,
  requires: [TALENT_OUTRIDER_PINNING_SHOT.id],
  description: 'Pinning Shot: −3 cooldown per rank; at rank 2 it also roots foes within 1 of the target.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_PINNING_SHOT.id], cooldownAdd: -3, radiusByRank: [0, 1] }],
});
export const TALENT_OUTRIDER_MARKED_FOR_DEATH = defineTalent({
  id: 'talent.outrider_marked_for_death', name: 'Marked for Death', kind: 'upgrade', hint: HINT, tags: ['debuff'], tree, row: 4, column: 1, maxRank: 3,
  requires: [TALENT_OUTRIDER_MARK_PREY.id],
  description: 'Mark Prey: −3 cooldown and +1 turn per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_MARK_PREY.id], cooldownAdd: -3, effectTurnsAdd: 1 }],
});

// Row 5 (1 point)
export const TALENT_OUTRIDER_RAIN_OF_ARROWS = defineTalent({
  id: 'talent.outrider_rain_of_arrows', name: 'Rain of Arrows', kind: 'capstone', hint: HINT, tags: ['damage', 'area'], tree, row: 5, column: 0,
  description: 'Teaches Rain of Arrows: arrows fall on a foe in sight and every foe within 1 of it, 4 plus a third of Finesse each, ignoring armor.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_RAIN_OF_ARROWS.id }],
});
