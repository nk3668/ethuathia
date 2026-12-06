/**
 * Outrider Pathfinder tree (ETH-201): ranging ahead, seeing further, moving faster and getting the
 * party out alive. 27 spendable points over 15 nodes, matching `docs/design/m4-classes.html`.
 */
import { defineTalent, defineTalentTree } from './talents';
import { ABILITY_OUTRIDER_ESCAPE_ROUTE, ABILITY_OUTRIDER_FLARE, ABILITY_OUTRIDER_FLEET_FOOT } from './outriderAbilities';
import { ROLE_TRAILBLAZER } from './tacticsClassRoles';

const HINT = 'An Outrider talent in the Pathfinder tree.';
const FIELD_BANDAGE = 'ability.field_bandage';
const PICK_ROW3 = 'talent_tree.outrider_pathfinder.row3';

export const TREE_OUTRIDER_PATHFINDER = defineTalentTree({
  id: 'talent_tree.outrider_pathfinder',
  name: 'Pathfinder',
  description: 'Ranging ahead: seeing further, moving faster and getting the party out alive.',
  tags: ['scouting', 'escape'],
  classId: 'class.outrider',
  order: 1,
});

const tree = TREE_OUTRIDER_PATHFINDER.id;

// Row 1 (6 points)
export const TALENT_OUTRIDER_FLEET_FOOT = defineTalent({
  id: 'talent.outrider_fleet_foot', name: 'Fleet Foot', kind: 'ability', hint: HINT, tags: ['escape', 'buff'], tree, row: 1, column: 0,
  description: 'Teaches Fleet Foot: Hasted for 4 turns.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_FLEET_FOOT.id }],
});
export const TALENT_OUTRIDER_LIGHT_STEP = defineTalent({
  id: 'talent.outrider_light_step', name: 'Light Step', kind: 'passive', hint: HINT, tags: ['defense'], tree, row: 1, column: 1, maxRank: 3,
  description: 'Grants +1 evasion per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 1 }] } }],
});
export const TALENT_OUTRIDER_FAR_SIGHT = defineTalent({
  id: 'talent.outrider_far_sight', name: 'Far Sight', kind: 'passive', hint: HINT, tags: ['scouting'], tree, row: 1, column: 2, maxRank: 2,
  description: 'Grants +1 sight per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'sight', op: 'add', value: 1 }] } }],
});

// Row 2 (10 points)
export const TALENT_OUTRIDER_TRAILWISE = defineTalent({
  id: 'talent.outrider_trailwise', name: 'Trailwise', kind: 'passive', hint: HINT, tags: ['scouting'], tree, row: 2, column: 0, maxRank: 3,
  description: 'While no foe is in sight, the Outrider moves 10% faster per rank.',
  // The speed itself is the `stats.trailwise` provider (src/sim/stats/talents.ts), which reads the held rank.
  grants: [{ kind: 'provider', provider: 'stats.trailwise', text: '+10% speed with no foe in sight' }],
});
export const TALENT_OUTRIDER_FLEET_RECOVERY = defineTalent({
  id: 'talent.outrider_fleet_recovery', name: 'Fleet Recovery', kind: 'upgrade', hint: HINT, tags: ['escape'], tree, row: 2, column: 1, maxRank: 2,
  requires: [TALENT_OUTRIDER_FLEET_FOOT.id],
  description: 'Fleet Foot: −4 cooldown per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_FLEET_FOOT.id], cooldownAdd: -4 }],
});
export const TALENT_OUTRIDER_HARDY_TRAVELER = defineTalent({
  id: 'talent.outrider_hardy_traveler', name: 'Hardy Traveler', kind: 'passive', hint: HINT, tags: ['defense'], tree, row: 2, column: 2, maxRank: 5,
  description: 'Grants +2 max HP per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }] } }],
});

// Row 3 (5 points: one of the pair)
export const TALENT_OUTRIDER_FLARE = defineTalent({
  id: 'talent.outrider_flare', name: 'Flare', kind: 'ability', hint: HINT, tags: ['control', 'area'], tree, row: 3, column: 0,
  description: 'Teaches Flare: a burst of light that leaves a foe and those within 1 of it Dazzled (sees 3 tiles less) for 4 turns.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_FLARE.id }],
});
export const TALENT_OUTRIDER_TRAIL_HARDENED = defineTalent({
  id: 'talent.outrider_trail_hardened', name: 'Trail Hardened', kind: 'passive', hint: HINT, tags: ['defense'], tree, row: 3, column: 1, maxRank: 3,
  description: 'Grants +5% status resistance per rank.',
  grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 5 }] } }],
});
export const TALENT_OUTRIDER_QUICK_HANDS = defineTalent({
  id: 'talent.outrider_quick_hands', name: 'Quick Hands', kind: 'upgrade', hint: HINT, tags: ['heal'], tree, row: 3, column: 2, exclusiveGroup: PICK_ROW3,
  description: 'Field Bandage: −8 cooldown. Pick this or Thick Bandage.',
  grants: [{ kind: 'abilityMod', abilities: [FIELD_BANDAGE], cooldownAdd: -8 }],
});
export const TALENT_OUTRIDER_THICK_BANDAGE = defineTalent({
  id: 'talent.outrider_thick_bandage', name: 'Thick Bandage', kind: 'upgrade', hint: HINT, tags: ['heal'], tree, row: 3, column: 3, exclusiveGroup: PICK_ROW3,
  description: 'Field Bandage heals 4 more. Pick this or Quick Hands.',
  grants: [{ kind: 'abilityMod', abilities: [FIELD_BANDAGE], effectAmountAdd: 4 }],
});

// Row 4 (5 points)
export const TALENT_OUTRIDER_BLINDING_POWDER = defineTalent({
  id: 'talent.outrider_blinding_powder', name: 'Blinding Powder', kind: 'upgrade', hint: HINT, tags: ['control'], tree, row: 4, column: 0, maxRank: 2,
  requires: [TALENT_OUTRIDER_FLARE.id],
  description: 'Flare: +1 turn per rank, and +1 radius at rank 2.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_FLARE.id], effectTurnsAdd: 1, radiusByRank: [0, 1] }],
});
export const TALENT_OUTRIDER_LAY_OF_THE_LAND = defineTalent({
  id: 'talent.outrider_lay_of_the_land', name: 'Lay of the Land', kind: 'passive', hint: HINT, tags: ['scouting'], tree, row: 4, column: 1,
  description:
    'On arriving on a floor, the Outrider knows where the stairs down are (only that tile), and the party explores toward them while they cannot be walked to yet. ' +
    'Also unlocks the Trailblazer role: a Scout that ranges up to 4 times the leash.',
  grants: [
    { kind: 'bundle', bundle: { triggers: [{ on: 'trigger.floor_entered', effects: [{ kind: 'revealStairs' }] }] } },
    { kind: 'tactic', tactic: ROLE_TRAILBLAZER.id },
  ],
});
export const TALENT_OUTRIDER_GHOST_STEP = defineTalent({
  id: 'talent.outrider_ghost_step', name: 'Ghost Step', kind: 'upgrade', hint: HINT, tags: ['escape'], tree, row: 4, column: 2, maxRank: 2,
  requires: [TALENT_OUTRIDER_FLEET_FOOT.id],
  description: 'Fleet Foot: +1 turn of haste per rank.',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_OUTRIDER_FLEET_FOOT.id], effectTurnsAdd: 1 }],
});

// Row 5 (1 point)
export const TALENT_OUTRIDER_ESCAPE_ROUTE = defineTalent({
  id: 'talent.outrider_escape_route', name: 'Escape Route', kind: 'capstone', hint: HINT, tags: ['escape', 'area'], tree, row: 5, column: 0,
  description: 'Teaches Escape Route: every ally within 3 is Hasted for 3 turns and freed of Rooted, Hobbled and Chilled.',
  grants: [{ kind: 'ability', ability: ABILITY_OUTRIDER_ESCAPE_ROUTE.id }],
});
