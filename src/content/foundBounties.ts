/**
 * The bounties found in the dungeon (ETH-030): what the givers of `bountyGivers.ts` ask. They are never
 * on the board. Every stratum a giver can stand in has two kill bounties for creatures common on its
 * floors, so a captive can send the party after its captors wherever it is found (none reaches the
 * Hollow Court). Pay stays below the board's because the requests are smaller.
 */
import { BOUNTY_GIVER_IDS, ENCOUNTER_LAST_LETTER, ENCOUNTER_LEANING_SHRINE } from './bountyGivers';
import { defineBounty } from './bounties';
import type { BountyDef } from './bounties';

const HINT = 'Something in the dungeon may ask this of you.';

const DELVE = { dungeon: 'dungeon.old_delve', kill: { trophies: 10 }, other: { renown: 15 }, key: 'delve' } as const;
const FOLD = { dungeon: 'dungeon.underfold', kill: { trophies: 35 }, other: { renown: 75 }, key: 'fold' } as const;

/** One kill: its id's last part, the name, the monster's id and plural, and how many. */
type Kill = readonly [slug: string, name: string, monster: string, plural: string, count: number];

/** A stratum's two kill bounties, which any giver may hand out there. */
function kills(at: typeof DELVE | typeof FOLD, stratum: string, specs: readonly [Kill, Kill]): void {
  for (const [slug, name, victimDef, plural, count] of specs) {
    defineBounty({
      id: `bounty.found_${slug}`,
      name,
      description: `Kill ${count} ${plural}, asked of the party in the dungeon.`,
      hint: HINT,
      tags: ['bounty'],
      dungeon: at.dungeon,
      objective: { kind: 'count', event: 'killed', match: { victimDef: `monster.${victimDef}`, byParty: true }, count },
      reward: at.kill,
      found: { encounters: BOUNTY_GIVER_IDS, strata: [`stratum.${stratum}`] },
    });
  }
}

kills(DELVE, 'upper_workings', [
  ['mosslings', 'Green hands', 'mossling', 'Mosslings', 6],
  ['spore_puffs', 'Clear the air', 'spore_puff', 'Spore puffs', 4],
]);
kills(DELVE, 'middle_workings', [
  ['pickmen', 'Picks in the dark', 'delver_pickman', 'Delver pickmen', 5],
  ['slate_hounds', 'Run down', 'slate_hound', 'Slate hounds', 4],
]);
kills(DELVE, 'chandlery', [
  ['tapers', 'Snuffed out', 'taper', 'Tapers', 6],
  ['tallowmen', 'Rendered', 'tallowman', 'Tallowmen', 4],
]);
kills(DELVE, 'lower_workings', [
  ['choirs', 'Silence the singing', 'rattling_choir', 'Rattling choirs', 5],
  ['brutes', 'Heavy debts', 'cavern_brute', 'Cavern brutes', 4],
]);
kills(FOLD, 'mycelial_warren', [
  ['threadlurkers', 'Cut down from the silk', 'threadlurker', 'Threadlurkers', 5],
  ['ashmites', 'Eaten alive', 'ashmite_swarm', 'Ashmite swarms', 5],
]);
kills(FOLD, 'drowned_cisterns', [
  ['snappers', 'Jaws in the shallows', 'basin_snapper', 'Basin snappers', 5],
  ['sablewings', 'Black wings', 'sablewing_swarm', 'Sablewing swarms', 5],
]);
kills(FOLD, 'ash_kilns', [
  ['kiln_brutes', 'Broken at the kilns', 'cavern_brute', 'Cavern brutes', 6],
  ['kiln_stokers', 'Fed to the fire', 'kiln_stoker', 'Kiln-stokers', 6],
]);
kills(FOLD, 'rime_larders', [
  ['curing_hounds', 'The larder’s dogs', 'curing_hound', 'Curing hounds', 6],
  ['brinewives', 'Salted away', 'brinewife', 'Brinewives', 5],
]);
kills(FOLD, 'salt_catacombs', [
  ['sextons', 'Buried too soon', 'grave_sexton', 'Grave-sextons', 6],
  ['husks', 'Lay them down', 'cured_husk', 'Cured husks', 6],
]);
kills(FOLD, 'petrified_grove', [
  ['thornsowers', 'Thorns in the flesh', 'thornsower', 'Thornsowers', 6],
  ['barkreavers', 'Split bark', 'barkreaver', 'Barkreavers', 5],
]);
kills(FOLD, 'pale_orchard', [
  ['drovers', 'Herded like fruit', 'orchard_drover', 'Orchard drovers', 5],
  ['silkbinders', 'Wrapped and hung', 'silkbinder', 'Silkbinders', 5],
]);
kills(FOLD, 'black_fathoms', [
  ['needlefins', 'Picked to the bone', 'needlefin_school', 'Needlefin schools', 6],
  ['gulpers', 'Swallowed whole', 'trench_gulper', 'Trench-gulpers', 6],
]);

/** What else the shrine and the letter ask, once for each dungeon. */
for (const at of [DELVE, FOLD]) {
  const other = (slug: string, encounter: string, name: string, description: string, objective: BountyDef['objective']): void => {
    defineBounty({
      id: `bounty.found_${at.key}_${slug}`,
      name,
      description,
      hint: HINT,
      tags: ['bounty'],
      dungeon: at.dungeon,
      objective,
      reward: at.other,
      found: { encounters: [encounter] },
    });
  };
  const deep = at === FOLD;
  other('gold', ENCOUNTER_LAST_LETTER.id, deep ? 'Coins for the lost' : 'A letter for the purse', 'Collect gold on 2 different floors after taking this request.', {
    kind: 'count', event: 'goldPickedUp', match: { bountyGold: true }, distinct: 'floor', count: 2,
  });
  defineBounty({
    id: `bounty.found_${at.key}_elite`,
    name: deep ? 'A deep threat' : 'A threat to the shrine',
    description: 'Defeat a non-boss elite: a monster with an elite template.',
    hint: HINT,
    tags: ['bounty'],
    dungeon: at.dungeon,
    objective: { kind: 'count', event: 'killed', match: { byParty: true, bountyElite: true }, count: 1 },
    reward: at.kill,
    found: { encounters: [ENCOUNTER_LEANING_SHRINE.id] },
  });
  other('water', ENCOUNTER_LEANING_SHRINE.id, deep ? 'A cold mouthful' : 'A mouthful for the stone', 'Drink from one more fountain: one the party hasn’t drunk from yet.', {
    kind: 'count',
    event: 'encounterUsed',
    match: { encounter: 'encounter.fountain' },
    distinct: 'feature',
    count: 1,
  });
  other('snares', ENCOUNTER_LEANING_SHRINE.id, deep ? 'Lay bare the deep snares' : 'Lay the snares bare', 'Find 2 hidden traps. One that catches somebody unnoticed doesn’t count.', {
    kind: 'count',
    event: 'trapFound',
    count: 2,
  });
  other('letter', ENCOUNTER_LAST_LETTER.id, deep ? 'Further than they got' : 'The undelivered word', 'Carry the letter 3 new floors deeper.', {
    kind: 'count',
    event: 'floorEntered',
    match: { firstVisit: true },
    distinct: 'floor',
    count: 3,
  });
}
