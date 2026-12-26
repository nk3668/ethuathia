/** Codex view of bounties (side quests, ETH-029): what is asked and what it pays. */
import { BOUNTIES, DUNGEONS } from '../../../content';
import { isAvailable, metBounty } from '../../../meta';
import { rewardText } from '../../shell/logText/quests';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: BOUNTIES,
  label: 'Bounties',
  order: 110,
  // Listed once its dungeon is open and what it names has been met, as the board offers it.
  alwaysKnown: true,
  // One found in the dungeon (ETH-030) is listed only once the party has taken it on.
  visible: (def, profile, discovered) =>
    def.found === undefined ? isAvailable(profile, def.dungeon) && metBounty(profile, def) : (discovered[def.id]?.length ?? 0) > 0,
  fields: (def) => [
    {
      label: def.found === undefined ? 'Offered in' : 'Found in',
      value: DUNGEONS.has(def.dungeon) ? DUNGEONS.get(def.dungeon).name : def.dungeon,
      hint:
        def.found === undefined
          ? 'Its bounty board shows three at a time, drawn again after each run.'
          : 'Never on the bounty board. A captive’s cage, a leaning shrine or a last letter may hand it out during a run, without using a bounty slot.',
      key: true,
    },
    {
      label: 'Pays',
      value: rewardText(def.reward),
      hint: 'Paid once into the run’s at-risk total when done. Omens multiply it, the Guild’s contract bonus does not, and a wipe loses a quarter of it.',
      key: true,
    },
  ],
});
