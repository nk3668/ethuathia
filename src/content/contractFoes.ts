/**
 * The slay contracts and the named foes they send the party after (ETH-026). A foe is in the game
 * only in a run that takes its contract: `quests.foe` (`src/sim/quests/foePlan.ts`) puts it and its
 * guard on one floor of its stratum, never the last. Each is a boss, so it never sleeps and Rally on
 * bosses applies. Numbers are starting ones (ETH-141 tunes the pay).
 */
import { defineContract } from './contracts';
import type { ContractDef, ContractFoe } from './contracts';
import { defineMonster, MONSTERS, UNIQUE_KILL_TIERS } from './monsters';

/** Faster and less armored than the Vigil-Keeper. */
export const MONSTER_CAPTAIN_MORROWLESS = defineMonster({
  id: 'monster.captain_morrowless',
  family: 'family.restless_dead',
  name: 'Captain Morrowless',
  description:
    'A dead officer who never stood down. The watch ended long ago and nobody told him, so he still walks his post with ' +
    'two sentinels at his back. He has no spell: he is simply quick for the dead, and hard to cut.',
  hint: 'A clipped order in a dead voice, and two sets of armored feet answering it.',
  tags: ['undead'],
  glyph: { ch: 'Č', color: '#cfd6f2', bold: true },
  stats: { hp: 55, damage: 6, accuracy: 3, evasion: 1, armor: 5, speed: 90 },
  role: 'brute',
  danger: { min: 8, peak: 10, max: 14 },
  weight: 1,
  threat: 18,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

/** About 80% of The Last Chandler's numbers; her blows set the target burning. */
export const MONSTER_NAN_TALLOWMERE = defineMonster({
  id: 'monster.nan_tallowmere',
  family: 'family.wickfolk',
  name: 'Nan Tallowmere',
  description:
    'She dipped the mine’s candles for longer than anyone remembers, and she is still at it. Her hands run with hot ' +
    'tallow, and whatever they strike catches light. She is slow, so choose where you meet her.',
  hint: 'A cracked old voice counting wicks, and the spit of hot fat.',
  tags: ['wax'],
  glyph: { ch: 'Ñ', color: '#ff9a4d', bold: true },
  stats: { hp: 35, damage: 4, accuracy: 2, evasion: 0, armor: 4, speed: 60 },
  role: 'brute',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 2, to: 'other' }] }] },
  danger: { min: 5, peak: 7, max: 11 },
  weight: 1,
  threat: 12,
  leavesCorpse: false,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

export const MONSTER_BROTHER_HALITE = defineMonster({
  id: 'monster.brother_halite',
  family: 'family.sextons',
  name: 'Brother Halite',
  description:
    'A keeper who walled himself in with his charges and has been curing ever since. Salt has grown over him like a ' +
    'second habit, and hexes and holds slide off it. He has no spell, only a great weight behind each blow.',
  hint: 'A murmured office and the grinding of salt on salt.',
  tags: ['small_folk'],
  glyph: { ch: 'Ħ', color: '#eef2f4', bold: true },
  stats: { hp: 110, damage: 15, accuracy: 6, evasion: 0, armor: 5, speed: 90 },
  role: 'brute',
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 40 }] },
  danger: { min: 15, peak: 16, max: 19 },
  weight: 1,
  threat: 22,
  handPlaced: true,
  unique: true,
  boss: true,
  codexTiers: UNIQUE_KILL_TIERS,
});

/** A slay contract: done once its foe dies, however it dies. */
function defineSlay(def: Omit<ContractDef, 'name' | 'tags' | 'objective'> & { foe: ContractFoe }): ContractDef {
  const { monster } = def.foe;
  return defineContract({
    ...def,
    name: `Slay ${MONSTERS.get(monster).name}`,
    tags: ['contract'],
    // The death itself, not the blow: a foe that burns down or bleeds out has no killer and emits no `killed`.
    objective: { kind: 'count', event: 'died', match: { def: monster }, count: 1 },
  });
}

export const CONTRACT_SLAY_MORROWLESS = defineSlay({
  id: 'contract.slay_morrowless',
  description:
    'Captain Morrowless still holds a post somewhere in the Buried Vigil. Find him and put him down. ' +
    'His death settles the writ, whoever or whatever deals it.',
  hint: 'A guild writ against an officer who should have stopped walking long ago.',
  dungeon: 'dungeon.old_delve',
  foe: { monster: MONSTER_CAPTAIN_MORROWLESS.id, stratum: 'stratum.lower_workings', guards: [{ monster: 'monster.crypt_sentinel', count: 2 }] },
  reward: { renown: 200 },
});

export const CONTRACT_SLAY_TALLOWMERE = defineSlay({
  id: 'contract.slay_tallowmere',
  description:
    'Nan Tallowmere is still dipping candles somewhere in the Chandlery, down one of the Old Delve’s two ways. Find her ' +
    'and put her out. Her death settles the writ, whoever or whatever deals it.',
  hint: 'A guild writ against a chandler who never stopped work.',
  dungeon: 'dungeon.old_delve',
  foe: { monster: MONSTER_NAN_TALLOWMERE.id, stratum: 'stratum.chandlery', guards: [{ monster: 'monster.taper', count: 2 }] },
  reward: { renown: 150 },
});

export const CONTRACT_SLAY_HALITE = defineSlay({
  id: 'contract.slay_halite',
  description:
    'Brother Halite keeps his own watch somewhere in the Salt Catacombs. Find him and end it. ' +
    'His death settles the writ, whoever or whatever deals it.',
  hint: 'A guild writ against a keeper who sealed himself in with the dead.',
  dungeon: 'dungeon.underfold',
  foe: { monster: MONSTER_BROTHER_HALITE.id, stratum: 'stratum.salt_catacombs', guards: [{ monster: 'monster.cured_husk', count: 2 }] },
  reward: { renown: 500 },
});
