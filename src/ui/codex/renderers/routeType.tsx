/** Codex view of route types (ETH-413): the five kinds of branch a fork can offer. */
import { anyForks, DUNGEONS, ROUTE_TYPES, routeRewardText, routeRiskText } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: ROUTE_TYPES,
  label: 'Route types',
  order: 85,
  // Not listed until a dungeon has a fork, unless already found, like the collapsed stairs.
  visible: (def, profile) => profile.codex.entries[def.id] !== undefined || anyForks(DUNGEONS.all()),
  fields: (def) => [
    { label: 'Risk', value: routeRiskText(def), key: true },
    { label: 'Reward', value: routeRewardText(def), key: true },
  ],
});
