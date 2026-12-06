/**
 * The Reaver's Carnage tree (ETH-202): wounds that keep bleeding and blows that carry through to the next
 * foe. 25 spendable points. Numbers are the design page's first drafts (`#tree-reaver`); ETH-146 tunes them.
 */
import {
  ABILITY_REAVER_BUTCHERS_SWEEP,
  ABILITY_REAVER_CLEAVE,
  ABILITY_REAVER_EXECUTE,
  ABILITY_REAVER_REND,
  reaverBonus,
} from './reaverAbilities';
import { reaverNode } from './reaverNodes';
import { defineTalentTree } from './talents';

export const TREE_REAVER_CARNAGE = defineTalentTree({
  id: 'talent_tree.reaver_carnage',
  name: 'Carnage',
  description: 'Wounds that keep bleeding, and blows that carry through to the next foe.',
  hint: 'The Reaver’s area damage and bleeding talent tree.',
  tags: ['damage', 'area'],
  classId: 'class.reaver',
  order: 0,
});

const T = TREE_REAVER_CARNAGE;
const REND = ABILITY_REAVER_REND.id;
const CLEAVE = ABILITY_REAVER_CLEAVE.id;
const EXECUTE = ABILITY_REAVER_EXECUTE.id;
const BLEEDING = 'status.bleeding';

// Row 1 (6 points)
export const TALENT_REAVER_REND = reaverNode(T, {
  key: 'rend', name: 'Rend', kind: 'ability', row: 1, column: 0, tags: ['damage', 'debuff'],
  description: 'Teaches Rend: a weapon blow at an adjacent foe that leaves it Bleeding for 5 turns on a hit (Bleeding stacks). Cooldown 8.',
  grants: [{ kind: 'ability', ability: REND }],
});
export const TALENT_REAVER_BRUTE_FORCE = reaverNode(T, {
  key: 'brute_force', name: 'Brute Force', kind: 'passive', row: 1, column: 1, maxRank: 3, tags: ['offense'],
  description: 'Grants +1 damage per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }] } }],
});
export const TALENT_REAVER_SERRATED_EDGE = reaverNode(T, {
  key: 'serrated_edge', name: 'Serrated Edge', kind: 'upgrade', row: 1, column: 2, maxRank: 2, requires: ['rend'], tags: ['debuff'],
  description: 'Rend’s Bleeding lasts 2 more turns per rank.',
  grants: [{ kind: 'abilityMod', abilities: [REND], effectTurnsAdd: 2 }],
});

// Row 2 (6 points)
export const TALENT_REAVER_CLEAVE = reaverNode(T, {
  key: 'cleave', name: 'Cleave', kind: 'ability', row: 2, column: 0, tags: ['damage', 'area'],
  description:
    'Teaches Cleave: a weapon blow at an adjacent foe, and every other foe within 1 tile of it takes 2 plus a quarter of Brawn, ignoring armor. Cooldown 10.',
  grants: [{ kind: 'ability', ability: CLEAVE }],
});
export const TALENT_REAVER_DEEP_WOUNDS = reaverNode(T, {
  key: 'deep_wounds', name: 'Deep Wounds', kind: 'upgrade', row: 2, column: 1, maxRank: 3, requires: ['rend'], tags: ['debuff'],
  description: 'Rend’s Bleeding deals 1 more each turn per rank (per stack).',
  grants: [{ kind: 'abilityMod', abilities: [REND], statusPotencyAdd: 1 }],
});
export const TALENT_REAVER_BLOODIED_GRIP = reaverNode(T, {
  key: 'bloodied_grip', name: 'Bloodied Grip', kind: 'passive', row: 2, column: 2, maxRank: 2, tags: ['offense'],
  description: 'Grants +1 accuracy per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] } }],
});

// Row 3 (5 points)
export const TALENT_REAVER_EXECUTE = reaverNode(T, {
  key: 'execute', name: 'Execute', kind: 'ability', row: 3, column: 0, tags: ['damage'],
  description: 'Teaches Execute: a weapon blow with 5 extra damage, used on an adjacent foe below 30% HP. Cooldown 12.',
  grants: [{ kind: 'ability', ability: EXECUTE }],
});
export const TALENT_REAVER_HARDENED = reaverNode(T, {
  key: 'hardened', name: 'Hardened', kind: 'passive', row: 3, column: 1, maxRank: 3, tags: ['defense'],
  description: 'Grants +3 maximum HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] } }],
});
export const TALENT_REAVER_WIDE_ARC = reaverNode(T, {
  key: 'wide_arc', name: 'Wide Arc', kind: 'upgrade', row: 3, column: 2, pick: true, requires: ['cleave'], tags: ['area'],
  description: 'Cleave reaches foes within 2 tiles of the target (a pick-one with Bite Deep).',
  grants: [{ kind: 'abilityMod', abilities: [CLEAVE], radiusAdd: 1 }],
});
export const TALENT_REAVER_BITE_DEEP = reaverNode(T, {
  key: 'bite_deep', name: 'Bite Deep', kind: 'upgrade', row: 3, column: 3, pick: true, requires: ['cleave'], tags: ['debuff'],
  description: 'Cleave’s splash also leaves each foe it reaches Bleeding for 3 turns (a pick-one with Wide Arc).',
  grants: [{ kind: 'abilityMod', abilities: [CLEAVE], addEffects: [{ effect: { kind: 'applyStatus', status: BLEEDING, turns: 3, to: 'other' }, splashOnly: true }] }],
});

// Row 4 (7 points)
export const TALENT_REAVER_HEADSMAN = reaverNode(T, {
  key: 'headsman', name: 'Headsman', kind: 'upgrade', row: 4, column: 0, maxRank: 3, requires: ['execute'], tags: ['damage'],
  description: 'Execute works on foes 5% higher in HP per rank (35%, 40%, 45%) and its cooldown is 2 shorter per rank.',
  grants: [{ kind: 'abilityMod', abilities: [EXECUTE], cooldownAdd: -2, hpBelowAdd: 5 }],
});
export const TALENT_REAVER_RELENTLESS = reaverNode(T, {
  key: 'relentless', name: 'Relentless', kind: 'passive', row: 4, column: 1, maxRank: 2, requires: ['rend'], tags: ['offense'],
  description: 'Each kill takes 2 turns per rank off the cooldowns of Rend and Cleave.',
  grants: [{ kind: 'abilityMod', abilities: [REND, CLEAVE], cutOnKill: 2 }],
});
export const TALENT_REAVER_CARVER = reaverNode(T, {
  key: 'carver', name: 'Carver', kind: 'passive', row: 4, column: 2, maxRank: 2, tags: ['offense'],
  description: '+1 damage per rank against Bleeding foes, for plain blows and the Reaver’s damaging abilities.',
  grants: [{ kind: 'bundle', bundle: { conditional: reaverBonus('damage', 1, [{ kind: 'status', statuses: [BLEEDING] }]) } }],
});

// Row 5 (1 point)
export const TALENT_REAVER_BUTCHERS_SWEEP = reaverNode(T, {
  key: 'butchers_sweep', name: 'Butcher’s Sweep', kind: 'capstone', row: 5, column: 0, tags: ['damage', 'area'],
  description:
    'Teaches Butcher’s Sweep: a wide sweep that deals 5 plus a third of Brawn to every adjacent foe, ignoring armor, and leaves each Bleeding for 4 turns. Cooldown 35.',
  grants: [{ kind: 'ability', ability: ABILITY_REAVER_BUTCHERS_SWEEP.id }],
});
