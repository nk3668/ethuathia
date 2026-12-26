/**
 * The bounty board (CLAUDE.md §2, step 8; ETH-029): the side quests on offer, under the contracts.
 */
import { BountiesPanel } from '../components/BountiesPanel';
import { definePreparePanel } from '../types';

export default definePreparePanel({ id: 'bounties', title: 'Bounty board', tab: 'embark', column: 'risk', order: 22, Component: BountiesPanel });
