/**
 * The Supplies panel on Prepare (ETH-173): shown when the player has supplies in the pantry
 * or has unlocked Training Grounds (so Call Back is reachable).
 */
import { ITEM_CALLING_SALT } from '../../../content';
import { ownsTalentTrees, supplyStock } from '../../../meta';
import { SuppliesPanel } from '../components/SuppliesPanel';
import { definePreparePanel } from '../types';

export default definePreparePanel({
  id: 'supplies',
  title: 'Supplies',
  column: 'loadout',
  order: 25,
  Component: SuppliesPanel,
  shown: (profile) => supplyStock(profile, ITEM_CALLING_SALT.id) > 0 || ownsTalentTrees(profile),
});
