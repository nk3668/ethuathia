/**
 * The Trial Hall (ETH-308, docs/design/m56-bonus-sections.html): a bonus section of one pillared hall
 * with a challenge stone in the middle. Nothing hostile is in it until the stone is struck, which
 * calls a champion and two followers. Killing the champion pays the prize. Its layout builder is sim
 * code (`src/sim/floors/trialHall.ts`).
 */
import { defineBonusSection } from './bonusSections';
import { defineEncounter } from './encounters';
import { defineFeature } from './features';
import { defineMonster } from './monsters';
import type { Glyph } from './schema';

/** Chart Fragments the champion's death pays. */
export const TRIAL_FRAGMENTS = 10;
/** XP each living member on the floor gets when the champion dies, per floor of depth. */
export const TRIAL_XP_PER_DEPTH = 28;
/** Class Mastery XP the champion's death adds to the run-end bonus of each class in the party. */
export const TRIAL_MASTERY = 75;
/** How far above the floor's Danger the champion is called. */
export const TRIAL_CHAMPION_ABOVE = 2;
/** The champion's elite tier: tier 2, so a party using Rally on bosses gathers for it. It carries no gear. */
export const TRIAL_CHAMPION_TIER = 2;
/** Followers called with the champion, at the floor's Danger. */
export const TRIAL_SECONDS = 2;

const GATE_SEALED: Glyph = { ch: 'Þ', color: '#d8c07a', bold: true };

export const FEATURE_TRIAL_ARCH = defineFeature({
  id: 'feature.trial_arch',
  name: 'Challenge arch',
  description:
    'A stone arch walled up flush and carved across with a challenge to any who would be measured. Behind it lies a ' +
    'Trial Hall: one pillared hall with a standing stone in the middle of it. It stays shut without the guild’s Trial Writ.',
  hint: 'A sealed arch, its lintel cut with a dare.',
  tags: ['gate'],
  glyph: GATE_SEALED,
  states: { sealed: GATE_SEALED, open: { ch: 'þ', color: '#9c8b58' } },
});

const STONE_READY: Glyph = { ch: 'Ð', color: '#e3d3a0', bold: true };

export const FEATURE_CHALLENGE_STONE = defineFeature({
  id: 'feature.challenge_stone',
  name: 'Challenge stone',
  description:
    'A waist-high stone in the middle of a Trial Hall, worn pale where others have struck it. Strike it from beside it, ' +
    `once, and a champion comes, ${TRIAL_CHAMPION_ABOVE} Danger above the floor, with ${TRIAL_SECONDS} followers. When the ` +
    `champion dies, each living party member on the floor gains ${TRIAL_XP_PER_DEPTH} XP per floor of depth, the run earns ` +
    `${TRIAL_FRAGMENTS} Chart Fragments, and each class in the party gains ${TRIAL_MASTERY} Mastery XP at run end, kept ` +
    'through a wipe. The XP and Mastery amounts are before the guild’s bonuses. Fleeing pays nothing. The champion carries no gear.',
  hint: 'A pale standing stone that looks as if it is waiting to be hit.',
  tags: ['challenge'],
  glyph: STONE_READY,
  states: { ready: STONE_READY, spent: { ch: 'ð', color: '#8f8668' } },
});

export const MONSTER_TRIAL_CHAMPION = defineMonster({
  id: 'monster.trial_champion',
  family: 'family.sworn',
  name: 'Trial champion',
  description:
    'Whoever answers the stone of a Trial Hall: armored, unhurried and very hard to put down. It counts as an elite but ' +
    'carries no gear, and it follows a party that runs from it, though never up or down stairs.',
  hint: 'It comes when the stone rings, and it does not come to talk.',
  tags: ['humanoid'],
  glyph: { ch: 'C', color: '#e0b45c' },
  stats: { hp: 22, damage: 2, accuracy: 2, evasion: 1, armor: 1, speed: 100 },
  role: 'brute',
  // A low Danger of its own: it is scaled to the floor it is called on (`scaledToDanger`).
  danger: { min: 1, peak: 2, max: 99 },
  weight: 1,
  threat: 10,
  handPlaced: true,
  section: 'section.trial_hall',
});

export const MONSTER_TRIAL_SECOND = defineMonster({
  id: 'monster.trial_second',
  family: 'family.sworn',
  name: 'Champion’s second',
  description: 'A lightly armed follower that steps out beside a Trial Hall’s champion to keep the fight from being a fair one.',
  hint: 'Someone always stands at the champion’s shoulder.',
  tags: ['humanoid'],
  glyph: { ch: 'c', color: '#c9a878' },
  stats: { hp: 8, damage: 1, accuracy: 1, evasion: 1, armor: 0, speed: 100 },
  role: 'brute',
  danger: { min: 1, peak: 2, max: 99 },
  weight: 1,
  threat: 3,
  handPlaced: true,
  section: 'section.trial_hall',
});

export const ENCOUNTER_CHALLENGE_STONE = defineEncounter({
  id: 'encounter.challenge_stone',
  name: FEATURE_CHALLENGE_STONE.name,
  description:
    `Strike the stone you are standing beside. A champion and ${TRIAL_SECONDS} followers come. Killing the champion pays XP, ` +
    `${TRIAL_FRAGMENTS} Chart Fragments and Class Mastery. It can be struck once. ` +
    'On a party’s visit you are asked whether to strike it; unanswered, the stance decides. Nobody strikes while someone is below the HP they flee at.',
  tags: ['challenge'],
  feature: FEATURE_CHALLENGE_STONE.id,
  reach: 'adjacent',
  uses: 1,
  outcome: {
    kind: 'spawn',
    monster: MONSTER_TRIAL_CHAMPION.id,
    scaled: true,
    above: TRIAL_CHAMPION_ABOVE,
    lootTier: TRIAL_CHAMPION_TIER,
    prize: { xpPerDepth: TRIAL_XP_PER_DEPTH, mastery: TRIAL_MASTERY, fragments: TRIAL_FRAGMENTS },
    retinue: { monster: MONSTER_TRIAL_SECOND.id, count: TRIAL_SECONDS },
  },
  verb: { base: 'strike', present: 'strikes', gerund: 'striking' },
  unit: ['blow', 'blows'],
  spent: { reason: 'has been answered', log: 'rings once and falls silent' },
});

export const SECTION_TRIAL_HALL = defineBonusSection({
  id: 'section.trial_hall',
  name: 'Trial Hall',
  description: 'One pillared hall with a challenge stone in the middle. Striking it calls a champion, whose death pays XP and Class Mastery.',
  tags: ['section'],
  size: { small: { w: 32, h: 20 }, large: { w: 44, h: 28 } },
  gate: FEATURE_TRIAL_ARCH.id,
  builder: 'builder.trial_hall',
  reward: ENCOUNTER_CHALLENGE_STONE.id,
  challenge: true,
});
