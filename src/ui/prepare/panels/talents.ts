/**
 * The talent trees panel (ETH-088, CLAUDE.md §2, Loadout & tactics column): shown once the
 * guild owns Training Grounds (`upgrade.training_grounds`), allowing per-slot talent builds.
 */
import { ownsTalentTrees } from '../../../meta';
import { TalentsPanel } from '../components/TalentsPanel';
import { definePreparePanel } from '../types';

export default definePreparePanel({
  id: 'talents',
  title: 'Talents',
  tab: 'builds',
  column: 'talents',
  order: 10,
  Component: TalentsPanel,
  shown: ownsTalentTrees,
});
