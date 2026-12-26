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
  visible: (def, profile) => isAvailable(profile, def.dungeon) && metBounty(profile, def),
  fields: (def) => [
    {
      label: 'Offered in',
      value: DUNGEONS.has(def.dungeon) ? DUNGEONS.get(def.dungeon).name : def.dungeon,
      hint: 'Its bounty board shows three at a time, and changes after each run.',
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
