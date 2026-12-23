/**
 * What the town gives this run (ETH-064, ETH-384): every owned upgrade's party bundle, which
 * `buildRunConfig` attaches to each adventurer. Hidden on Run 1 until at least one active
 * upgrade strengthens runs. Read-only; the Town tab is where they are bought.
 */
import { TownPanel } from '../components/TownPanel';
import { hasActiveTownRunBonuses } from '../hubSummary';
import { definePreparePanel } from '../types';

export default definePreparePanel({
  id: 'town',
  title: 'From the town',
  tab: 'embark',
  column: 'party',
  order: 30,
  Component: TownPanel,
  shown: hasActiveTownRunBonuses,
});
