import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { decodeSave } from '../../meta';
import { downloadTextFile, readTextFile } from '../../platform';
import { Button, ConfirmDialog } from '../kit';
import { saveGeneration, useProfileStore } from '../stores/profileStore';
import type { ChoiceOptions, ChoiceResult } from '../stores/profileStore';
import { useRunActive, useRunStore } from '../stores/runStore';
import { useUiStore } from '../stores/uiStore';
import { saveFileName } from './saveFileName';
import { SAVE_SECTION_NAMES } from './saveSectionNames';
import { LOAD_FAULT_TEXT, LOSE_OLD_SAVE_TEXT } from './saveWords';
import { useSaveBackup } from './useSaveBackup';
import styles from './SaveRecoveryDialog.module.css';

type Step = 'choose' | 'load' | 'import' | 'lose';

type Choice = (options?: ChoiceOptions) => Promise<ChoiceResult>;

export interface SaveRecoveryDialogProps {
  /** A choice was made but the write failed: why. */
  unwritten: string | null;
  onUnwritten(error: string | null): void;
  /** A choice is being written. */
  writing: boolean;
  onWriting(writing: boolean): void;
  /** Another profile has replaced the one on screen. */
  onReplaced(): void;
  /** Opens the Start over confirmation. */
  onStartOver(): void;
}

/**
 * What to do about a save that couldn't be loaded (ETH-309): load what can be read, import a
 * backup or start over. The store copies the old save aside before any of them replaces it, and if
 * it can't, a second question asks whether to lose it. There is no way past the window but a choice.
 */
export function SaveRecoveryDialog(props: SaveRecoveryDialogProps) {
  const { unwritten, writing, onUnwritten, onWriting, onReplaced, onStartOver } = props;
  const error = useProfileStore((s) => s.error);
  const recovery = useProfileStore((s) => s.recovery);
  const loadFault = useProfileStore((s) => s.loadFault);
  const noCopy = useProfileStore((s) => s.noCopy);
  const failed = useProfileStore((s) => s.status === 'failed');
  const [step, setStep] = useState<Step>('choose');
  const [problem, setProblem] = useState<string | null>(null);
  const [exported, setExported] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [working, setWorking] = useState(false);
  // The choice waiting on "lose the old file?".
  const pending = useRef<Choice | null>(null);
  const backup = useSaveBackup(failed);
  // Read again for the second question, in case the first read found nothing.
  const late = useSaveBackup(failed && step === 'lose');
  const runActive = useRunActive();
  const firstRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Set at once, unlike `working`, so a second click before the next render does nothing.
  const busy = useRef(false);
  // File reads can finish after Back or a newer import, before any write has started.
  const fileRead = useRef<symbol | null>(null);
  // Tracks mount so post-await callbacks cannot reopen the dialog after dismissal or unmount.
  const mounted = useRef(true);
  const textId = useId();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      fileRead.current = null;
    };
  }, []);

  // Each step brings new buttons (and a finished retry re-enables them): focus moves to the first.
  useEffect(() => {
    if (!working) firstRef.current?.focus();
  }, [step, unwritten, working]);

  const go = (next: Step) => {
    fileRead.current = null;
    setProblem(null);
    setStep(next);
  };

  /** Copies the old save aside, ends anything played on the blank town, then replaces it. */
  const replace = async (choose: Choice, options?: ChoiceOptions) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setProblem(null);
    const stop = (result: ChoiceResult & { ok: false }) => {
      busy.current = false;
      if (!mounted.current) return;
      setWorking(false);
      if (result.noCopy) {
        pending.current = choose;
        setStep('lose');
      } else setProblem(result.error);
    };
    const kept = await useProfileStore.getState().keepOriginal(options);
    if (!kept.ok) {
      stop(kept);
      return;
    }
    if (!mounted.current) {
      busy.current = false;
      return;
    }
    useRunStore.getState().abandonRun();
    useUiStore.getState().resetForNewGame();
    onWriting(true);
    const result = await choose(options);
    onWriting(false);
    // The window can stay up to say the write failed, so its buttons must work again.
    busy.current = false;
    if (!mounted.current) return;
    setWorking(false);
    if (!result.ok && result.unchanged) {
      stop(result);
      return;
    }
    const currentGen = saveGeneration();
    onReplaced();
    // An import reports a failed write through the store alone.
    const writeError = result.ok ? useProfileStore.getState().error : result.error;
    if (writeError !== null && mounted.current && saveGeneration() === currentGen) onUnwritten(writeError);
  };

  const runImport = (source: string) => {
    if (busy.current) return;
    fileRead.current = null;
    // Checked first, so a wrong file changes nothing.
    const decoded = decodeSave(source);
    if (!decoded.ok) {
      setProblem(`Import failed: ${decoded.error}`);
      return;
    }
    void replace((options) => useProfileStore.getState().importSave(source, options));
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy.current) return;
    const read = Symbol();
    fileRead.current = read;
    const generation = saveGeneration();
    const isCurrent = () => mounted.current && fileRead.current === read && saveGeneration() === generation;
    setProblem(null);
    let source: string;
    try {
      source = await readTextFile(file);
    } catch {
      if (isCurrent()) setProblem('Import failed: The selected file could not be read.');
      return;
    }
    if (isCurrent()) runImport(source);
  };

  const storedText = backup.read() ?? (late.asStored ? late.read() : null);
  const exportStored = () => {
    const stored = storedText;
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
      const startedGen = saveGeneration();
      busy.current = true;
      // Keep focus inside the dialog once the buttons are disabled so Escape still reaches it.
      firstRef.current?.closest<HTMLElement>('[role="alertdialog"]')?.focus();
      setWorking(true);
      const result = await useProfileStore.getState().retrySave();
      busy.current = false;
      if (!mounted.current) return;
      setWorking(false);
      if (saveGeneration() === startedGen) onUnwritten(result.ok ? null : result.error);
    };
    return (
      <ConfirmDialog
        title="Your town is not saved yet"
        initialFocusRef={firstRef}
        onCancel={() => onUnwritten(null)}
        actions={
          <>
            <Button ref={firstRef} disabled={working} onClick={() => void retry()}>
              Try again
            </Button>
            <Button disabled={working} onClick={() => onUnwritten(null)}>
              Continue without saving
            </Button>
          </>
        }
      >
        {warning(unwritten)}
        <p>The game keeps trying. If you close it before that works, the old save comes back.</p>
        {working && <p role="status">Writing your save…</p>}
      </ConfirmDialog>
    );
  }

  const ending = runActive && <p>The run in progress ends now, without banking anything.</p>;

  if (writing) {
    return (
      <ConfirmDialog
        title="Writing your save"
        initialFocusRef={firstRef}
        onCancel={() => undefined}
        actions={
          <Button ref={firstRef} disabled>
            Please wait
          </Button>
        }
      >
        <p role="status">Writing the new save…</p>
      </ConfirmDialog>
    );
  }

  const exportedLine = exported !== null && (
    <p role="status">
      <span aria-hidden="true">✓ </span>Stored save exported as {exported}.
    </p>
  );

  if (step === 'lose') {
    return (
      <ConfirmDialog
        title="Replace the old save without a copy?"
        initialFocusRef={firstRef}
        onCancel={working ? () => undefined : () => go('choose')}
        actions={
          <>
            <Button ref={firstRef} disabled={working} onClick={() => go('choose')}>
              Keep the old save
            </Button>
            {storedText !== null && (
              <Button disabled={working} onClick={exportStored}>
                Export the stored save
              </Button>
            )}
            <Button
              className={styles.destroy}
              disabled={working}
              onClick={(e) => {
                // The second half of a double click must not answer a question it never saw.
                if (e.detail > 1 || pending.current === null) return;
                void replace(pending.current, { loseOldSave: true });
              }}
            >
              <span aria-hidden="true">⚠ </span>Replace it and lose the old file
            </Button>
          </>
        }
      >
        {warning(LOSE_OLD_SAVE_TEXT)}
        {exportedLine}
        {ending}
        {problem !== null && warning(problem)}
      </ConfirmDialog>
    );
  }

  const section = (key: string) => <li key={key}>{SAVE_SECTION_NAMES[key as keyof typeof SAVE_SECTION_NAMES]}</li>;

  if (step === 'load' && recovery !== null) {
    return (
      <ConfirmDialog
        title="Load what can be read?"
        initialFocusRef={firstRef}
        onCancel={working ? () => undefined : () => go('choose')}
        actions={
          <>
            <Button ref={firstRef} disabled={working} onClick={() => go('choose')}>
              Back
            </Button>
            <Button
              disabled={working}
              onClick={(e) => {
                // The second half of a double click must not answer a question it never saw.
                if (e.detail <= 1) void replace((options) => useProfileStore.getState().recoverSave(options));
              }}
            >
              Load and start these fresh
            </Button>
          </>
        }
      >
        <p>
          These parts of your save are damaged. They <strong>would start fresh</strong>:
        </p>
        <ul className={styles.lost}>
          {recovery.damaged.map(section)}
        </ul>
        {recovery.missing.length > 0 && (
          <>
            <p>
              The save holds nothing for these, so they <strong>start fresh</strong> too:
            </p>
            <ul className={styles.lost}>{recovery.missing.map(section)}</ul>
          </>
        )}
        <p>Everything not listed here loads from the save.</p>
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
        onCancel={working ? () => undefined : () => go('choose')}
        actions={
          <>
            <Button ref={firstRef} disabled={working} onClick={() => go('choose')}>
              Back
            </Button>
            <Button
              disabled={working}
              onClick={() => {
                fileRead.current = null;
                fileRef.current?.click();
              }}
            >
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
            <Button ref={firstRef} disabled={working} onClick={() => go('load')}>
              Load what can be read
            </Button>
          )}
          <Button ref={recovery === null ? firstRef : undefined} disabled={working} onClick={() => go('import')}>
            Import a backup
          </Button>
          <Button disabled={working} onClick={onStartOver}>
            Start over
          </Button>
          <Button disabledReason={working ? 'Writing the save.' : backup.reason} onClick={exportStored}>
            Export the stored save
          </Button>
        </>
      }
    >
      {loadFault !== null && warning(LOAD_FAULT_TEXT[loadFault])}
      <p>
        Your old save has not been touched. <strong>Nothing is being saved</strong> until you choose.
      </p>
      {recovery === null && <p>No part of it can be loaded on its own.</p>}
      {noCopy ? (
        <p>The game can’t keep a copy of the old save.</p>
      ) : (
        <p>Before anything replaces the old save, the game keeps a copy. You can export that copy from the Save section of Options.</p>
      )}
      {exportedLine}
      {error !== null && <p className={styles.detail}>Detail for a bug report: {error}</p>}
    </ConfirmDialog>
  );
}
