import { MapCanvas } from '../map/MapCanvas';
import { MapControls } from '../map/MapControls';
import { ChronicleToast } from './ChronicleToast';
import { FollowChip } from './FollowChip';
import { FoesZonesStrip } from './FoesZonesStrip';
import styles from './MapArea.module.css';
import { PossessedStrip } from './PossessedStrip';
import { RunStatusPill } from './RunStatusPill';
import { RunOverBanner } from './RunSummary';
import { SimErrorBanner } from './SimErrorBanner';
import { TargetingHud } from './TargetingHud';

/**
 * The map region: the canvas map in the `map-canvas` slot and the follow / whole-floor camera
 * toggle in the `map-controls` slot at the corner (docs/VISUAL-DESIGN.md §4.4). When the sim
 * stops on an error, a banner across the top says why.
 */
export function MapArea() {
  return (
    <section className={styles.map} aria-label="Dungeon map">
      <div className={styles.canvas} data-slot="map-canvas">
        <MapCanvas />
      </div>
      <div className={styles.topStack}>
        <div className={styles.statusRow}>
          <RunStatusPill />
          <FollowChip />
        </div>
        <ChronicleToast />
      </div>
      <TargetingHud />
      <FoesZonesStrip />
      <PossessedStrip />
      <div className={styles.controls} data-slot="map-controls">
        <MapControls />
      </div>
      <SimErrorBanner />
      <RunOverBanner />
    </section>
  );
}
