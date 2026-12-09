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
  stats: { hp: 70, damage: 5, accuracy: 3, evasion: 0, armor: 5, speed: 70 },
  role: 'brute',
  danger: { min: 8, peak: 10, max: 14 },
  weight: 1,
  threat: 20,
  handPlaced: true,
  unique: true,
  codexTiers: UNIQUE_KILL_TIERS,
});
