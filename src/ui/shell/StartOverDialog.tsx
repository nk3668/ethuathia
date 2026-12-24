import { useEffect, useRef, useState } from 'react';
import { downloadTextFile } from '../../platform';
import { Button, ConfirmDialog } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import type { ChoiceOptions, ChoiceResult } from '../stores/profileStore';
import { useRunActive, useRunStore } from '../stores/runStore';
import { useUiStore } from '../stores/uiStore';
import { saveFileName } from './saveFileName';
import { LOSE_OLD_SAVE_TEXT } from './saveWords';
import { useSaveBackup } from './useSaveBackup';
import styles from './StartOverDialog.module.css';

type Step = { at: 'ask'; error?: string } | { at: 'lose' } | { at: 'writing' } | { at: 'unwritten'; error: string };

export interface StartOverDialogProps {
  /** Closes the dialog with nothing changed. */
  onCancel(): void;
  /** Closes the dialog after the new game has begun. */
  onStarted(): void;
}

/**
 * The confirmation for Start over (ETH-399). Confirming ends any run without banking it, clears
 * what the screen was showing and writes a new profile. If that write fails the new game has
 * still begun, so the dialog stays and says the old save is still on disk; the profile stays
 * `dirty`, so autosave tries again. A save that failed to load is copied aside first (ETH-309). If
 * no copy can be kept, nothing changes and a second question asks whether to lose it.
 */
export function StartOverDialog({ onCancel, onStarted }: StartOverDialogProps) {
  const [step, setStep] = useState<Step>({ at: 'ask' });
  const [exported, setExported] = useState<string | null>(null);
  // A save that failed to load isn't the profile in memory, so its backup is the stored text.
  const [failedLoad] = useState(() => useProfileStore.getState().status === 'failed');
  const backup = useSaveBackup(failedLoad);
  // Read again for the second question, in case the first read found nothing.
  const late = useSaveBackup(failedLoad && step.at === 'lose');
  const runActive = useRunActive();
  const hasOriginal = useProfileStore((s) => s.hasOriginal);
  const noCopy = useProfileStore((s) => s.noCopy);
  const safeRef = useRef<HTMLButtonElement>(null);
  // Set at once, unlike `step`, so a second click before the next render does nothing.
  const busy = useRef(false);

  // A failed write, and the second question, bring new buttons: focus moves to the first.
  useEffect(() => {
    if (step.at === 'unwritten' || step.at === 'lose') safeRef.current?.focus();
  }, [step.at]);

  const storedText = failedLoad ? (backup.read() ?? (late.asStored ? late.read() : null)) : null;
  const exportBackup = (text: string | null) => {
    if (text === null) return;
    const name = saveFileName(new Date());
    downloadTextFile(name, text);
    setExported(name);
  };

  const write = async (attempt: () => Promise<ChoiceResult>) => {
    busy.current = true;
    setStep({ at: 'writing' });
    const result = await attempt();
    if (result.ok) {
      onStarted();
      return;
    }
    busy.current = false;
    if (result.unchanged) refused(result);
    else setStep({ at: 'unwritten', error: result.error });
  };

  /** Nothing changed: asks whether to lose the old save, or says why. */
  const refused = (result: ChoiceResult & { ok: false }) =>
    setStep(result.noCopy ? { at: 'lose' } : { at: 'ask', error: result.error });

  const tryAgain = () => {
    if (!busy.current) void write(() => useProfileStore.getState().retrySave());
  };

  const begin = (options?: ChoiceOptions) => {
    // All of this happens at once, before the write: the old run can't end into the new profile.
    useRunStore.getState().abandonRun();
    useUiStore.getState().resetForNewGame();
    void write(() => useProfileStore.getState().hardReset(options));
  };

  const copyThenBegin = async (options?: ChoiceOptions) => {
    busy.current = true;
    setStep({ at: 'writing' });
    const kept = await useProfileStore.getState().keepOriginal(options);
    if (kept.ok) {
      begin(options);
      return;
    }
    busy.current = false;
    refused(kept);
  };

  const confirm = () => {
    if (busy.current) return;
    if (failedLoad) void copyThenBegin();
    else begin();
  };

  if (step.at === 'unwritten') {
    return (
      <ConfirmDialog
        key="unwritten"
        title="The new game is not saved yet"
        initialFocusRef={safeRef}
        onCancel={onStarted}
        actions={
          <>
            <Button ref={safeRef} onClick={tryAgain}>
              Try again
            </Button>
            <Button onClick={onStarted}>Continue without saving</Button>
          </>
        }
      >
        <p className={styles.warning}>
          <span aria-hidden="true">⚠ </span>
          {step.error}
        </p>
        <p>
          A new game has started, but your old save is still on this machine. The game keeps trying to replace it. If you close the
          game before that works, the old save comes back.
        </p>
      </ConfirmDialog>
    );
  }

  if (step.at === 'lose') {
    return (
      <ConfirmDialog
        title="Replace the old save without a copy?"
        initialFocusRef={safeRef}
        onCancel={onCancel}
        actions={
          <>
            <Button ref={safeRef} onClick={onCancel}>
              Keep the old save
            </Button>
            {storedText !== null && <Button onClick={() => exportBackup(storedText)}>Export the stored save</Button>}
            <Button
              className={styles.destroy}
              onClick={(e) => {
                // The second half of a double click must not answer a question it never saw.
                if (e.detail <= 1 && !busy.current) void copyThenBegin({ loseOldSave: true });
              }}
            >
              <span aria-hidden="true">⚠ </span>Replace it and lose the old file
            </Button>
          </>
        }
      >
        <p className={styles.warning}>
          <span aria-hidden="true">⚠ </span>
          {LOSE_OLD_SAVE_TEXT}
        </p>
        {exported !== null && (
          <p role="status">
            <span aria-hidden="true">✓ </span>Stored save exported as {exported}.
          </p>
        )}
        {runActive && <p>The run in progress ends now, without banking anything.</p>}
      </ConfirmDialog>
    );
  }

  const writing = step.at === 'writing';
  const backupReason = writing ? 'Writing the new save.' : backup.reason;

  return (
    <ConfirmDialog
      title="Start over?"
      initialFocusRef={safeRef}
      onCancel={writing ? () => undefined : onCancel}
      actions={
        <>
          <Button ref={safeRef} disabled={writing} onClick={onCancel}>
            Cancel
          </Button>
          <Button disabledReason={backupReason} onClick={() => exportBackup(backup.read())}>
            Export a backup first
          </Button>
          <Button
            className={styles.destroy}
            disabled={writing}
            onClick={(e) => {
              // The second half of a double click must not answer a question it never saw.
              if (e.detail <= 1) confirm();
            }}
          >
            <span aria-hidden="true">⚠ </span>Delete save and start over
          </Button>
        </>
      }
    >
      <p>
        This deletes your save: your town, currencies, roster, records (run history, graveyard and Codex), and saved loadouts and
        builds. <strong>It can’t be undone.</strong>
      </p>
      {runActive && <p>The run in progress ends now, without banking anything.</p>}
      <p>This machine’s display and auto-pause settings are kept.</p>
      {backup.asStored && (
        <p>Your save could not be loaded, so the backup is a copy of it exactly as it is stored.</p>
      )}
      {failedLoad && !noCopy && <p>The game also keeps a copy of it, which you can export from the Save section of Options.</p>}
      {!failedLoad && hasOriginal && <p>The old save kept aside earlier is not deleted.</p>}
      {step.at === 'ask' && step.error !== undefined && (
        <p className={styles.warning} role="alert">
          <span aria-hidden="true">⚠ </span>
          {step.error}
        </p>
      )}
      {exported !== null && (
        <p role="status">
          <span aria-hidden="true">✓ </span>Backup exported as {exported}.
        </p>
      )}
      {writing && <p role="status">Writing the new save…</p>}
    </ConfirmDialog>
  );
}
