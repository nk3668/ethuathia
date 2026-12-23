import { keyHint } from '../input/keymap';
import { Button, Tooltip } from '../kit';
import { useUiStore } from '../stores/uiStore';
import type { CameraMode } from './camera';
import styles from './MapCanvas.module.css';

const MODES: readonly { mode: CameraMode; label: string; hint: string }[] = [
  { mode: 'follow', label: 'Follow', hint: 'Keep the followed adventurer in view (the label at the top of the map says who)' },
  { mode: 'fit', label: 'Whole floor', hint: 'Fit the whole floor in the map area' },
];

/** The camera toggle and keyboard-help trigger at the map's corner (docs/VISUAL-DESIGN.md §4.4). */
export function MapControls() {
  const current = useUiStore((s) => s.mapCamera);
  const setMapCamera = useUiStore((s) => s.setMapCamera);
  const setHelpOpen = useUiStore((s) => s.setHelpOpen);
  const helpKey = keyHint({ type: 'toggleHelp' });
  return (
    <div role="group" aria-label="Map camera" className={styles.controls}>
      {MODES.map(({ mode, label, hint }) => (
        <Tooltip key={mode} content={hint}>
          <Button pressed={current === mode} onClick={() => setMapCamera(mode)}>
            {label}
          </Button>
        </Tooltip>
      ))}
      <Tooltip
        content={
          <>
            <strong>Keyboard shortcuts</strong>
            <br />
            View all run, possession, and targeting controls.
            {helpKey.hint !== '' && (
              <>
                <br />
                {helpKey.hint}
              </>
            )}
          </>
        }
      >
        <Button
          variant="ghost"
          aria-label="Keyboard shortcuts"
          aria-keyshortcuts={helpKey.keys || undefined}
          onClick={() => setHelpOpen(true)}
        >
          ?
        </Button>
      </Tooltip>
    </div>
  );
}
