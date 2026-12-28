/**
 * Gather and Delve contracts (ETH-027): one of each per dungeon. A Gather contract's goods lie one a
 * floor in its range (`quests.gather`); a Delve contract is a `reach` objective. Every floor named
 * exists in its dungeon's shallowest roll, so nothing hints at how deep the dungeon or a stratum goes.
 * Gather and Delve pay the same within each dungeon (ETH-141).
 */
import { defineContract } from './contracts';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD } from './dungeons';
import { defineItem } from './items';

/** The Lamp Count's goods. Placed only by that contract, never by loot. */
export const ITEM_WARDLAMP = defineItem({
  id: 'item.wardlamp',
  name: 'Wardlamp',
  description:
    'A small brass lamp with a pane of smoked crystal, still faintly lit. The town counts them back one by one. ' +
    'It weighs nothing and is never sold or discarded, and it drops where its bearer falls.',
  hint: 'A brass lamp that never quite went out.',
  tags: ['relic', 'contract', 'goods'],
  glyph: { ch: '&', color: '#ffe08a' },
  category: 'relic',
  weight: 0,
  value: 0,
  stack: 9,
});

/** The Lost Waystones' goods. Placed only by that contract, never by loot. */
export const ITEM_WAYSTONE = defineItem({
  id: 'item.waystone',
  name: 'Waystone',
  description:
    'A fist of pale stone cut with an arrow that turns to face the way home. ' +
    'It weighs nothing and is never sold or discarded, and it drops where its bearer falls.',
  hint: 'A pale stone with an arrow that will not hold still.',
  tags: ['relic', 'contract', 'goods'],
  glyph: { ch: '&', color: '#9fd8cf' },
  category: 'relic',
  weight: 0,
  value: 0,
  stack: 9,
});

export const CONTRACT_LAMP_COUNT = defineContract({
  id: 'contract.lamp_count',
  name: 'The Lamp Count',
  description:
    'Six wardlamps were left burning on floors 2 to 7 of the Old Delve, one to a floor. Bring out any four. ' +
    'Only lamps carried by living adventurers count, and a fallen bearer’s lamps drop where they fell.',
  hint: 'A count of old lamps the guild wants back.',
  tags: ['contract'],
  objective: { kind: 'gather', item: ITEM_WARDLAMP.id, count: 4, from: 2, to: 7 },
  dungeon: DUNGEON_OLD_DELVE.id,
  reward: { renown: 120 },
});

export const CONTRACT_DEEP_SOUNDING = defineContract({
  id: 'contract.deep_sounding',
  name: 'The Deep Sounding',
  description: 'The guild’s charts of the Old Delve need checking. Reach floor 8 and walk back out.',
  hint: 'A writ to go down, take the measure and come back.',
  tags: ['contract'],
  objective: { kind: 'reach', depth: 8 },
  dungeon: DUNGEON_OLD_DELVE.id,
  reward: { renown: 120 },
});

export const CONTRACT_LOST_WAYSTONES = defineContract({
  id: 'contract.lost_waystones',
  name: 'The Lost Waystones',
  description:
    'Nine waystones mark the old road through floors 3 to 11 of the Underfold, one to a floor. Bring out any six. ' +
    'Only stones carried by living adventurers count, and a fallen bearer’s stones drop where they fell.',
  hint: 'Road markers that somebody ought to bring home.',
  tags: ['contract'],
  objective: { kind: 'gather', item: ITEM_WAYSTONE.id, count: 6, from: 3, to: 11 },
  dungeon: DUNGEON_UNDERFOLD.id,
  reward: { renown: 700 },
});

export const CONTRACT_LONG_SOUNDING = defineContract({
  id: 'contract.long_sounding',
  name: 'The Long Sounding',
  description: 'No chart of the Underfold goes deep enough. Reach floor 18 and walk back out.',
  hint: 'A writ for a very long way down.',
  tags: ['contract'],
  objective: { kind: 'reach', depth: 18 },
  dungeon: DUNGEON_UNDERFOLD.id,
  reward: { renown: 700 },
});
