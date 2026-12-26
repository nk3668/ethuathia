/**
 * Building quests (ETH-093, CLAUDE.md §4): the contract that opens each Town building. A building
 * quest is an ordinary contract with `opens` (`contracts.ts`), taken in a contract slot, paid like
 * any contract (in the building's own currency where it has one) and limited to one per run. The
 * building's `unlock` names it with an `objectiveDone` milestone (`exited: true`), so it counts
 * only when the party walks out with the objective done.
 *
 * Quests that open later buildings (the Temple, Cartographer and so on) come with those buildings.
 * Original names and text throughout.
 */
import { defineContract } from './contracts';
import { DUNGEON_UNDERFOLD } from './dungeons';
import { defineItem } from './items';

/** The anvil the Smithy's quest asks for. Placed only by that quest, never by loot. */
export const ITEM_GUILD_ANVIL = defineItem({
  id: 'item.guild_anvil',
  name: 'Guild anvil',
  description:
    'A squat black anvil, its face worn into a shallow dish by a century of hammers. The guild lost it on the ' +
    'third floor and has wanted it back ever since. It is far too heavy to carry well. ' +
    'It is never sold or thrown out to save weight, and it drops where its bearer falls.',
  hint: 'A squat black anvil lying on the third floor.',
  tags: ['relic', 'contract'],
  glyph: { ch: '&', color: '#8d99a6', bold: true },
  category: 'relic',
  weight: 15,
  value: 0,
});

/** The ore the Smithy's Tier II quest asks for (ETH-159). Placed only by that quest, never by loot. */
export const ITEM_STAR_IRON = defineItem({
  id: 'item.star_iron',
  name: 'Star-iron',
  description:
    'A fist-sized lump of dark metal that fell from the sky and was swallowed by the fifth floor. It rings like a bell ' +
    'when struck, and the smiths say nothing else will take the edge a deep-forged blade needs. ' +
    'It is never sold or thrown out to save weight, and it drops where its bearer falls.',
  hint: 'A dark, ringing lump of fallen metal on the fifth floor.',
  tags: ['relic', 'contract'],
  glyph: { ch: '&', color: '#9fb4d9', bold: true },
  category: 'relic',
  weight: 6,
  value: 0,
});

/** The Smithy's quest: bring the guild's lost anvil back from floor 3. Offered from the first run. */
export const CONTRACT_COLD_ANVIL = defineContract({
  id: 'contract.cold_anvil',
  name: 'The Cold Anvil',
  description:
    'The guild forge went cold the day its anvil was lost on the third floor. Find it, carry it, and walk back out of ' +
    'the dungeon with it, and the Smithy will open its doors. ' +
    'If its bearer falls, it drops there, and ' +
    'the contract is not complete until a living adventurer carries it again.',
  hint: 'A guild writ to bring a lost anvil back from the third floor and open the Smithy.',
  tags: ['contract', 'building'],
  objective: { kind: 'recover', item: ITEM_GUILD_ANVIL.id, depth: 3 },
  reward: { trophies: 100 },
  opens: 'building.smithy',
  offerAt: 0,
  openedText: 'you brought the anvil home',
});

/** The Smithy's Tier II quest (ETH-159): bring star-iron back from floor 5 and walk out. Opens rows 4 to 6 of its tree (ETH-170). */
export const CONTRACT_STAR_IRON = defineContract({
  id: 'contract.star_iron',
  name: 'Star-Iron',
  description:
    'The smiths want star-iron for their deeper work, and the only seam anyone has found lies on the fifth floor. ' +
    'Find it, carry it, and walk back out of the dungeon with it, and the Smithy will open its second tier. ' +
    'If its bearer falls, it drops there, and ' +
    'the contract is not complete until a living adventurer carries it again.',
  hint: 'A smith’s order to bring a lump of fallen metal back from the fifth floor.',
  tags: ['contract', 'building'],
  objective: { kind: 'recover', item: ITEM_STAR_IRON.id, depth: 5 },
  reward: { trophies: 250 },
  opens: { building: 'building.smithy', fromTier: 4 },
  openedText: 'you brought the star-iron home',
});

/**
 * The Guild Hall's Tier II quest (ETH-132): reach floor 6 and walk back out. Offered once 45% of the
 * hall's open upgrades are bought (under the usual tier quest share of half), and it opens the hall's rows 4 to 6.
 */
export const CONTRACT_LONG_MUSTER = defineContract({
  id: 'contract.long_muster',
  name: 'The Long Muster',
  description:
    'The guild keeps its best postings for companies that have proved they can go deep and come home. Reach the sixth ' +
    'floor, then walk back out of the dungeon, and the hall will open its senior desks. It does not matter what you carry.',
  hint: 'A guild muster call: reach the sixth floor and return, to open the hall\'s senior desks.',
  tags: ['contract', 'building'],
  objective: { kind: 'reach', depth: 6 },
  reward: { renown: 150 },
  // 6 whole nodes of Tier I's 13, as many as half was of 12 before Ravenous joined the tier (Nate, 2026-12-26).
  offerAt: 0.45,
  opens: { building: 'building.guild_hall', fromTier: 4 },
  openedText: 'you proved the company can go deep and come home',
});

/**
 * The Guild Hall's Tier III quest (ETH-210): reach floor 14 of the Underfold and walk back out. Floor 14 exists
 * in every roll of the Underfold (21 to 25 floors), which a quest in the Old Delve (9 to 12) could never match,
 * so it is offered only there (`dungeon`). Offered once half of the hall's open upgrades are bought; it opens rows 7 to 9.
 */
export const CONTRACT_FAR_MUSTER = defineContract({
  id: 'contract.far_muster',
  name: 'The Far Muster',
  description:
    'The hall’s last desks open only to companies that have walked the Underfold’s far halls and come back. Reach the ' +
    'fourteenth floor of the Underfold, then walk back out of the dungeon, and the hall will open its council rooms. ' +
    'It does not matter what you carry.',
  hint: 'A guild muster call: reach the fourteenth floor of the Underfold and return, to open the hall’s council rooms.',
  tags: ['contract', 'building'],
  objective: { kind: 'reach', depth: 14 },
  dungeon: DUNGEON_UNDERFOLD.id,
  reward: { renown: 500 },
  opens: { building: 'building.guild_hall', fromTier: 7 },
  openedText: 'you led the company into the deep fold and brought it home',
});

/** The folio the Library's stand-in quest asks for (ETH-197). Placed only by that quest, never by loot. */
export const ITEM_CHAINED_FOLIO = defineItem({
  id: 'item.chained_folio',
  name: 'Chained folio',
  description:
    'A thick vellum ledger bound in iron boards, a snapped reading chain still bolted to its spine. The guild’s scholars ' +
    'lost it on the fourth floor and will not open the reading room without it. ' +
    'It is never sold or thrown out to save weight, and it drops where its bearer falls.',
  hint: 'An iron-bound guild ledger waiting on the fourth floor.',
  tags: ['relic', 'contract'],
  glyph: { ch: '&', color: '#c4a7e7', bold: true },
  category: 'relic',
  weight: 5,
  value: 0,
});

/**
 * The Library's stand-in building quest (ETH-197, until named foes arrive in M6, ETH-026): recover a
 * chained folio from floor 4 and walk back out. Offered once the default 30% share of open buildings'
 * upgrades is bought (`BUILDING_QUEST_SHARE`), and leaves floors 5–6 for the Library's Tier II quest (ETH-163).
 */
export const CONTRACT_CHAINED_FOLIO = defineContract({
  id: 'contract.chained_folio',
  name: 'The Chained Folio',
  description:
    'A company of scribes left an iron-bound book of field tactics on the fourth floor when a delve went bad. Find it, ' +
    'carry it, and walk back out of the dungeon with it, and the Library will open its doors. ' +
    'If its bearer falls, it drops there, and ' +
    'the contract is not complete until a living adventurer carries it again.',
  hint: 'A scholars’ writ to bring a chained folio of tactics back from the fourth floor and open the Library.',
  tags: ['contract', 'building'],
  objective: { kind: 'recover', item: ITEM_CHAINED_FOLIO.id, depth: 4 },
  reward: { renown: 120 },
  opens: 'building.library',
  openedText: 'you brought the chained folio home',
});

/** The index the Library's Tier II quest asks for (ETH-163). Placed only by that quest, never by loot. */
export const ITEM_SEALED_INDEX = defineItem({
  id: 'item.sealed_index',
  name: 'Sealed index',
  description:
    'A brass-clasped index ledger of deep-floor tactics, its clasp stamped in guild wax and left on the sixth floor. ' +
    'The scholars need its catalogue to open the Library’s inner stacks. ' +
    'It is never sold or thrown out to save weight, and it drops where its bearer falls.',
  hint: 'A wax-sealed, brass-clasped index waiting on the sixth floor.',
  tags: ['relic', 'contract'],
  glyph: { ch: '&', color: '#d9b08c', bold: true },
  category: 'relic',
  weight: 5,
  value: 0,
});

/**
 * The Library's Tier II quest (ETH-163): recover a sealed index from floor 6 and walk back out.
 * Opens rows 4 to 6 of its tree. Offered once 45% of Library Tier I slots are bought (5 of 11).
 */
export const CONTRACT_SEALED_INDEX = defineContract({
  id: 'contract.sealed_index',
  name: 'The Sealed Index',
  description:
    'The Library’s deeper treatises are useless without the master index sealed on the sixth floor. Find it, carry it, ' +
    'and walk back out of the dungeon with it, and the Library will open its second tier. ' +
    'If its bearer falls, it drops there, and ' +
    'the contract is not complete until a living adventurer carries it again.',
  hint: 'A scholars’ writ to bring a sealed index back from the sixth floor and open the Library’s deeper shelves.',
  tags: ['contract', 'building'],
  objective: { kind: 'recover', item: ITEM_SEALED_INDEX.id, depth: 6 },
  reward: { renown: 300 },
  opens: { building: 'building.library', fromTier: 4 },
  // Below the usual half, so the eleventh Tier I node (Bounty Ledgers, ETH-031) did not raise the count from 5.
  offerAt: 0.45,
  openedText: 'you brought the sealed index home',
});
