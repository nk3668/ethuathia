/** Codex view of contracts (main quests, ETH-024): what is asked and what it pays. */
import { BUILDINGS, CONTRACTS, DUNGEONS, EXTRA_FLOOR_HELP, MONSTERS, opensBuilding, opensTier, STRATA, tierBand } from '../../../content';
import type { ContractDef } from '../../../content';
import { foeStratumSeen, isAvailable } from '../../../meta';
import type { Profile } from '../../../meta';
import { contractDepthBonus, describeObjective, relicFragments } from '../../../sim';
import { contractRewardText } from '../../shell/logText/quests';
import { defineCodexRenderer } from '../types';

/**
 * The reward with its depth rule, shown only once the profile can enter a dungeon deep enough for
 * it: its own dungeon for a contract tied to one, else any open dungeon. It names none of them.
 */
function paysText(def: ContractDef, profile: Profile | undefined): string {
  const open = def.dungeon !== undefined && DUNGEONS.has(def.dungeon) ? [DUNGEONS.get(def.dungeon)] : DUNGEONS.all().filter((d) => profile !== undefined && isAvailable(profile, d.id));
  const maxDepth = Math.max(0, ...open.map((d) => d.depth.max));
  const pays = contractRewardText(def.reward, contractDepthBonus(def.id, maxDepth));
  // The relic's Chart Fragments (ETH-300), once a dungeon that pays them is open. It names no dungeon either.
  const fragments = Math.max(0, ...open.map((d) => relicFragments(def.id, d.id)));
  return fragments === 0 ? pays : `${pays}; a far deeper relic also pays ${fragments} Chart Fragments`;
}

/** What a building quest opens: "Smithy", or for a tier quest "Smithy, tier 2". */
function opensText(def: ContractDef): string {
  const id = opensBuilding(def) ?? '';
  if (!BUILDINGS.has(id)) return id;
  const building = BUILDINGS.get(id);
  const tier = opensTier(def);
  return tier === undefined ? building.name : `${building.name}, tier ${tierBand(building, tier)}`;
}

/** "Kill Captain Morrowless, somewhere in the Buried Vigil" for a slay contract (ETH-026), else the engine's words. */
function objectiveText(def: ContractDef): string {
  const { foe } = def;
  if (foe === undefined) return describeObjective(def.objective);
  return `Kill ${MONSTERS.get(foe.monster).name}, somewhere in ${STRATA.get(foe.stratum).name.replace(/^The /, 'the ')}`;
}

function objectiveHint(def: ContractDef): string {
  if (def.foe !== undefined) return 'It counts however the foe dies. The foe and its guard are only there in a run that takes this contract.';
  if (def.objective.kind === 'gather') {
    return (
      'One lies on each floor of the range, somewhere far from the stairs up, so there are spares. Only goods carried by living ' +
      'adventurers count, and a fallen bearer’s goods drop where they fell. Delve and Reckless don’t head down early while one ' +
      'still lies on the floor and the goal can still be met, until time there is up. If the party has turned for home because its contracts were done and then loses goods, ' +
      'survivors pick up any they have seen on their floor, dropped or not, once no threat is near and only while nobody has gone on up ahead, never on a retreat for any other reason; ' +
      'goods on floors already left stay there. If too few are left to reach the goal, the contract can’t be completed ' +
      'this run, and the run goes on.'
    );
  }
  if (def.objective.kind === 'recover') {
    return (
      'It counts only while a living adventurer carries it. If its bearer falls, it drops there. Before the party turns for home, ' +
      'survivors pick it up once it is seen on their floor, however far off. If the party has turned for home because its contracts ' +
      'were done, they go back for it only once no threat is near, while nobody has gone on up ahead and time on the floor lasts; ' +
      'on a floor already left it stays. On any other retreat nobody makes a detour, but an adventurer standing on it picks it up. ' +
      'If it is left behind, the contract can’t be completed this run, and the run goes on.'
    );
  }
  return 'What completes the contract.';
}

export default defineCodexRenderer({
  registry: CONTRACTS,
  label: 'Contracts',
  order: 100,
  // Contracts are known once their dungeon is available, and a slay contract once its stratum is seen, as in Prepare.
  alwaysKnown: true,
  visible: (def, profile) => (def.dungeon === undefined || isAvailable(profile, def.dungeon)) && foeStratumSeen(profile, def),
  fields: (def, profile) => [
    // The objective engine words every objective kind (ETH-114).
    {
      label: 'Objective',
      value: objectiveText(def),
      hint: objectiveHint(def),
      key: true,
    },
    ...(def.opens === undefined
      ? []
      : [
          {
            label: 'Opens',
            value: opensText(def),
            hint: 'A building quest: completing it and walking out of the dungeon opens this Town building, or the next tier of its upgrades. Only one building quest can be taken per run.',
            key: true,
          },
        ]),
    ...(def.dungeon === undefined || !DUNGEONS.has(def.dungeon)
      ? []
      : [
          {
            label: 'Offered in',
            value: DUNGEONS.get(def.dungeon).name,
            hint: 'This contract can only be taken into that dungeon, once it is open. Pick the dungeon on the Prepare screen; a run into any other dungeon drops it.',
          },
        ]),
    {
      label: 'Extra floors',
      value: 'Choose a maximum on Prepare',
      hint: EXTRA_FLOOR_HELP,
    },
    {
      label: 'Reward',
      value: paysText(def, profile),
      hint: 'Paid into the run’s at-risk total when the contract is complete. A wipe loses a share of it.',
      key: true,
    },
  ],
});
