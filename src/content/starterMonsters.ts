/**
 * The starter monsters: the creatures of the Old Delve, each one a defineMonster call (ETH-060). The
 * def shape, roles and validation are in monsters.ts; the families are in families.ts and the
 * abilities in monsterAbilities.ts.
 */
import { defineMonster } from './monsters';

export const MONSTER_GLOAM_RAT = defineMonster({
  id: 'monster.gloam_rat',
  family: 'family.vermin',
  name: 'Gloam rat',
  description:
    'A lean grey rat that lives where the lamplight gives out. It nips and darts away again, and bolts for good as ' +
    'soon as it is badly hurt.',
  hint: 'Scratching claws at the edge of the lantern’s circle, quick to bite and quicker to bolt.',
  tags: ['beast'],
  glyph: { ch: 'r', color: '#b8a48c' },
  stats: { hp: 3, damage: 0, accuracy: 0, evasion: 1, armor: 0, speed: 110 },
  role: 'skirmisher',
  danger: { min: 1, peak: 2, max: 4 },
  weight: 10,
  threat: 1,
});

export const MONSTER_MOSSLING = defineMonster({
  id: 'monster.mossling',
  family: 'family.mossfolk',
  name: 'Mossling',
  description:
    'A knee-high creature of the damp tunnels with a beard of living moss. Mosslings go about in crowds and ' +
    'think nothing of standing on each other’s feet, so several can share one spot.',
  hint: 'Damp, knee-high folk of the upper tunnels that crowd three deep on a single stone.',
  tags: ['small_folk'],
  glyph: { ch: 'g', color: '#7fae5a' },
  stats: { hp: 4, damage: 0, accuracy: 0, evasion: 0, armor: 0, speed: 100 },
  role: 'swarm',
  danger: { min: 1, peak: 2, max: 5 },
  weight: 8,
  threat: 1,
  sharesTile: true,
});

export const MONSTER_MOSS_TENDER = defineMonster({
  id: 'monster.moss_tender',
  family: 'family.mossfolk',
  name: 'Moss tender',
  description:
    'An old mossling whose beard has grown down to its toes. It keeps to the back of a crowd of its kin, packing ' +
    'their cuts with moss and croaking them on.',
  hint: 'A hoarse croak from behind the mob, binding its kin’s wounds with wet green moss.',
  tags: ['small_folk'],
  glyph: { ch: 'h', color: '#a8c76a' },
  stats: { hp: 6, damage: 0, accuracy: 0, evasion: 1, armor: 0, speed: 100, mp: 6 },
  role: 'support',
  abilities: ['ability.m_moss_pack', 'ability.m_moss_croak'],
  danger: { min: 2, peak: 3, max: 7 },
  weight: 4,
  threat: 2,
  sharesTile: true,
});

export const MONSTER_MIRE_TOAD = defineMonster({
  id: 'monster.mire_toad',
  family: 'family.bogkin',
  name: 'Mire toad',
  description:
    'A slow, warty toad the size of a dog, with skin thick enough to turn a careless blow. It spits bog-slime from ' +
    'across a room and shuffles away from anyone who comes close.',
  hint: 'A wet croak across the chamber before a gob of bog-slime splatters against a shield.',
  tags: ['beast'],
  glyph: { ch: 't', color: '#8fa34a' },
  stats: { hp: 6, damage: 0, accuracy: 0, evasion: 0, armor: 1, speed: 80 },
  role: 'caster',
  abilities: ['ability.m_bog_slime'],
  danger: { min: 1, peak: 2, max: 5 },
  weight: 6,
  threat: 2,
});

export const MONSTER_PIT_BADGER = defineMonster({
  id: 'monster.pit_badger',
  family: 'family.vermin',
  name: 'Pit badger',
  description:
    'A broad-clawed burrower with dusty slate fur and a stubborn, territorial snarl. Once cornered in the upper ' +
    'workings, it stands its ground and trades blows until one side drops.',
  hint: 'Broad claws scraping loose shale in the shallow workings, refusing to yield a step.',
  tags: ['beast'],
  glyph: { ch: 'b', color: '#c48f65' },
  stats: { hp: 6, damage: 1, accuracy: 0, evasion: 0, armor: 0, speed: 95 },
  role: 'brute',
  danger: { min: 1, peak: 2, max: 4 },
  weight: 7,
  threat: 2,
});

export const MONSTER_SPORE_PUFF = defineMonster({
  id: 'monster.spore_puff',
  family: 'family.fungi',
  name: 'Spore puff',
  description:
    'A drifting cluster of pale, fist-sized toadstools that scoot along damp flagstones on fibrous threads. They ' +
    'crowd together in drifts and bump clumsily against warm ankles.',
  hint: 'Soft pale caps bobbing in damp corners, drifting together like spilled flour.',
  tags: ['fungus', 'swarm'],
  glyph: { ch: 'f', color: '#b4c474' },
  stats: { hp: 3, damage: 0, accuracy: 0, evasion: 1, armor: 0, speed: 95 },
  role: 'swarm',
  danger: { min: 1, peak: 2, max: 4 },
  weight: 6,
  threat: 1,
  sharesTile: true,
});

export const MONSTER_ASHMITE_SWARM = defineMonster({
  id: 'monster.ashmite_swarm',
  family: 'family.vermin',
  name: 'Ashmite swarm',
  description:
    'A drifting cloud of biting mites the colour of old ash. Swarms flow together and through one another, ' +
    'so they can pile onto one spot.',
  hint: 'A grey, humming haze of tiny mandibles drifting like disturbed hearth-ash.',
  tags: ['swarm'],
  glyph: { ch: 'w', color: '#c9b9a6' },
  stats: { hp: 5, damage: 0, accuracy: 1, evasion: 2, armor: 0, speed: 120 },
  role: 'swarm',
  danger: { min: 2, peak: 4, max: 7 },
  weight: 6,
  threat: 2,
  sharesTile: true,
});

export const MONSTER_BONE_GNAWER = defineMonster({
  id: 'monster.bone_gnawer',
  family: 'family.vermin',
  name: 'Bone gnawer',
  description: 'A hunched scavenger with a jaw built for cracking marrow, and no patience for the living.',
  hint: 'The dry crack of split marrow echoing from a darkened corner.',
  tags: ['beast'],
  glyph: { ch: 'G', color: '#d8cfb0' },
  stats: { hp: 9, damage: 1, accuracy: 1, evasion: 0, armor: 1, speed: 100 },
  role: 'brute',
  danger: { min: 3, peak: 4, max: 8 },
  weight: 6,
  threat: 3,
});

export const MONSTER_SHELF_BEETLE = defineMonster({
  id: 'monster.shelf_beetle',
  family: 'family.vermin',
  name: 'Shelf beetle',
  description:
    'A broad, lacquered beetle that hugs the wall and creeps along it a step at a time. Its blows are feeble, but its ' +
    'shell turns most of what the party throws at it. Some fights are won by patience.',
  hint: 'A slow scrape of shell along the wall, and blades that skid off something hard.',
  tags: ['beast'],
  glyph: { ch: 'k', color: '#8f8a52' },
  stats: { hp: 11, damage: 0, accuracy: 0, evasion: 0, armor: 3, speed: 80 },
  role: 'brute',
  danger: { min: 2, peak: 3, max: 6 },
  weight: 4,
  threat: 3,
});

export const MONSTER_TUSKBACK_BOAR = defineMonster({
  id: 'monster.tuskback_boar',
  family: 'family.vermin',
  name: 'Tuskback boar',
  description:
    'A lean, bristle-backed boar with tusks as long as a hand. It does not circle or feint; it lowers its head and ' +
    'runs, and two of its gores will fell an unwary adventurer.',
  hint: 'A wet snort and the drum of hooves on damp stone.',
  tags: ['beast'],
  glyph: { ch: 'p', color: '#b5654a' },
  stats: { hp: 8, damage: 3, accuracy: 1, evasion: 0, armor: 0, speed: 100 },
  role: 'brute',
  danger: { min: 3, peak: 4, max: 8 },
  weight: 4,
  threat: 4,
});

export const MONSTER_LANTERN_CAP = defineMonster({
  id: 'monster.lantern_cap',
  family: 'family.fungi',
  name: 'Lantern cap',
  description:
    'A tall, waxy shelf-fungus whose crown stores a harsh yellow flare. It keeps across the gallery, and a ' +
    'flash from its crown dazzles an explorer so that spots dance in their eyes. It does no harm itself, only leaves you half blind.',
  hint: 'A pale yellow glow from a damp pillar before a flare leaves spots dancing in your eyes.',
  tags: ['fungus'],
  glyph: { ch: 'F', color: '#e6c85c' },
  stats: { hp: 8, damage: 1, accuracy: 1, evasion: 0, armor: 0, speed: 90, mp: 4 },
  role: 'caster',
  abilities: ['ability.m_spore_dazzle'],
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.dazzled', turns: 3, to: 'other' }] }] },
  danger: { min: 3, peak: 4, max: 8 },
  weight: 5,
  threat: 4,
});

export const MONSTER_DUSTCAP = defineMonster({
  id: 'monster.dustcap',
  family: 'family.fungi',
  name: 'Dustcap',
  description:
    'A squat toadstool whose pale cap is dusted with spores. It keeps its distance and puffs a drowsing cloud at one ' +
    'adventurer, so every step comes slow. The spores do no harm beyond that, and cornered it can only flail.',
  hint: 'A faint powdery haze that makes your legs feel heavy.',
  tags: ['fungus'],
  glyph: { ch: 'n', color: '#d6b98a' },
  stats: { hp: 7, damage: 1, accuracy: 0, evasion: 0, armor: 0, speed: 85, mp: 4 },
  role: 'caster',
  abilities: ['ability.m_drowsing_spores'],
  danger: { min: 3, peak: 4, max: 7 },
  weight: 4,
  threat: 4,
});

export const MONSTER_SLATE_HOUND = defineMonster({
  id: 'monster.slate_hound',
  family: 'family.tunnel_beasts',
  name: 'Slate hound',
  description:
    'A long-legged hound with a hide like split stone. It runs its prey down, snaps, and wheels away before the ' +
    'answering blow.',
  hint: 'Stone-grey flanks loping through the mid-levels, snapping once and wheeling out of reach.',
  tags: ['beast'],
  glyph: { ch: 'd', color: '#8a9bb0' },
  stats: { hp: 9, damage: 1, accuracy: 1, evasion: 2, armor: 0, speed: 110 },
  role: 'skirmisher',
  danger: { min: 4, peak: 5, max: 9 },
  weight: 5,
  threat: 4,
});

export const MONSTER_CRYPT_SENTINEL = defineMonster({
  id: 'monster.crypt_sentinel',
  family: 'family.restless_dead',
  name: 'Crypt sentinel',
  description:
    'A dry-jointed watchman from forgotten mine shrines, its ribs bound in rusted iron strapping. Unfeeling and ' +
    'patient, it shrugs off venoms and foul vapors that would drop living flesh.',
  hint: 'Rusted iron strapping creaking over dry bone, marching steadily through the galleries.',
  tags: ['undead'],
  glyph: { ch: 'U', color: '#a8b6c2' },
  stats: { hp: 11, damage: 2, accuracy: 1, evasion: 0, armor: 1, speed: 85 },
  role: 'brute',
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 30 }] },
  danger: { min: 3, peak: 5, max: 9 },
  weight: 5,
  threat: 4,
});

export const MONSTER_CLINKER_AUTOMATON = defineMonster({
  id: 'monster.clinker_automaton',
  family: 'family.constructs',
  name: 'Clinker automaton',
  description:
    'A squat mining rig hammered together from boiler plate and slag-bound gears, still following some old ' +
    'watch-order. Heavy armor turns hasty edges while its iron-shod piston arm strikes like a hammer.',
  hint: 'The rhythmic hiss and clank of riveted boiler plate rounding a deep gallery bend.',
  tags: ['construct'],
  restless: true,
  glyph: { ch: 'C', color: '#b59461' },
  stats: { hp: 15, damage: 3, accuracy: 2, evasion: 0, armor: 2, speed: 80 },
  role: 'brute',
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 50 }] },
  danger: { min: 6, peak: 7, max: 11 },
  weight: 5,
  threat: 7,
});

export const MONSTER_FETID_STALKER = defineMonster({
  id: 'monster.fetid_stalker',
  family: 'family.tunnel_beasts',
  name: 'Fetid stalker',
  description:
    'A sinewy, six-limbed cave hunter with pale weeping glands behind its fangs. It bounds through the deep ' +
    'workings, raking with poison-slick claws and springing back into shadow.',
  hint: 'Six silent pads slipping over wet stone, leaving dark drops of venom on the trail.',
  tags: ['beast'],
  glyph: { ch: 'S', color: '#7ea859' },
  stats: { hp: 11, damage: 2, accuracy: 2, evasion: 2, armor: 0, speed: 120 },
  role: 'skirmisher',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.poisoned', turns: 2, to: 'other' }] }] },
  danger: { min: 6, peak: 7, max: 12 },
  weight: 5,
  threat: 6,
});

export const MONSTER_TARN_SPITTER = defineMonster({
  id: 'monster.tarn_spitter',
  family: 'family.bogkin',
  name: 'Tarn spitter',
  description:
    'A bloated, blind amphibian bred in stagnant sump-pools deep below the shafts. From across a chamber it hurls ' +
    'clots of rancid tarn-bile that turn an adventurer’s stomach and slow their stride.',
  hint: 'A hollow splash from a black sump-pool before sour bile arcs through the dark.',
  tags: ['beast'],
  glyph: { ch: 'T', color: '#9ab84b' },
  stats: { hp: 11, damage: 2, accuracy: 2, evasion: 1, armor: 0, speed: 95 },
  role: 'caster',
  abilities: ['ability.m_tarn_bile'],
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.queasy', turns: 4, to: 'other' }] }] },
  danger: { min: 6, peak: 8, max: 12 },
  weight: 5,
  threat: 6,
});

export const MONSTER_GLOOMCHANTER = defineMonster({
  id: 'monster.gloomchanter',
  family: 'family.delvers',
  name: 'Gloomchanter',
  description:
    'A cowl-headed subterranean singer wrapped in damp mineral-stained rags. Keeping behind bigger brutes, it knits ' +
    'their torn flesh with deep-mine moss-salves and drums them into a fury.',
  hint: 'A low, resonant hum echoing behind a warband, steadying wounded brutes.',
  tags: ['small_folk'],
  glyph: { ch: 'H', color: '#c298d9' },
  stats: { hp: 12, damage: 2, accuracy: 1, evasion: 2, armor: 1, speed: 100, mp: 8 },
  role: 'support',
  abilities: ['ability.m_mine_salve', 'ability.m_mine_drum'],
  danger: { min: 6, peak: 8, max: 12 },
  weight: 4,
  threat: 6,
  sharesTile: true,
});

export const MONSTER_CAVERN_BRUTE = defineMonster({
  id: 'monster.cavern_brute',
  family: 'family.giants',
  name: 'Cavern brute',
  description:
    'A heavy-shouldered hulk that lives in the deepest halls, slow to move and slow to fall, and its blows land like dropped stone.',
  hint: 'Slow, deliberate footsteps in the deep halls that shake dust from the vaulting.',
  tags: ['giant'],
  glyph: { ch: 'B', color: '#c7714f' },
  stats: { hp: 16, damage: 3, accuracy: 2, evasion: 0, armor: 1, speed: 85 },
  role: 'brute',
  danger: { min: 7, peak: 9, max: 99 },
  weight: 4,
  threat: 6,
});

export const MONSTER_SABLEWING_SWARM = defineMonster({
  id: 'monster.sablewing_swarm',
  family: 'family.vermin',
  name: 'Sablewing swarm',
  description:
    'A churning cloud of razor-beaked cave midges whose bites carry a slow-burning sting. They pour around ' +
    'frontline shields to surround any exposed flank.',
  hint: 'A dark, whistling ribbon of needle-beaks threading the deepest vaults.',
  tags: ['swarm'],
  glyph: { ch: 'w', color: '#d67c6b' },
  stats: { hp: 9, damage: 2, accuracy: 3, evasion: 3, armor: 0, speed: 120 },
  role: 'swarm',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.poisoned', turns: 3, to: 'other' }] }] },
  danger: { min: 7, peak: 10, max: 15 },
  weight: 4,
  threat: 7,
  sharesTile: true,
});

export const MONSTER_BASALT_GIANT = defineMonster({
  id: 'monster.basalt_giant',
  family: 'family.giants',
  name: 'Basalt giant',
  description:
    'A towering slab-muscled colossus of living grey rock veined with warm mineral sap. Slow to turn but terrible ' +
    'to trade blows with, its cracked hide knits itself closed breath by breath.',
  hint: 'Grinding stone joints and the smell of wet slate, mending cracks as fast as steel opens them.',
  tags: ['giant'],
  glyph: { ch: 'J', color: '#9c7863' },
  stats: { hp: 23, damage: 3, accuracy: 3, evasion: 0, armor: 2, speed: 85 },
  role: 'brute',
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'heal', amount: 1 }] }] },
  danger: { min: 8, peak: 10, max: 16 },
  weight: 4,
  threat: 10,
  leavesCorpse: false,
});

export const MONSTER_GRAVE_CANTOR = defineMonster({
  id: 'monster.grave_cantor',
  family: 'family.restless_dead',
  name: 'Grave cantor',
  description:
    'A tall, shrouded cantor from the deepest ossuary cuts whose silent bell-notes knit shattered bone and whip ' +
    'nearby horrors into unnatural speed.',
  hint: 'A cold, voiceless bell-toll behind the abyssal ranks that quickens every dead hand.',
  tags: ['undead'],
  glyph: { ch: 'V', color: '#d4a3d9' },
  stats: { hp: 16, damage: 2, accuracy: 2, evasion: 2, armor: 1, speed: 100, mp: 10 },
  role: 'support',
  abilities: ['ability.m_bone_knit', 'ability.m_quicken'],
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 40 }] },
  danger: { min: 8, peak: 10, max: 16 },
  weight: 3,
  threat: 9,
});

export const MONSTER_SHROUDWEAVER = defineMonster({
  id: 'monster.shroudweaver',
  family: 'family.restless_dead',
  name: 'Shroudweaver',
  description:
    'A tattered, floating remnant wrapped in luminous burial-mist. It drifts back from steel and holds its ' +
    'distance while it casts threads of grave-chill that numb an adventurer’s limbs and slow them to a crawl.',
  hint: 'Pale silver threads hanging in the deepest dark, and a cold that creeps into the legs.',
  tags: ['undead'],
  glyph: { ch: 'W', color: '#8f9de0' },
  stats: { hp: 17, damage: 3, accuracy: 3, evasion: 2, armor: 0, speed: 100, mp: 6 },
  role: 'caster',
  abilities: ['ability.m_grave_chill'],
  bundle: {
    modifiers: [{ stat: 'statusResist', op: 'add', value: 40 }],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.dazzled', turns: 4, to: 'other' }] }],
  },
  danger: { min: 10, peak: 11, max: 18 },
  weight: 4,
  threat: 10,
});
