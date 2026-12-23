/**
 * The Supplies panel on Prepare (ETH-173): shown when the player has supplies in the pantry
 * or has unlocked Training Grounds (so Call Back is reachable).
 */
import { suppliesUnlocked } from '../../../meta';
import { SuppliesPanel } from '../components/SuppliesPanel';
import { definePreparePanel } from '../types';

export default definePreparePanel({
  id: 'supplies',
  title: 'Supplies',
  tab: 'embark',
  column: 'party',
  order: 20,
  Component: SuppliesPanel,
  shown: (profile) => suppliesUnlocked(profile),
});
