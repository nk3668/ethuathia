/**
 * The Deepkin (ETH-315): six wanderers that came up from below the last stratum and belong to no hall. They give the
 * deep Underfold (Danger 15 to 25) regular monsters of its own, so no floor has an empty pool once the placeholder
 * `dangerCap` is off. Only the Unraveller has an ability (its gaze); the Cinder-gnats burn passively on a hit, and
 * the other four are tanky or hit hard. Design: docs/design/m55-deep.html, the item ETH-315.
 */
import { defineFamily } from './families';
import { hexAbility } from './monsterAbilities';
import { defineMonster } from './monsters';

export const FAMILY_DEEPKIN = defineFamily({
  id: 'family.deepkin',
  name: 'Deepkin',
  plural: 'Deepkin',
  description: 'Things that came up from below the last stratum and go where they like. They belong to no hall, and they wander the deepest strata of the Underfold.',
  hint: 'Something heavy that is not from here, walking as if it were.',
  tags: ['family'],
  glyph: { ch: 'σ', color: '#a58f7c' },
});

export const ABILITY_M_UNPICKING_GAZE = hexAbility({
  id: 'ability.m_unpicking_gaze',
  name: 'Unpicking gaze',
  effect: 'Fixes on the nearest adventurer in sight within 4 tiles and picks the seams out of their armor, leaving them Exposed',
  status: 'status.exposed',
  turns: 4,
  range: 4,
  mp: 2,
  cooldown: 5,
  tags: ['debuff', 'ranged'],
  hint: 'A thin grey stare, and the buckles come loose one by one.',
});

export const MONSTER_RUST_TUSK = defineMonster({
  id: 'monster.rust_tusk',
  family: 'family.deepkin',
  name: 'Rust-tusk',
  description:
    'A lean, iron-brown boar-thing with tusks scraped bright on stone. It has no tricks: it lowers its head and charges, ' +
    'and one gore is among the hardest blows a party meets on the way down.',
  hint: 'Iron-brown tusks scraped bright on stone, and a grunt that is not quite an animal’s.',
  tags: ['beast'],
  glyph: { ch: 'χ', color: '#b5654a' },
  stats: { hp: 58, damage: 11, accuracy: 5, evasion: 0, armor: 3, speed: 95 },
  role: 'brute',
  danger: { min: 15, peak: 18, max: 24 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 4,
  threat: 10,
});

export const MONSTER_VAULT_SHELL = defineMonster({
  id: 'monster.vault_shell',
  family: 'family.deepkin',
  name: 'Vault-shell',
  description:
    'A great domed, plated beast like a bank door that grew legs. It is slow and does not hit hard, but blades ring ' +
    'off its plates and it outlasts anyone who tries to trade blows with it. It is beaten by patience and by blows that bypass armor, not by trading edges.',
  hint: 'A slow scrape of plate on stone, like a vault door being dragged.',
  tags: ['beast'],
  glyph: { ch: 'β', color: '#8a8f9c' },
  stats: { hp: 86, damage: 11, accuracy: 5, evasion: 0, armor: 7, speed: 70 },
  role: 'brute',
  danger: { min: 16, peak: 20, max: 26 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 12,
});

export const MONSTER_CINDER_GNATS = defineMonster({
  id: 'monster.cinder_gnats',
  family: 'family.deepkin',
  name: 'Cinder-gnats',
  description:
    'A glowing cloud of ember-bodied gnats that drifts up out of the deep vents and settles on whatever is warm. ' +
    'They cast no spell. Each bite leaves a spot of cinder that keeps smouldering on the skin.',
  hint: 'A drifting orange haze that crackles, and the smell of singed hair.',
  tags: ['swarm'],
  glyph: { ch: 'κ', color: '#e08a4a' },
  stats: { hp: 30, damage: 6, accuracy: 4, evasion: 3, armor: 0, speed: 115 },
  role: 'swarm',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 3, to: 'other' }] }] },
  danger: { min: 15, peak: 18, max: 21 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 8,
  sharesTile: true,
});

export const MONSTER_WICKHOUND = defineMonster({
  id: 'monster.wickhound',
  family: 'family.deepkin',
  name: 'Wickhound',
  description:
    'A long, pale, hairless hound that has lived its whole life in lampless dark and is drawn to a lantern wick. ' +
    'It has no tricks, only speed and a bite: it is on a straggler before the party has turned around.',
  hint: 'Quick claws on stone, and a lantern flame bending toward the dark.',
  tags: ['beast'],
  glyph: { ch: 'ω', color: '#c9c2a8' },
  stats: { hp: 58, damage: 13, accuracy: 5, evasion: 4, armor: 1, speed: 115 },
  role: 'skirmisher',
  danger: { min: 20, peak: 22, max: 28 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 12,
});

export const MONSTER_UNRAVELLER = defineMonster({
  id: 'monster.unraveller',
  family: 'family.deepkin',
  name: 'Unraveller',
  description:
    'A stooped, hooded figure of loose threads and patient hands. Its Unpicking gaze picks the seams out of one adventurer’s ' +
    'armor, leaving them Exposed to harder blows for a few turns. It has little body to strike, and it answers a party that trusts its tank.',
  hint: 'A stooped hooded shape trailing loose threads, and the sound of a buckle coming undone.',
  tags: ['small_folk'],
  glyph: { ch: 'Ξ', color: '#a98fc4' },
  stats: { hp: 52, damage: 7, accuracy: 5, evasion: 2, armor: 2, speed: 90, mp: 4 },
  role: 'caster',
  abilities: [ABILITY_M_UNPICKING_GAZE.id],
  danger: { min: 19, peak: 21, max: 25 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 3,
  threat: 10,
});

export const MONSTER_PLINTH_COLOSSUS = defineMonster({
  id: 'monster.plinth_colossus',
  family: 'family.deepkin',
  name: 'Plinth-colossus',
  description:
    'A slab-shouldered giant of cut stone, as if a statue base had been taught to walk and given nothing else to learn. ' +
    'It is slow, it is vast, and it has no tricks: one blow of its fist ends a fresh adventurer.',
  hint: 'The floor shudders in a slow rhythm, and dust falls from the vaulting.',
  tags: ['giant'],
  glyph: { ch: 'σ', color: '#9d8a78' },
  stats: { hp: 155, damage: 24, accuracy: 7, evasion: 0, armor: 7, speed: 75 },
  role: 'brute',
  danger: { min: 22, peak: 25, max: 30 },
  codexTiers: { basics: 1, stats: 3, lore: 10 },
  weight: 2,
  threat: 20,
  leavesCorpse: false,
});
