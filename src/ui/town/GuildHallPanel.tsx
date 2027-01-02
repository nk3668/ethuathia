import styles from './TownPanel.module.css';
import { MasteryList } from './MasteryList';
import type { BuildingPanelProps } from './panels';
import { SuppliesList } from './SuppliesList';
import { TrophyRoom } from './TrophyRoom';
import { UpgradeTree } from './UpgradeTree';

/** The Guild Hall's panel: its upgrade tree, town supplies pantry, and Class Mastery list (ETH-087, ETH-173). */
export function GuildHallPanel(props: BuildingPanelProps) {
  return (
    <div className={styles.town}>
      <UpgradeTree {...props} />
      <SuppliesList />
      <MasteryList />
      <TrophyRoom />
    </div>
  );
}
