/**
 * The Rime Larders' Larderkin and The Provisioner (ETH-415). Starting numbers sit beside the Ash Kilns' and
 * Salt Catacombs' monsters of the same Danger (ETH-378 tunes them).
 * All but the Curing hound are cured meat or long dead, and leave no body to eat (ETH-179).
 */
import { CASTER_RULES, defineMonster, UNIQUE_KILL_TIERS } from './monsters';

export const MONSTER_HOOKHAND = defineMonster({
  id: 'monster.hookhand',
  family: 'family.larderkin',
  name: 'Hookhand',
  description:
    'A lean, grey porter with a meat-hook where a hand should be. He reaches past the front line, sinks the hook into ' +
    'whoever stands farthest off and hauls them in. Keep a wall or a door between him and your rear, or close on him first.',
  hint: 'The scrape of iron on stone, from farther off than any arm should reach.',
  tags: ['cured'],
  glyph: { ch: 'ξ', color: '#9fc4d8' },
  stats: { hp: 26, damage: 5, accuracy: 3, evasion: 1, armor: 1, speed: 95, mp: 6 },
  role: 'brute',
  // The hook before the blow, or a front-liner beside him would keep him from ever dragging the back line.
  rules: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hex_foe' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' } },
    { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
  ],
  abilities: ['ability.m_meat_hook'],
  danger: { min: 9, peak: 11, max: 15 },
  weight: 4,
  threat: 10,
  leavesCorpse: false,
});

export const MONSTER_CURING_HOUND = defineMonster({
  id: 'monster.curing_hound',
  family: 'family.larderkin',
  name: 'Curing hound',
  description:
    'A rangy hound that was set to guard the cold stores and never called off. It hunts with its own, darting in to bite ' +
    'and back out again, and the cold of its mouth stays in the wound and slows whoever it catches.',
  hint: 'Claws clicking on frozen stone, from more than one side.',
  tags: ['beast'],
  glyph: { ch: 'η', color: '#b8d8d0' },
  stats: { hp: 16, damage: 4, accuracy: 3, evasion: 2, armor: 0, speed: 120 },
  role: 'skirmisher',
  bundle: {
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.chilled', turns: 2, to: 'other' }] }],
  },
  danger: { min: 9, peak: 10, max: 15 },
  weight: 5,
  threat: 7,
  leavesCorpse: true,
});

export const MONSTER_BRINEWIFE = defineMonster({
  id: 'monster.brinewife',
  family: 'family.larderkin',
  name: 'Brinewife',
  description:
    'A stooped woman in a stiff apron who still minds the brine tubs. She packs salt into the wounds of her own to close ' +
    'them, and flings the freezing liquor over whoever comes near. Her strength runs out, so outlast her or reach her first.',
  hint: 'A slop of liquid in a wooden tub, and frost creeping along the floor.',
  tags: ['cured'],
  glyph: { ch: 'φ', color: '#7fd0c0' },
  stats: { hp: 24, damage: 3, accuracy: 3, evasion: 1, armor: 1, speed: 90, mp: 10 },
  role: 'caster',
  // Mends first, then fights as a caster does.
  rules: [{ condition: { id: 'cond.ally_hurt', params: { percent: 75 } }, action: { id: 'act.mend_ally' } }, ...CASTER_RULES],
  abilities: ['ability.m_brine_mend', 'ability.m_cold_brine'],
  danger: { min: 10, peak: 12, max: 15 },
  weight: 3,
  threat: 10,
  leavesCorpse: false,
});

export const MONSTER_HANGING_SIDE = defineMonster({
  id: 'monster.hanging_side',
  family: 'family.larderkin',
  name: 'Hanging side',
  description:
    'A great side of something, hung from a hook among the rest of the meat. It hangs still until it is hurt or until it ' +
    'sees an adventurer within 2 tiles, then tears itself down and comes on. Give it room, or bring it down from a distance.',
  hint: 'One of the hanging shapes swings, though nothing has touched it.',
  tags: ['cured'],
  glyph: { ch: 'π', color: '#d89a9a' },
  stats: { hp: 40, damage: 8, accuracy: 3, evasion: 0, armor: 2, speed: 75 },
  role: 'brute',
  rules: [
    { condition: { id: 'cond.undisturbed', params: { within: 2 } }, action: { id: 'act.hold_still' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' } },
    { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
  ],
  danger: { min: 10, peak: 12, max: 15 },
  weight: 3,
  threat: 10,
  leavesCorpse: false,
});

export const MONSTER_PROVISIONER = defineMonster({
  id: 'monster.provisioner',
  family: 'family.larderkin',
  name: 'The Provisioner',
  description:
    'The quartermaster of the cold stores, huge in a leather apron stiff with frost, still keeping his ledger of what is ' +
    'owed. Each blow he lands on a Chilled adventurer mends him. Kill the Brinewife, or clear the chill, and he goes unpaid.',
  hint: 'A slow voice counting, somewhere beyond the hanging meat.',
  tags: ['cured'],
  glyph: { ch: 'ε', color: '#e8f4ff' },
  stats: { hp: 88, damage: 8, accuracy: 3, evasion: 0, armor: 4, speed: 90 },
  role: 'brute',
  bundle: {
    triggers: [{ on: 'trigger.hit', otherStatus: ['status.chilled'], effects: [{ kind: 'heal', amount: 6, to: 'self' }] }],
  },
  danger: { min: 12, peak: 13, max: 14 },
  weight: 1,
  threat: 26,
  leavesCorpse: false,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});
