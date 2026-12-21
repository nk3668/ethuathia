/**
 * The three stratum mini-bosses (ETH-041): named uniques that guard the stairs down on the last
 * floor of their stratum, each leading monsters its stratum already has (`StratumDef.miniBoss`
 * names the guard). They follow the M5 variety rule (docs/design/m5-foes.html): one heals, two have
 * no ability at all and hit hard or take a beating. Stats are provisional and tuned in ETH-166
 * (docs/DIFFICULTY_PHILOSOPHY.md §8.1 gives the band benchmarks they are a few times over).
 *
 * A unique is `handPlaced` and `unique`: no spawn pool, respawn wave or surge ever draws it.
 */
import { defineMonster, UNIQUE_KILL_TIERS } from './monsters';

/**
 * Ethan (ETH-109): an extremely rare lost adventurer with a big name and 2 HP, who always drops
 * Ethan's Apology. He is just weak: no flee or surrender rules, the plain brute walk-and-swing.
 */
export const MONSTER_ETHAN = defineMonster({
  id: 'monster.ethan',
  family: 'family.delvers',
  name: 'Ethan',
  description:
    'A lost adventurer in borrowed armor who followed a rumor a long way down and has regretted it since. He ' +
    'will fight you, because that is what is expected, but he would clearly rather not, and he will hand over the ' +
    'holy sword he came for the moment it is asked.',
  hint: 'A very polite voice somewhere in the Delve, apologizing.',
  tags: ['small_folk'],
  glyph: { ch: 'E', color: '#f1e9c8', bold: true },
  stats: { hp: 2, damage: 0, accuracy: 0, evasion: 0, armor: 0, speed: 90 },
  role: 'brute',
  danger: { min: 1, max: 99 },
  weight: 1,
  threat: 2,
  handPlaced: true,
  unique: true,
  rare: { chance: 0.02, depth: { min: 2 }, drop: 'artifact.ethans_apology' },
  sighting: ', who looks as though he would rather not fight.',
  deathNote: ', still apologizing',
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_GRAN_HOLLOWMOSS = defineMonster({
  id: 'monster.gran_hollowmoss',
  family: 'family.mossfolk',
  name: 'Gran Hollowmoss',
  description:
    'The oldest of the moss tenders, grown huge and slow in the dark, with a beard that trails across the floor ' +
    'behind her. She has raised a whole court of mosslings and keeps every one of them on its feet, so the court is ' +
    'easy to cut down and does not stay down while she can still croak. Silence her first.',
  hint: 'A slow, hoarse croak from the far end of the workings, and a crowd of small bearded folk that will not stay down.',
  tags: ['small_folk'],
  glyph: { ch: 'G', color: '#b6dd6e' },
  stats: { hp: 30, damage: 2, accuracy: 2, evasion: 0, armor: 1, speed: 70, mp: 18 },
  role: 'support',
  abilities: ['ability.m_moss_pack', 'ability.m_moss_croak'],
  danger: { min: 3, peak: 4, max: 8 },
  weight: 1,
  threat: 9,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_FOREMAN_DUNMARROW = defineMonster({
  id: 'monster.foreman_dunmarrow',
  family: 'family.delvers',
  name: 'Foreman Dunmarrow',
  description:
    'The last shift-boss of the old mine, still holding the final order he was given: nobody leaves the stair. He ' +
    'has no tricks and no spell, only a maul and the arm to swing it, and a warband that drums him on. Pull his crew ' +
    'away from him, or do not stand next to him for long.',
  hint: 'A slow drumbeat in the dark and a foreman’s bark: back to your shift.',
  tags: ['small_folk'],
  glyph: { ch: 'D', color: '#e0a14e' },
  stats: { hp: 36, damage: 6, accuracy: 3, evasion: 1, armor: 2, speed: 100 },
  role: 'brute',
  danger: { min: 5, peak: 7, max: 11 },
  weight: 1,
  threat: 14,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_VIGIL_KEEPER = defineMonster({
  id: 'monster.vigil_keeper',
  family: 'family.restless_dead',
  name: 'The Vigil-Keeper',
  description:
    'A huge armored warden, dead for longer than the mine has been, who is still sworn to something below the hall ' +
    'and will not step aside. It is slow and it is very hard to hurt, and its lectors keep a ward on it. Break the ' +
    'lectors first, then outlast it.',
  hint: 'A single slow tread in the sealed hall, and a chant that rises whenever it is struck.',
  tags: ['undead'],
  glyph: { ch: 'K', color: '#9aa3c7' },
  stats: { hp: 70, damage: 5, accuracy: 3, evasion: 0, armor: 8, speed: 70 },
  role: 'brute',
  danger: { min: 8, peak: 10, max: 14 },
  weight: 1,
  threat: 20,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_OLD_IRONBOLE = defineMonster({
  id: 'monster.old_ironbole',
  family: 'family.rootkin',
  name: 'Old Ironbole',
  description:
    'A huge tree-father of petrified heartwood, who has stood in the Grove since before the stone came. He has no spell. ' +
    'Sap mends his wounds every turn, 6 HP at a time, until something sets him burning; fire stops the regrowth. Bring fire, ' +
    'or be outlasted.',
  hint: 'A groan of old wood, and a faint sweet smell of sap seeping into the cracks.',
  tags: ['giant'],
  glyph: { ch: 'Y', color: '#c9b07a' },
  stats: { hp: 200, damage: 21, accuracy: 7, evasion: 0, armor: 7, speed: 85 },
  role: 'brute',
  bundle: { triggers: [{ on: 'trigger.turn_start', unlessStatus: ['status.burning'], effects: [{ kind: 'heal', amount: 6 }] }] },
  danger: { min: 18, peak: 19, max: 22 },
  weight: 1,
  threat: 28,
  handPlaced: true,
  unique: true,
  boss: true,
  leavesCorpse: false,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_TIDEMARSHAL = defineMonster({
  id: 'monster.tidemarshal',
  family: 'family.tidewrights',
  name: 'The Tidemarshal',
  description:
    'A huge harpooner who keeps the lake for the Tidewrights and has fished it longer than anyone has counted. He has no ' +
    'spell, only a pole that lands like a falling beam, and his psalmists keep the party scattered and frightened. ' +
    'Silence the psalmists, and the Marshal loses the fleeing members he would have picked off.',
  hint: 'A pole as long as a mast, a steady wake and a chant behind him.',
  tags: ['small_folk', 'swimmer'],
  glyph: { ch: 'Ψ', color: '#e0c98a' },
  stats: { hp: 230, damage: 28, accuracy: 9, evasion: 1, armor: 7, speed: 105 },
  role: 'brute',
  danger: { min: 22, peak: 23, max: 25 },
  weight: 1,
  threat: 30,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_RELIQUARIAN = defineMonster({
  id: 'monster.reliquarian',
  family: 'family.sextons',
  name: 'The Reliquarian',
  description:
    'The head keeper of the catacombs, who tends a rack of relics he will not leave. He rubs brine into the wounds of ' +
    'whoever comes near, and his thurifers fill the aisle with smoke. A party that lives on its healer will not last ' +
    'here: pull him out of the smoke, and do not count on being mended.',
  hint: 'A heavy censer chain, a grey veil of smoke and a voice reciting the names of relics.',
  tags: ['small_folk'],
  glyph: { ch: 'Z', color: '#f0e6c8' },
  stats: { hp: 140, damage: 17, accuracy: 7, evasion: 0, armor: 5, speed: 100, mp: 10 },
  role: 'caster',
  // Salting first, then he stands and fights in the smoke instead of backing away like a lesser caster.
  rules: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hex_foe' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' } },
    { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
  ],
  abilities: ['ability.m_salting'],
  danger: { min: 15, peak: 16, max: 19 },
  weight: 1,
  threat: 24,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_ELDER_BRIGHTCAP = defineMonster({
  id: 'monster.elder_brightcap',
  family: 'family.fungi',
  name: 'The Elder Brightcap',
  description:
    'The warren’s oldest fruiting body, vast and slow, wreathed in a cloud of drowsing spores that settles on anyone who ' +
    'strikes it from an adjacent tile. It has no spell, only weight and a thick hide, and a crowd of puffs and dustcaps keeps its ' +
    'cloud thick. Do not trade blows in the cloud: burn down the puffs, and use ranged damage on the cap.',
  hint: 'A warm yellow glow at the end of the warren, and a drowsy haze that gets heavier the closer you stand.',
  tags: ['fungus'],
  // A capital omega, not the Lantern cap's F that stands beside it on the same floor: the shape tells them apart (ETH-138).
  glyph: { ch: 'Ω', color: '#f4e6a0' },
  stats: { hp: 48, damage: 5, accuracy: 3, evasion: 0, armor: 3, speed: 70 },
  role: 'brute',
  bundle: {
    triggers: [{ on: 'trigger.struck', adjacentOnly: true, effects: [{ kind: 'applyStatus', status: 'status.drowsy', turns: 3, to: 'other' }] }],
  },
  danger: { min: 6, peak: 7, max: 11 },
  weight: 1,
  threat: 10,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_SUMP_MATRON = defineMonster({
  id: 'monster.sump_matron',
  family: 'family.bogkin',
  name: 'The Sump Matron',
  description:
    'An immense old bogkin who has ruled the cisterns since the water rose, and the tide answers her. Her Flood-burst ' +
    'heaves a wall of black water over everyone near her target, then needs a long while to gather again. Break line ' +
    'of sight so it cannot land, then close on her while it recharges.',
  hint: 'A deep, wet croak that the whole cistern answers, and the black water drawing back.',
  tags: ['beast'],
  // A lowercase tau, not the Tarn spitter's T in her own guard: the shape tells them apart, not the colour (ETH-137).
  glyph: { ch: 'τ', color: '#c9d86a' },
  stats: { hp: 62, damage: 7, accuracy: 3, evasion: 0, armor: 2, speed: 85, mp: 8 },
  role: 'caster',
  // The burst first, then she stands and fights in the shallows instead of backing away like a lesser caster.
  rules: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.blast_area' } },
    { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' } },
    { condition: { id: 'cond.always' }, action: { id: 'act.wander' } },
  ],
  abilities: ['ability.m_flood_burst'],
  danger: { min: 8, peak: 10, max: 14 },
  weight: 1,
  threat: 16,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_UNSWORN_CASTELLAN = defineMonster({
  id: 'monster.unsworn_castellan',
  family: 'family.sworn',
  name: 'The Unsworn Castellan',
  description:
    'The order’s last commander, sworn to stand at the relic and released from every other oath. He has no spell, only a great ' +
    'plated frame and a blow that lands like a dropped portcullis. His vow-keepers undo whatever the party puts on his guard, ' +
    'so break the keepers before any control effect is spent.',
  hint: 'A great plated shape standing at the relic, and a liturgy behind him.',
  tags: ['small_folk'],
  glyph: { ch: 'Π', color: '#e0d6b0' },
  stats: { hp: 340, damage: 36, accuracy: 10, evasion: 0, armor: 11, speed: 105 },
  role: 'brute',
  danger: { min: 26, peak: 27, max: 28 },
  weight: 1,
  threat: 38,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_KILNMASTER_ORSOLT = defineMonster({
  id: 'monster.kilnmaster_orsolt',
  family: 'family.delvers',
  name: 'Kilnmaster Orsolt',
  description:
    'A huge armored delver who runs the great kiln and has not left its side since the fires were lit. He has no spell, only ' +
    'a hammer that lands like a falling anvil. While any flue of his guard lives it feeds him: he is Stoked, hitting harder ' +
    'and acting a fifth more often. Kill the flues first, or face a faster, harder Orsolt.',
  hint: 'A great hammer, a wall of heat and a brass flue breathing behind him.',
  tags: ['small_folk'],
  glyph: { ch: 'D', color: '#e8c27a' },
  stats: { hp: 92, damage: 8, accuracy: 3, evasion: 0, armor: 4, speed: 85 },
  role: 'brute',
  bundle: {
    triggers: [
      {
        on: 'trigger.turn_start',
        whileGroupAlive: ['monster.cinder_flue'],
        effects: [{ kind: 'applyStatus', status: 'status.stoked', turns: 2, to: 'self' }],
      },
    ],
  },
  danger: { min: 12, peak: 13, max: 14 },
  weight: 1,
  threat: 26,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});
