/**
 * The town-tree Omens (ETH-186, ETH-163), each unlocked by a town node: Stalker's Ledger and Deep
 * Surge in the Guild Hall, Cursed Hoards and Armed Warbands in the Smithy, and Teeming Dark and Unquiet Halls
 * (ETH-129) in the Library (`town/guildHall.ts`, `town/smithy.ts`, `town/library.ts`). ETH-067 adds Gloom (Library)
 * and Dry Wells (Guild Hall), and Thriving Dark and Short Leash, which no node sells: winning a run
 * with Omens worth +30% or more opens them (`unlock`).
 *
 * Every rank switches on one named flag, `omen.<name>.<rank>`, and the sim reads the highest one
 * (`src/sim/stats/omenEffects.ts` holds the numbers per rank). Gloom is the exception: it is a plain
 * stat bundle. The text here must say what the
 * numbers there do. `reward` is the total reward bonus at that rank, not an increment, and every
 * number is a starting shape for the pacing work (ETH-161, ETH-165).
 */
import { defineOmen } from './omens';

/** The flag a rank of an Omen sets: `omenRankFlag('omen.deep_surge', 2)` is `omen.deep_surge.2`. */
export function omenRankFlag(id: string, rank: number): string {
  return `${id}.${rank}`;
}

export const OMEN_STALKERS_LEDGER = defineOmen({
  id: 'omen.stalkers_ledger',
  name: "Stalker's Ledger",
  description:
    'Something in the dungeon keeps a tally of who has come down. Stronger variants (Venomous, Swift and the rest) turn up ' +
    'on shallower floors and more often, and more creatures from deeper down wander up. Few of either carry anything worth taking.',
  hint: 'A ledger of names, kept by a hand that is not yours.',
  tags: ['monsters', 'spawns'],
  ranks: [
    {
      reward: 0.1,
      text: 'Variant and wandering deep monsters draw as if 1 floor deeper (wanderers 8 points likelier), and either carries a find 10% of the time.',
      flags: [omenRankFlag('omen.stalkers_ledger', 1)],
    },
    {
      reward: 0.2,
      text: 'Variant and wandering deep monsters draw as if 2 floors deeper (wanderers 20 points likelier), and either carries a find 10% of the time.',
      flags: [omenRankFlag('omen.stalkers_ledger', 2)],
    },
    {
      reward: 0.3,
      text: 'Variant and wandering deep monsters draw as if 2 floors deeper (wanderers 30 points likelier), and either carries a find 10% of the time.',
      flags: [omenRankFlag('omen.stalkers_ledger', 3)],
    },
  ],
});

export const OMEN_DEEP_SURGE = defineOmen({
  id: 'omen.deep_surge',
  name: 'Deep Surge',
  description:
    'When the contracts are done and the party turns for the surface, the dungeon answers harder. The surge that fills each ' +
    'floor on the way up is larger, has more variants and sends more hunting patrols, and the pursuers carry spoils.',
  hint: 'The way out is not the way you came.',
  tags: ['monsters', 'return'],
  ranks: [
    {
      reward: 0.1,
      text: 'The return-trip surge is a quarter larger, rolls variants 10 points more often, sends 1 more hunting patrol, and each pursuer carries a find 30% of the time.',
      flags: [omenRankFlag('omen.deep_surge', 1)],
    },
    {
      reward: 0.2,
      text: 'The return-trip surge is half again as large, rolls variants 20 points more often, sends 2 more hunting patrols, and each pursuer carries a find half the time.',
      flags: [omenRankFlag('omen.deep_surge', 2)],
    },
    {
      reward: 0.3,
      text: 'The return-trip surge is twice as large, rolls variants 30 points more often, sends 3 more hunting patrols, and each pursuer carries a find 70% of the time.',
      flags: [omenRankFlag('omen.deep_surge', 3)],
    },
  ],
});

export const OMEN_CURSED_HOARDS = defineOmen({
  id: 'omen.cursed_hoards',
  name: 'Cursed Hoards',
  description:
    'The dungeon’s hoards are thinner and fouler. Each floor holds fewer items, and more of the gear and the draughts and ' +
    'scrolls left on them is cursed. Nothing says which is which until it is identified.',
  hint: 'Treasure that wants to be found.',
  tags: ['loot', 'curses'],
  ranks: [
    {
      reward: 0.1,
      scope: 'all',
      text: 'Each floor holds 1 fewer item, and floor gear is cursed 35 points more often (potions and scrolls 15 points).',
      flags: [omenRankFlag('omen.cursed_hoards', 1)],
    },
    {
      reward: 0.2,
      scope: 'all',
      text: 'Each floor holds 2 fewer items, and floor gear is cursed 40 points more often (potions and scrolls 20 points).',
      flags: [omenRankFlag('omen.cursed_hoards', 2)],
    },
    {
      reward: 0.3,
      scope: 'all',
      text: 'Each floor holds 3 fewer items, and floor gear is cursed 50 points more often (potions and scrolls 25 points).',
      flags: [omenRankFlag('omen.cursed_hoards', 3)],
    },
  ],
});

export const OMEN_ARMED_WARBANDS = defineOmen({
  id: 'omen.armed_warbands',
  name: 'Armed Warbands',
  description:
    'The dungeon’s tougher creatures have taken up arms. Some spawn armored and hitting harder, carrying a weapon or ' +
    'armor they drop where they fall. The gear is as unidentified as anything else on the floor.',
  hint: 'Things down there have taken to wearing what they killed.',
  tags: ['monsters', 'loot'],
  ranks: [
    {
      reward: 0.12,
      text: '20% of the tougher monsters (threat 3 or more) are Armed: 1 more damage, and a plain weapon or armor piece dropped when slain.',
      flags: [omenRankFlag('omen.armed_warbands', 1)],
    },
    {
      reward: 0.24,
      text: '35% of the tougher monsters (threat 3 or more) are Armed: 1 more damage, and a plain weapon or armor piece dropped when slain.',
      flags: [omenRankFlag('omen.armed_warbands', 2)],
    },
    {
      reward: 0.36,
      text: '55% of the tougher monsters (threat 3 or more) are Armed: 1 more damage, and a plain weapon or armor piece dropped when slain.',
      flags: [omenRankFlag('omen.armed_warbands', 3)],
    },
  ],
});

export const OMEN_TEEMING_DARK = defineOmen({
  id: 'omen.teeming_dark',
  name: 'Teeming Dark',
  description:
    'The dungeon is crowded wall to wall. Rooms hold thicker warbands and more patrols prowl the corridors on every floor.',
  hint: 'Footsteps echoing from every corridor at once.',
  tags: ['monsters', 'spawns'],
  ranks: [
    {
      reward: 0.1,
      text: 'Room encounters carry 25% more threat and each floor gets 1 more corridor patrol.',
      flags: [omenRankFlag('omen.teeming_dark', 1)],
    },
    {
      reward: 0.2,
      text: 'Room encounters carry 50% more threat and each floor gets 2 more corridor patrols.',
      flags: [omenRankFlag('omen.teeming_dark', 2)],
    },
    {
      reward: 0.3,
      text: 'Room encounters carry 75% more threat and each floor gets 3 more corridor patrols.',
      flags: [omenRankFlag('omen.teeming_dark', 3)],
    },
  ],
});

const unquietRank = (rank: number, reward: number, arrivals: string) => ({
  reward,
  scope: 'all' as const,
  text: `${arrivals} When someone returns to a floor left empty for 50 turns or more, new creatures have moved in.`,
  flags: [omenRankFlag('omen.unquiet_halls', rank)],
});

export const OMEN_UNQUIET_HALLS = defineOmen({
  id: 'omen.unquiet_halls',
  name: 'Unquiet Halls',
  description:
    'Nothing stays cleared. New creatures arrive out of sight while the party is on a floor, one at a time on shallow floors ' +
    'and two or three together deeper down. New creatures move into floors left behind, on the way out too. They pay XP and Trophies like any other.',
  hint: 'A swept hall, and fresh tracks across it.',
  tags: ['floors', 'monsters', 'spawns'],
  ranks: [
    unquietRank(1, 0.1, '1 group arrives after 200 turns on a floor.'),
    unquietRank(2, 0.2, 'Up to 2 groups arrive on a floor, one every 150 turns.'),
    unquietRank(3, 0.3, 'Up to 3 groups arrive on a floor, one every 100 turns.'),
  ],
});

/** The Omen reward bonus a won run needs to open the Omens no node sells. */
export const OMEN_WIN_UNLOCK_BONUS = 0.3;

const gloomRank = (reward: number, tiles: number) => ({
  reward,
  scope: 'party' as const,
  text: `Every adventurer sees ${tiles} ${tiles === 1 ? 'tile' : 'tiles'} less far (8 is usual). Monsters see as far as ever.`,
  bundle: { modifiers: [{ stat: 'sight' as const, op: 'add' as const, value: -tiles }] },
});

export const OMEN_GLOOM = defineOmen({
  id: 'omen.gloom',
  name: 'Gloom',
  description:
    'The dark presses closer to the lanterns. The party sees less far, so a monster can see an adventurer before it is seen.',
  hint: 'A dark that the lanterns do not push back.',
  tags: ['party', 'sight'],
  ranks: [gloomRank(0.1, 1), gloomRank(0.2, 2), gloomRank(0.3, 3)],
});

export const OMEN_THRIVING_DARK = defineOmen({
  id: 'omen.thriving_dark',
  name: 'Thriving Dark',
  description:
    'The dungeon mends what lives in it. Every monster heals as the turns pass, the mightiest included. A burning monster does not heal.',
  hint: 'Wounds that close while you watch.',
  tags: ['monsters', 'healing'],
  unlock: { kind: 'winWithOmens', bonus: OMEN_WIN_UNLOCK_BONUS },
  ranks: [
    {
      reward: 0.1,
      text: 'Every monster heals 4% of its maximum HP (rounded down, at least 1) every 6 turns, unless it is burning.',
      flags: [omenRankFlag('omen.thriving_dark', 1)],
    },
    {
      reward: 0.2,
      text: 'Every monster heals 4% of its maximum HP (rounded down, at least 1) every 4 turns, unless it is burning.',
      flags: [omenRankFlag('omen.thriving_dark', 2)],
    },
    {
      reward: 0.3,
      text: 'Every monster heals 4% of its maximum HP (rounded down, at least 1) every 3 turns, unless it is burning.',
      flags: [omenRankFlag('omen.thriving_dark', 3)],
    },
  ],
});

export const OMEN_DRY_WELLS = defineOmen({
  id: 'omen.dry_wells',
  name: 'Dry Wells',
  description: 'The springs below are failing. Floors hold fewer fountains for the party to drink from.',
  hint: 'Stone basins, and dust in them.',
  tags: ['floors', 'fountains'],
  ranks: [
    { reward: 0.05, scope: 'all', text: 'No floor has more than 1 fountain.', flags: [omenRankFlag('omen.dry_wells', 1)] },
    { reward: 0.1, scope: 'all', text: 'No floor has any fountains.', flags: [omenRankFlag('omen.dry_wells', 2)] },
  ],
});

export const OMEN_RAVENOUS = defineOmen({
  id: 'omen.ravenous',
  name: 'Ravenous',
  description:
    'The dungeon takes the good out of food. Meals give less, though nobody ever needs one. ' +
    'Potions, fountains and healing from the party’s own skills are untouched, and the party waits until less of a meal is left before eating again.',
  hint: 'A full plate that does not fill.',
  tags: ['food'],
  ranks: [
    {
      reward: 0.05,
      scope: 'all',
      text:
        'Food lasts and heals half as much. Meal buffs last 30 turns instead of 60. A field ration regenerates for 5 turns instead of 10, ' +
        'a honey cake for 4 instead of 8, and a trail biscuit heals 1 HP instead of 2.',
      flags: [omenRankFlag('omen.ravenous', 1)],
    },
    {
      reward: 0.1,
      scope: 'all',
      text:
        'Food lasts and heals a quarter as much, and no meal is double strength. Meal buffs last 15 turns. A field ration regenerates ' +
        'for 3 turns, a honey cake for 2 at 1 HP a turn, a trail biscuit heals 1 HP, and a hunter’s feast gives +1 damage instead of +2.',
      flags: [omenRankFlag('omen.ravenous', 2)],
    },
  ],
});

const leashText = (limit: number, every: number) =>
  `Each visit to a floor lasts ${limit} turns, more on a larger floor. Then a hunting pack comes, and another every ${every} turns. ` +
  'Hunters carry nothing and pay no XP or Trophies.';

export const OMEN_SHORT_LEASH = defineOmen({
  id: 'omen.short_leash',
  name: 'Short Leash',
  description:
    'The dungeon does not let visitors linger. Each floor has a time limit, counted afresh every time the party returns to it. ' +
    'The log warns 50 turns ahead. When the time is up, hunters arrive out of sight and track the party until it moves on, ' +
    'and, unless it is on the bottom floor or already on its way out, the party heads for the stairs down, even with a contract on that floor unfinished.',
  hint: 'Somewhere a glass has been turned over.',
  tags: ['floors', 'monsters'],
  unlock: { kind: 'winWithOmens', bonus: OMEN_WIN_UNLOCK_BONUS },
  ranks: [
    { reward: 0.1, scope: 'all', text: leashText(500, 100), flags: [omenRankFlag('omen.short_leash', 1)] },
    { reward: 0.2, scope: 'all', text: leashText(400, 80), flags: [omenRankFlag('omen.short_leash', 2)] },
    { reward: 0.3, scope: 'all', text: leashText(300, 60), flags: [omenRankFlag('omen.short_leash', 3)] },
  ],
});
