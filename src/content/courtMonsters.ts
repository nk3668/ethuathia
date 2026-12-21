/**
 * The Hollow Court's monsters (ETH-253): three Sworn (Oathshield, Oathblade, Vow-keeper) and one Umbral (Dusk-stalker).
 * The Oathshield stuns on a hit (1 turn; the stun's own Steadied window keeps it from locking anyone down), the
 * Dusk-stalker snuffs the light, and only the Vow-keeper has an ability: Rite of absolution, a cleanse for its kin.
 * Design: docs/design/m55-deep.html.
 */
import { cleanseAbility } from './monsterAbilities';
import { defineMonster } from './monsters';

/**
 * Every harmful status in content, so the Rite is used only on an afflicted ally and on any of them. It is a static list
 * (the statuses load after this file); test/content/hollowCourt.test.ts fails when a new harmful status is left out.
 */
const PARTY_AFFLICTIONS: readonly string[] = [
  'status.stunned',
  'status.hobbled',
  'status.rooted',
  'status.chilled',
  'status.snuffed',
  'status.dazzled',
  'status.faltering',
  'status.feared',
  'status.drowsy',
  'status.queasy',
  'status.taunted',
  'status.poisoned',
  'status.burning',
  'status.bleeding',
  'status.weakened',
  'status.exposed',
  'status.silenced',
  'status.salted',
  'status.frail',
  'status.shaken',
];

export const ABILITY_M_RITE_OF_ABSOLUTION = cleanseAbility({
  id: 'ability.m_rite_of_absolution',
  name: 'Rite of absolution',
  statuses: PARTY_AFFLICTIONS,
  mp: 2,
  cooldown: 5,
  hint: 'A murmured liturgy, and whatever clung to the sworn falls away.',
});

export const MONSTER_OATHSHIELD = defineMonster({
  id: 'monster.oathshield',
  family: 'family.sworn',
  name: 'Oathshield',
  description:
    'A tower shield on legs, held by a sworn zealot who will hold the door until it is the only thing left standing. It has no ' +
    'spell, but a blow of the shield rings the head: a hit stuns for 1 turn, and a stunned adventurer is Steadied afterwards, so it ' +
    'cannot be stunned again for 6 turns. Heavily plated and slow, it is beaten by patience, and by killing what stands behind it.',
  hint: 'A tower shield on legs. It will hold the door until it is the only thing left standing.',
  tags: ['small_folk'],
  glyph: { ch: 'Π', color: '#b8b3a0' },
  stats: { hp: 112, damage: 16, accuracy: 6, evasion: 0, armor: 9, speed: 75 },
  role: 'brute',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.stunned', turns: 1, to: 'other' }] }] },
  danger: { min: 21, peak: 24, max: 29 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 15,
});

export const MONSTER_OATHBLADE = defineMonster({
  id: 'monster.oathblade',
  family: 'family.sworn',
  name: 'Oathblade',
  description:
    'A sworn zealot with a two-handed blade and a vow whispered with every stroke. It has no tricks and little armor: it is ' +
    'simply one of the hardest hitters of the Underfold. Kill it before it swings, or stand behind a shield.',
  hint: 'A single two-handed stroke and a vow whispered with it.',
  tags: ['small_folk'],
  glyph: { ch: 'Δ', color: '#d8c9a0' },
  stats: { hp: 90, damage: 22, accuracy: 7, evasion: 1, armor: 4, speed: 95 },
  role: 'brute',
  danger: { min: 21, peak: 25, max: 30 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 15,
});

export const MONSTER_VOW_KEEPER = defineMonster({
  id: 'monster.vow_keeper',
  family: 'family.sworn',
  name: 'Vow-keeper',
  description:
    'Keeper of the order’s liturgy. Its Rite of absolution strips every harmful status (a stun, a slow, a fear) from one sworn ally, ' +
    'so a party built on control finds its work undone. It pays for each rite in MP and runs dry, and it hits weakly. ' +
    'Break the keepers before spending a control effect on their kin.',
  hint: 'A murmured liturgy, and whatever clung to the sworn falls away.',
  tags: ['small_folk'],
  glyph: { ch: 'Λ', color: '#e6dcc0' },
  stats: { hp: 78, damage: 10, accuracy: 5, evasion: 1, armor: 3, speed: 90, mp: 10 },
  role: 'support',
  abilities: [ABILITY_M_RITE_OF_ABSOLUTION.id],
  rules: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.absolve_ally' } },
    { condition: { id: 'cond.ally_hurt', params: { percent: 75 } }, action: { id: 'act.mend_ally' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.bolster_ally' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.ward_ally' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.lay_zone' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.fall_back' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hang_back' } },
    { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
  ],
  danger: { min: 22, peak: 25, max: 30 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 2,
  threat: 12,
});

export const MONSTER_DUSK_STALKER = defineMonster({
  id: 'monster.dusk_stalker',
  family: 'family.umbral',
  name: 'Dusk-stalker',
  description:
    'A shape cut from the lampless dark, quickest in the unlit corners. It has no spell, but every bite snuffs the light around ' +
    'its victim for 3 turns, shrinking their view by 5 tiles. It falls back when hurt. Keep the party together and keep it in a corridor.',
  hint: 'A shape cut from the lampless dark, and a lantern that dims as it passes.',
  tags: ['beast'],
  leavesCorpse: false,
  glyph: { ch: 'i', color: '#6a5f8a' },
  stats: { hp: 78, damage: 18, accuracy: 7, evasion: 5, armor: 1, speed: 125 },
  role: 'skirmisher',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.snuffed', turns: 3, to: 'other' }] }] },
  danger: { min: 22, peak: 25, max: 30 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 13,
});
