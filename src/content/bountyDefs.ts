/**
 * The first bounties (ETH-029): each dungeon's board draws from its own. Each kill count was set from 20-seed runs so that it is neither certain nor out of reach.
 */
import { defineBounty, BRANCH_CROSSED_EVENT } from './bounties';
import type { BountyDef } from './bounties';

type Spec = Pick<BountyDef, 'name' | 'description' | 'objective' | 'reward' | 'ruledOutBy'> & { readonly id: string };

function bountiesOf(dungeon: string, specs: readonly Spec[]): void {
  for (const spec of specs) defineBounty({ ...spec, dungeon, hint: 'A notice on the bounty board.', tags: ['bounty'] });
}

function kill(victimDef: string, count: number): BountyDef['objective'] {
  return { kind: 'count', event: 'killed', match: { victimDef, byParty: true }, count };
}

const FOUNTAINS = {
  objective: { kind: 'count', event: 'encounterUsed', match: { encounter: 'encounter.fountain' }, distinct: 'feature', count: 2 },
  ruledOutBy: { omen: 'omen.dry_wells', rank: 2 },
} as const;

const TRAPS = { objective: { kind: 'count', event: 'trapFound', count: 3 } } as const;

const FOUNTAINS_TEXT = 'Drink from 2 different fountains.';
const TRAPS_TEXT = 'Find 3 hidden traps. One that catches somebody unnoticed doesn’t count; one already marked on arrival counts too.';

/** A side of a fork, or a way, crossed to where the two sides meet again. */
function cross(match: { readonly stratum: string } | { readonly routeType: string }): BountyDef['objective'] {
  return { kind: 'count', event: BRANCH_CROSSED_EVENT, match, count: 1 };
}

function side(name: string): string {
  return `Take the fork through ${name} and reach the floor where the two ways meet again. A party that goes the other way fails it, at no cost.`;
}

function way(name: string): string {
  return `Take a ${name} at a fork and reach the floor where the two ways meet again. Not every run’s forks offer one: then it fails, at no cost.`;
}

const trophies = (n: number) => ({ trophies: n });
const renown = (n: number) => ({ renown: n });

bountiesOf('dungeon.old_delve', [
  { id: 'bounty.delve_warden', name: 'A warden brought low', description: 'Defeat a stratum mini-boss.', objective: { kind: 'count', event: 'killed', match: { byParty: true, bountyMiniBoss: true }, count: 1 }, reward: trophies(15) },
  { id: 'bounty.delve_elite', name: 'A dangerous quarry', description: 'Defeat a non-boss elite: a monster with an elite template.', objective: { kind: 'count', event: 'killed', match: { byParty: true, bountyElite: true }, count: 1 }, reward: trophies(15) },
  { id: 'bounty.delve_gold', name: 'Coins from the dark', description: 'Collect gold on 3 different floors.', objective: { kind: 'count', event: 'goldPickedUp', match: { bountyGold: true }, distinct: 'floor', count: 3 }, reward: renown(25) },
  { id: 'bounty.delve_gloam_rats', name: 'Rats in the stores', description: 'Kill 9 Gloam rats for the storekeeper.', objective: kill('monster.gloam_rat', 9), reward: trophies(15) },
  { id: 'bounty.delve_slate_hounds', name: 'The kennel debt', description: 'Kill 10 Slate hounds.', objective: kill('monster.slate_hound', 10), reward: trophies(15) },
  { id: 'bounty.delve_pickmen', name: 'Back wages', description: 'Kill 11 Delver pickmen.', objective: kill('monster.delver_pickman', 11), reward: trophies(15) },
  { id: 'bounty.delve_fountains', name: 'Water samples', description: FOUNTAINS_TEXT, ...FOUNTAINS, reward: renown(50) },
  { id: 'bounty.delve_traps', name: 'Tripwire census', description: TRAPS_TEXT, ...TRAPS, reward: renown(25) },
  { id: 'bounty.delve_floor', name: 'Chalk on the eighth door', description: 'Reach floor 8 and chalk the door.', objective: { kind: 'reach', depth: 8 }, reward: renown(25) },
  { id: 'bounty.delve_galleries', name: 'Lamps for the Galleries', description: side('the Lampless Galleries'), objective: cross({ stratum: 'stratum.middle_workings' }), reward: renown(40) },
  { id: 'bounty.delve_chandlery', name: 'The tallow errand', description: side('the Chandlery'), objective: cross({ stratum: 'stratum.chandlery' }), reward: renown(40) },
  { id: 'bounty.delve_blooded', name: 'Proof of the hard road', description: way('Blooded Way'), objective: cross({ routeType: 'route.blooded' }), reward: renown(40) },
  { id: 'bounty.delve_laden', name: 'The porter’s tally', description: way('Laden Way'), objective: cross({ routeType: 'route.laden' }), reward: renown(40) },
  { id: 'bounty.delve_wakeful', name: 'No quiet passage', description: way('Wakeful Way'), objective: cross({ routeType: 'route.wakeful' }), reward: renown(40) },
]);

bountiesOf('dungeon.underfold', [
  { id: 'bounty.fold_warden', name: 'A deep warden brought low', description: 'Defeat a stratum mini-boss.', objective: { kind: 'count', event: 'killed', match: { byParty: true, bountyMiniBoss: true }, count: 1 }, reward: trophies(50) },
  { id: 'bounty.fold_elite', name: 'A dangerous deep quarry', description: 'Defeat a non-boss elite: a monster with an elite template.', objective: { kind: 'count', event: 'killed', match: { byParty: true, bountyElite: true }, count: 1 }, reward: trophies(50) },
  { id: 'bounty.fold_gold', name: 'Coins from below', description: 'Collect gold on 3 different floors.', objective: { kind: 'count', event: 'goldPickedUp', match: { bountyGold: true }, distinct: 'floor', count: 3 }, reward: renown(100) },
  { id: 'bounty.fold_gnawers', name: 'Bones in the soup', description: 'Kill 14 Bone gnawers.', objective: kill('monster.bone_gnawer', 14), reward: trophies(50) },
  { id: 'bounty.fold_lurkers', name: 'Silk and spite', description: 'Kill 11 Threadlurkers.', objective: kill('monster.threadlurker', 11), reward: trophies(50) },
  { id: 'bounty.fold_snappers', name: 'Shells for the tanner', description: 'Kill 14 Basin snappers.', objective: kill('monster.basin_snapper', 14), reward: trophies(50) },
  { id: 'bounty.fold_fountains', name: 'Deep water samples', description: FOUNTAINS_TEXT, ...FOUNTAINS, reward: renown(200) },
  { id: 'bounty.fold_traps', name: 'Snares below', description: TRAPS_TEXT, ...TRAPS, reward: renown(100) },
  { id: 'bounty.fold_floor', name: 'Chalk on the ninth door', description: 'Reach floor 9 and chalk the door.', objective: { kind: 'reach', depth: 9 }, reward: renown(100) },
  { id: 'bounty.fold_kilns', name: 'Ash on the boots', description: side('the Ash Kilns'), objective: cross({ stratum: 'stratum.ash_kilns' }), reward: renown(150) },
  { id: 'bounty.fold_larders', name: 'Frost on the boots', description: side('the Rime Larders'), objective: cross({ stratum: 'stratum.rime_larders' }), reward: renown(150) },
  { id: 'bounty.fold_grove', name: 'A chip of stone bark', description: side('the Petrified Grove'), objective: cross({ stratum: 'stratum.petrified_grove' }), reward: renown(150) },
  { id: 'bounty.fold_orchard', name: 'Fruit nobody picks', description: side('the Pale Orchard'), objective: cross({ stratum: 'stratum.pale_orchard' }), reward: renown(150) },
  { id: 'bounty.fold_blooded', name: 'Proof from the deep road', description: way('Blooded Way'), objective: cross({ routeType: 'route.blooded' }), reward: renown(150) },
  { id: 'bounty.fold_laden', name: 'The deep porter’s tally', description: way('Laden Way'), objective: cross({ routeType: 'route.laden' }), reward: renown(150) },
  { id: 'bounty.fold_wakeful', name: 'Nothing sleeps below', description: way('Wakeful Way'), objective: cross({ routeType: 'route.wakeful' }), reward: renown(150) },
]);
