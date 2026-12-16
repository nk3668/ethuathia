/**
 * The Drowned Cisterns' monsters (ETH-137): two Bogkin. The Sluice-eel is the pure-speed swimmer (no status: the
 * Silt lamprey is the bleeder) and the Basin snapper a plain heavy hitter that waits in the shallows and wades like
 * any walker. Design: docs/design/m55-deep.html.
 */
import { defineMonster } from './monsters';

export const MONSTER_SLUICE_EEL = defineMonster({
  id: 'monster.sluice_eel',
  family: 'family.bogkin',
  name: 'Sluice-eel',
  description:
    'A lean, slate-backed eel that lives in the cistern channels. It swims, so water never slows it: it bites, slips ' +
    'out of reach and bites again. On dry land it is only a quick, ordinary biter.',
  hint: 'A ripple against the current, a bite, and a ripple away. Fast in water, ordinary on land.',
  tags: ['beast', 'swimmer'],
  glyph: { ch: 'e', color: '#5fa8c9' },
  stats: { hp: 8, damage: 2, accuracy: 1, evasion: 2, armor: 0, speed: 120 },
  role: 'skirmisher',
  danger: { min: 4, peak: 5, max: 9 },
  weight: 5,
  threat: 4,
});

export const MONSTER_BASIN_SNAPPER = defineMonster({
  id: 'monster.basin_snapper',
  family: 'family.bogkin',
  name: 'Basin snapper',
  description:
    'A broad, plated turtle-thing that sits in the shallows with its beak open and waits for a wader. It is no ' +
    'swimmer and no sprinter, and it has no tricks, but two bites fell a fresh adventurer.',
  hint: 'It waits in the shallows with its jaw open. Two bites fell a fresh adventurer.',
  tags: ['beast'],
  glyph: { ch: 'u', color: '#7d8f4a' },
  stats: { hp: 15, damage: 4, accuracy: 2, evasion: 0, armor: 1, speed: 90 },
  role: 'brute',
  danger: { min: 5, peak: 6, max: 10 },
  weight: 4,
  threat: 6,
});
