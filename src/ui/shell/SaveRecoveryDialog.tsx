import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { decodeSave } from '../../meta';
import { downloadTextFile, readTextFile } from '../../platform';
import { Button, ConfirmDialog } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive, useRunStore } from '../stores/runStore';
import { useUiStore } from '../stores/uiStore';
import { saveFileName } from './saveFileName';
import { SAVE_SECTION_NAMES } from './saveSectionNames';
import { useSaveBackup } from './useSaveBackup';
import styles from './SaveRecoveryDialog.module.css';

type Step = 'choose' | 'load' | 'import';

export interface SaveRecoveryDialogProps {
  /** A choice was made but the write failed: why. */
  unwritten: string | null;
  onUnwritten(error: string | null): void;
  /** Play on without saving. */
  onDismiss(): void;
  /** Another profile has replaced the one on screen. */
  onReplaced(): void;
  /** Opens the Start over confirmation. */
  onStartOver(): void;
}

/**
 * What to do about a save that couldn't be loaded (ETH-309): load what can be read, import a
 * backup, start over, or play on without saving. The store copies the old save aside before any
 * of the first three replaces it.
 */
export function SaveRecoveryDialog({ unwritten, onUnwritten, onDismiss, onReplaced, onStartOver }: SaveRecoveryDialogProps) {
  const error = useProfileStore((s) => s.error);
  const recovery = useProfileStore((s) => s.recovery);
  const failed = useProfileStore((s) => s.status === 'failed');
  const [step, setStep] = useState<Step>('choose');
  const [problem, setProblem] = useState<string | null>(null);
  const [exported, setExported] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [working, setWorking] = useState(false);
  const backup = useSaveBackup(failed);
  const runActive = useRunActive();
  const firstRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Set at once, unlike `working`, so a second click before the next render does nothing.
  const busy = useRef(false);
  const textId = useId();

  // Each step brings new buttons: focus moves to the first, which changes nothing.
  useEffect(() => {
    firstRef.current?.focus();
  }, [step, unwritten]);

  const go = (next: Step) => {
    setProblem(null);
    setStep(next);
  };

  /** Copies the old save aside, ends anything played on the blank town, then replaces it. */
  const replace = async (choose: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setProblem(null);
    const kept = await useProfileStore.getState().keepOriginal();
    if (!kept.ok) {
      busy.current = false;
      setWorking(false);
      setProblem(kept.error);
      return;
    }
    useRunStore.getState().abandonRun();
    useUiStore.getState().resetForNewGame();
    const result = await choose();
    onReplaced();
    // An import reports a failed write through the store alone.
    const writeError = result.ok ? useProfileStore.getState().error : result.error;
    if (writeError !== null) onUnwritten(writeError);
  };

  const runImport = (source: string) => {
    // Checked first, so a wrong file changes nothing.
    const decoded = decodeSave(source);
    if (!decoded.ok) {
      setProblem(`Import failed: ${decoded.error}`);
      return;
    }
    void replace(() => useProfileStore.getState().importSave(source));
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) runImport(await readTextFile(file));
  };

  const exportStored = () => {
    const stored = backup.read();
    if (stored === null) return;
    const name = saveFileName(new Date());
    downloadTextFile(name, stored);
    setExported(name);
  };

  const warning = (message: string) => (
    <p className={styles.warning} role="alert">
      <span aria-hidden="true">⚠ </span>
      {message}
    </p>
  );

  if (unwritten !== null) {
    const retry = async () => {
      if (busy.current) return;
      busy.current = true;
      const result = await useProfileStore.getState().retrySave();
      busy.current = false;
      onUnwritten(result.ok ? null : result.error);
    };
    return (
      <ConfirmDialog
        title="Your town is not saved yet"
        initialFocusRef={firstRef}
        onCancel={() => onUnwritten(null)}
        actions={
          <>
            <Button ref={firstRef} onClick={() => void retry()}>
              Try again
            </Button>
            <Button onClick={() => onUnwritten(null)}>Continue without saving</Button>
          </>
        }
      >
        {warning(unwritten)}
        <p>The game keeps trying. If you close it before that works, the old save comes back.</p>
      </ConfirmDialog>
    );
  }

  const ending = runActive && <p>The run in progress ends now, without banking anything.</p>;

  if (step === 'load' && recovery !== null) {
    return (
      <ConfirmDialog
        title="Load what can be read?"
        initialFocusRef={firstRef}
        onCancel={() => go('choose')}
        actions={
          <>
            <Button ref={firstRef} disabled={working} onClick={() => go('choose')}>
              Back
            </Button>
            <Button disabled={working} onClick={() => void replace(() => useProfileStore.getState().recoverSave())}>
              Load and start these fresh
            </Button>
          </>
        }
      >
        <p>
          These parts of your save are damaged. They <strong>would start fresh</strong>:
        </p>
        <ul className={styles.lost}>
          {recovery.damaged.map((key) => (
            <li key={key}>{SAVE_SECTION_NAMES[key as keyof typeof SAVE_SECTION_NAMES]}</li>
          ))}
        </ul>
        <p>Everything else in the save loads.</p>
        {ending}
        {problem !== null && warning(problem)}
      </ConfirmDialog>
    );
  }

  if (step === 'import') {
    return (
      <ConfirmDialog
        title="Import a backup"
        initialFocusRef={firstRef}
        onCancel={() => go('choose')}
        actions={
          <>
            <Button ref={firstRef} disabled={working} onClick={() => go('choose')}>
              Back
            </Button>
            <Button disabled={working} onClick={() => fileRef.current?.click()}>
              Import from file
            </Button>
            <Button
              disabledReason={working ? 'Writing the save.' : text.trim() === '' ? 'Paste save text above first.' : undefined}
              onClick={() => runImport(text)}
            >
              Import text
            </Button>
          </>
        }
      >
        <p>Choose a save file you exported, or paste its text.</p>
        <label htmlFor={textId}>Save text</label>
        <textarea id={textId} className={styles.text} rows={4} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json,text/plain"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void onFile(e)}
        />
        {ending}
        {problem !== null && warning(problem)}
      </ConfirmDialog>
    );
  }

  return (
    <ConfirmDialog
      title="Your save could not be loaded"
      initialFocusRef={firstRef}
      // Escape decides nothing here: every way out is a button that says what it does.
      onCancel={() => undefined}
      actions={
        <>
          {recovery !== null && (
            <Button ref={firstRef} onClick={() => go('load')}>
              Load what can be read
            </Button>
          )}
          <Button ref={recovery === null ? firstRef : undefined} onClick={() => go('import')}>
            Import a backup
          </Button>
          <Button onClick={onStartOver}>Start over</Button>
          <Button disabledReason={backup.reason} onClick={exportStored}>
            Export the stored save
          </Button>
          <Button onClick={onDismiss}>Play without saving</Button>
        </>
      }
    >
      {error !== null && warning(error)}
      <p>
        Your old save has not been touched. <strong>Nothing is being saved</strong> until you choose.
      </p>
      {recovery === null && <p>No part of it can be loaded on its own.</p>}
      <p>Before anything replaces the old save, the game keeps a copy. You can export that copy from the Save section of Options.</p>
      {exported !== null && (
        <p role="status">
          <span aria-hidden="true">✓ </span>Stored save exported as {exported}.
        </p>
      )}
    </ConfirmDialog>
  );
}
