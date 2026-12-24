import { Button } from '../kit';
import styles from './UnsavedWarning.module.css';

/** Stays on screen while the player plays on with a save that couldn't be loaded (ETH-309). */
export function UnsavedWarning({ inert, onChoose }: { inert: boolean; onChoose(): void }) {
  return (
    <div className={styles.warning} inert={inert || undefined}>
      <p role="status">
        <span className={styles.sign} aria-hidden="true">
          ⚠{' '}
        </span>
        <strong>Nothing is being saved:</strong> your save could not be loaded.
      </p>
      <Button onClick={onChoose}>Choose what to do</Button>
    </div>
  );
}
