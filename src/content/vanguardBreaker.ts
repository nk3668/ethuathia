/**
 * Vanguard Breaker talent tree (ETH-200): 14 nodes, 26 spendable points, matching
 * `docs/design/m4-classes.html`.
 */
import { defineTalent, defineTalentTree } from './talents';
import {
  ABILITY_VANGUARD_CRUSHING_BLOW,
  ABILITY_VANGUARD_EARTHSHAKER,
  ABILITY_VANGUARD_OVERPOWER,
  ABILITY_VANGUARD_SUNDER,
} from './vanguardAbilities';

const HINT_BREAKER = 'A Vanguard talent in the Breaker tree.';

/** Added to Sunder's 6-turn Exposed so it lasts 1000 turns ("until the foe dies", Nate 2026-12-06). */
export const UNTIL_DEATH_TURNS = 994;

export const TREE_VANGUARD_BREAKER = defineTalentTree({
  id: 'talent_tree.vanguard_breaker',
  name: 'Breaker',
  description: 'Breaking the enemy: armor, footing and nerve.',
  hint: 'The Vanguard’s offense talent tree: heavy blows, shoves, and broken armor.',
  tags: ['offense', 'control'],
  classId: 'class.vanguard',
  order: 2,
});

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
          { stat: 'damage', op: 'add', value: 1, abilities: 'all', when: [{ kind: 'status', statuses: ['status.stunned', 'status.hobbled'] }] },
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
          { stat: 'damage', op: 'add', value: 2, abilities: 'all', when: [{ kind: 'status', statuses: ['status.stunned'] }] },
        ],
      },
    },
  ],
});

export const TALENT_VANGUARD_SHATTER = defineTalent({
  id: 'talent.vanguard_shatter',
  name: 'Shatter',
  kind: 'upgrade',
  description: 'Sunder’s Exposed breaks 4 armor per stack, lasts until the foe dies, and stacks twice. Pick this or Ringing Blows.',
  hint: HINT_BREAKER,
  tags: ['offense', 'debuff'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 3,
  column: 3,
  requires: [TALENT_VANGUARD_SUNDER.id],
  exclusiveGroup: 'talent_tree.vanguard_breaker.row3',
  grants: [{ kind: 'abilityMod', abilities: [ABILITY_VANGUARD_SUNDER.id], effectTurnsAdd: UNTIL_DEATH_TURNS, statusPotencyAdd: 2 }],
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
  description: '+1 accuracy per rank for every party member against Exposed foes.',
  hint: HINT_BREAKER,
  tags: ['offense', 'debuff'],
  tree: TREE_VANGUARD_BREAKER.id,
  row: 4,
  column: 1,
  maxRank: 3,
  grants: [
    {
      kind: 'bundle',
      scope: 'party',
      bundle: {
        conditional: [
          { stat: 'accuracy', op: 'add', value: 1, abilities: 'all', when: [{ kind: 'status', statuses: ['status.exposed'] }] },
        ],
      },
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

export const VANGUARD_BREAKER_TALENTS = [
  TALENT_VANGUARD_SUNDER,
  TALENT_VANGUARD_HEAVY_HANDS,
  TALENT_VANGUARD_BRUTAL_PRECISION,
  TALENT_VANGUARD_CONCUSSIVE_BASH,
  TALENT_VANGUARD_OVERPOWER,
  TALENT_VANGUARD_BULLY,
  TALENT_VANGUARD_CRUSHING_BLOW,
  TALENT_VANGUARD_FOLLOW_THROUGH,
  TALENT_VANGUARD_RINGING_BLOWS,
  TALENT_VANGUARD_SHATTER,
  TALENT_VANGUARD_BREAKERS_RHYTHM,
  TALENT_VANGUARD_SHIELDBREAKER,
  TALENT_VANGUARD_RUIN,
  TALENT_VANGUARD_EARTHSHAKER,
] as const;
