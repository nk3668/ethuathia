import { useState } from 'react';
import { Button } from '../kit';
import { MapCanvas } from '../map/MapCanvas';
import { MapControls } from '../map/MapControls';
import { useProfileStore } from '../stores/profileStore';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import { ChronicleToast } from './ChronicleToast';
import { FollowChip } from './FollowChip';
import { FoesZonesStrip } from './FoesZonesStrip';
import styles from './MapArea.module.css';
import { PossessedStrip } from './PossessedStrip';
import { PromptStrip } from './PromptStrip';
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
  const runs = useProfileStore((s) => s.profile.history.totals.runs);
  const targetingActive = useUiStore((s) => s.targeting !== null);
  const error = useSimStore((s) => s.error);
  const [coachDismissed, setCoachDismissed] = useState(false);

  return (
    <section className={styles.map} aria-label="Dungeon map">
      {runs === 0 && !coachDismissed && !targetingActive && error === null && (
        <div role="region" aria-label="First run tips" className={styles.coachBanner}>
          <span>
            Your party explores on its own — speed up with <strong>1–5</strong>, pause with <strong>Space</strong>,
            press <strong>P</strong> to take control, or click <strong>Retreat</strong> to exit safely.
          </span>
          <Button variant="ghost" aria-label="Dismiss first run tips" onClick={() => setCoachDismissed(true)}>
            <span aria-hidden="true">✕</span>
          </Button>
        </div>
      )}
      <div className={styles.viewport} data-slot="map-viewport">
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
        {/* One row along the bottom, so the strips can't lie over each other, the foes or the buttons (ETH-402). */}
        <div className={styles.bottomRow}>
          <FoesZonesStrip />
          <div className={styles.bottomRight}>
            <div className={styles.actionStack}>
              <PromptStrip />
              <PossessedStrip />
            </div>
            <div className={styles.controls} data-slot="map-controls">
              <MapControls />
            </div>
          </div>
        </div>
        <SimErrorBanner />
        <RunOverBanner />
      </div>
    </section>
  );
}
