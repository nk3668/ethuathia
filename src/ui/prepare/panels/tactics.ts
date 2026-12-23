/**
 * The tactics panel (CLAUDE.md §2, step 3): the party's stance and formation and each adventurer's
 * role, range, focus and habits, in the Loadout & tactics column (ETH-196).
 */
import { TacticsPanel } from '../components/TacticsPanel';
import { definePreparePanel } from '../types';

export default definePreparePanel({ id: 'tactics', title: 'Tactics', tab: 'builds', column: 'loadout', order: 10, Component: TacticsPanel });
