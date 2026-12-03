/**
 * The Library (CLAUDE.md §4): unlocks tactics (stances, formations, roles, ranges, focuses and
 * habits) and more habit slots per adventurer, paid in Renown. It opens with its building
 * quest, *The Chained Folio* (ETH-197, `buildingQuests.ts`): bring a chained folio back from
 * floor 4 and walk out (stand-in until named foes arrive in M6, ETH-026).
 *
 * PLACEHOLDER (ETH-197): only the building def exists so far. The Tactics upgrade tree and its
 * Tier II gate/quest (using the ETH-170 mechanism) arrive in ETH-163; starter tactics work
 * before the Library opens.
 */
import { CONTRACT_CHAINED_FOLIO } from '../buildingQuests';
import { defineBuilding } from '../upgrades';

export const BUILDING_LIBRARY = defineBuilding({
  id: 'building.library',
  name: 'Library',
  description:
    'A quiet archive of field notes, formations and old campaign journals. Its upgrades unlock new tactics and more habit slots for the party, and can be redone for free between runs.',
  tags: ['town', 'placeholder'],
  kind: 'tactics',
  unlock: { kind: 'objectiveDone', owner: { kind: 'contract', id: CONTRACT_CHAINED_FOLIO.id }, exited: true },
});
