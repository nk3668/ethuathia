/**
 * Outrider Skirmisher tree (ETH-201): close and quick, with knife work, slipping away and keeping
 * allies on their feet. 26 spendable points over 14 nodes, matching `docs/design/m4-classes.html`.
 * It is a melee tree: it pairs with Close support or Front line, since Back line wields the bow.
 */
import { defineTalent, defineTalentTree } from './talents';
import {
  ABILITY_OUTRIDER_DISENGAGE,
  ABILITY_OUTRIDER_HAMSTRING,
  ABILITY_OUTRIDER_LOW_BLOW,
  ABILITY_OUTRIDER_WHIRLING_BLADES,
  damageBonus,
  OUTRIDER_DAMAGE_ABILITIES,
  OUTRIDER_MELEE_ABILITIES,
} from './outriderAbilities';

const HINT = 'An Outrider talent in the Skirmisher tree. A melee tree: it pairs with Close support or Front line.';
const FIELD_BANDAGE = 'ability.field_bandage';
const PICK_ROW3 = 'talent_tree.outrider_skirmisher.row3';

export const TREE_OUTRIDER_SKIRMISHER = defineTalentTree({
  id: 'talent_tree.outrider_skirmisher',
  name: 'Skirmisher',
  description: 'Close and quick: knife work, slipping away and keeping allies on their feet. Pairs with Close support or Front line.',
  tags: ['offense', 'mobility'],
  classId: 'class.outrider',
  order: 2,
});

const tree = TREE_OUTRIDER_SKIRMISHER.id;

// Row 1 (6 points)
export const TALENT_OUTRIDER_HAMSTRING = defineTalent({
  id: 'talent.outrider_hamstring', name: 'Hamstring', kind: 'ability', hint: HINT, tags: ['control', 'debuff'], tree, row: 1, column: 0,
  description: 'Teaches Hamstring: a blow with the melee weapon that leaves the foe Chilled (acts more slowly) for 4 turns on a hit.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_HAMSTRING.id }],
});
export const TALENT_OUTRIDER_KNIFE_WORK = defineTalent({
  id: 'talent.outrider_knife_work', name: 'Knife Work', kind: 'passive', hint: HINT, tags: ['offense'], tree, row: 1, column: 1, maxRank: 3,
  description: '+1 damage per rank with a blade, for plain blows and the Outrider’s melee abilities.',
  grants: [{ kind: 'bundle', bundle: { conditional: damageBonus(1, [{ kind: 'weapon', families: ['blade'] }], OUTRIDER_MELEE_ABILITIES) } }],
});
export const TALENT_OUTRIDER_FIELD_MEDIC = defineTalent({
  id: 'talent.outrider_field_medic', name: 'Field Medic', kind: 'upgrade', hint: HINT, tags: ['heal'], tree, row: 1, column: 2, maxRank: 2,
  description: 'Field Bandage heals 2 more per rank.',
  grants: [{ kind: 'abilityMod', abilities: [FIELD_BANDAGE], effectAmountAdd: 2 }],
});

// Row 2 (5 points)
export const TALENT_OUTRIDER_DISENGAGE = defineTalent({
  id: 'talent.outrider_disengage', name: 'Disengage', kind: 'ability', hint: HINT, tags: ['escape'], tree, row: 2, column: 0,
  description: 'Teaches Disengage: springs back 2 tiles from an adjacent foe.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_DISENGAGE.id }],
});
export const TALENT_OUTRIDER_DEEP_CUTS = defineTalent({
  id: 'talent.outrider_deep_cuts', name: 'Deep Cuts', kind: 'upgrade', hint: HINT, tags: ['control'], tree, row: 2, column: 1, maxRank: 2,
  requires: [TALENT_OUTRIDER_HAMSTRING.id],
  description: 'Hamstring: +2 turns of Chilled per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_HAMSTRING.id], effectTurnsAdd: 2 }],
});
export const TALENT_OUTRIDER_LONG_REACH = defineTalent({
  id: 'talent.outrider_long_reach', name: 'Long Reach', kind: 'upgrade', hint: HINT, tags: ['heal'], tree, row: 2, column: 2, maxRank: 2,
  description: 'Field Bandage reaches 1 tile further per rank.',
  grants: [{ kind: 'abilityMod', abilities: [FIELD_BANDAGE], rangeAdd: 1 }],
});

// Row 3 (7 points: one of the pair)
export const TALENT_OUTRIDER_LOW_BLOW = defineTalent({
  id: 'talent.outrider_low_blow', name: 'Low Blow', kind: 'ability', hint: HINT, tags: ['debuff'], tree, row: 3, column: 0,
  description: 'Teaches Low Blow: a blow that leaves the foe Weakened (deals less damage) for 5 turns on a hit.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_LOW_BLOW.id }],
});
export const TALENT_OUTRIDER_WIRY = defineTalent({
  id: 'talent.outrider_wiry', name: 'Wiry', kind: 'passive', hint: HINT, tags: ['defense'], tree, row: 3, column: 1, maxRank: 5,
  description: 'Grants +2 max HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }] } }],
});
export const TALENT_OUTRIDER_OPPORTUNIST = defineTalent({
  id: 'talent.outrider_opportunist', name: 'Opportunist', kind: 'passive', hint: HINT, tags: ['offense'], tree, row: 3, column: 2, exclusiveGroup: PICK_ROW3,
  description: '+2 damage against Chilled, Hobbled or Rooted foes, with plain blows and every Outrider damage ability. Pick this or Slippery.',
  grants: [
    {
      kind: 'bundle',
      bundle: { conditional: damageBonus(2, [{ kind: 'status', statuses: ['status.chilled', 'status.hobbled', 'status.rooted'] }], OUTRIDER_DAMAGE_ABILITIES) },
    },
  ],
});
export const TALENT_OUTRIDER_SLIPPERY = defineTalent({
  id: 'talent.outrider_slippery', name: 'Slippery', kind: 'upgrade', hint: HINT, tags: ['escape'], tree, row: 3, column: 3, exclusiveGroup: PICK_ROW3,
  requires: [TALENT_OUTRIDER_DISENGAGE.id],
  description: 'Disengage: −5 cooldown, and the Outrider is Hasted for 2 turns after springing back. Pick this or Opportunist.',
  grants: [
    {
      kind: 'abilityMod',
      abilities: [ABILITY_OUTRIDER_DISENGAGE.id],
      cooldownAdd: -5,
      addEffects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 2, to: 'self' } }],
    },
  ],
});

// Row 4 (7 points)
export const TALENT_OUTRIDER_BLADE_DANCER = defineTalent({
  id: 'talent.outrider_blade_dancer', name: 'Blade Dancer', kind: 'passive', hint: HINT, tags: ['offense'], tree, row: 4, column: 0, maxRank: 3,
  description: 'Grants +1 accuracy per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});
export const TALENT_OUTRIDER_STEADY_NERVES = defineTalent({
  id: 'talent.outrider_steady_nerves', name: 'Steady Nerves', kind: 'passive', hint: HINT, tags: ['defense'], tree, row: 4, column: 1, maxRank: 2,
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});
export const TALENT_OUTRIDER_QUICK_CUTS = defineTalent({
  id: 'talent.outrider_quick_cuts', name: 'Quick Cuts', kind: 'upgrade', hint: HINT, tags: ['control'], tree, row: 4, column: 2, maxRank: 2,
  requires: [TALENT_OUTRIDER_HAMSTRING.id],
  description: 'Hamstring and Low Blow: −2 cooldown per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_HAMSTRING.id, ABILITY_OUTRIDER_LOW_BLOW.id], cooldownAdd: -2 }],
});

// Row 5 (1 point)
export const TALENT_OUTRIDER_WHIRLING_BLADES = defineTalent({
  id: 'talent.outrider_whirling_blades', name: 'Whirling Blades', kind: 'capstone', hint: HINT, tags: ['damage', 'area'], tree, row: 5, column: 0,
  description: 'Teaches Whirling Blades: a whirl of steel that deals 3 plus half of Finesse to every adjacent foe, ignoring armor, and Chills each for 2 turns.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_WHIRLING_BLADES.id }],
});
