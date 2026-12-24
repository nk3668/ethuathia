import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { decodeSave } from '../../meta';
import { downloadTextFile, readTextFile } from '../../platform';
import { Button } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import type { ChoiceOptions, SaveStatus } from '../stores/profileStore';
import { useRunActive, useRunStore } from '../stores/runStore';
import { useUiStore } from '../stores/uiStore';
import { saveFileName } from './saveFileName';
import { LOSE_UNREADABLE_TEXT } from './saveWords';
import { useSaveBackup } from './useSaveBackup';
import styles from './SaveOptions.module.css';

const TIME_FORMAT = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

interface Message {
  readonly tone: 'good' | 'bad' | 'busy';
  readonly text: string;
}

/** Forgets import `notice` once this section has gone, so it isn't said on a later visit. */
function useDropOnLeave(notice: number | null): void {
  const owned = useRef<number | null>(null);
  const here = useRef(false);
  useEffect(() => {
    if (notice !== null) owned.current = notice;
  }, [notice]);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      // Later, because React may take an effect down and put it straight back.
      queueMicrotask(() => {
        if (!here.current && owned.current !== null) useUiStore.getState().dropImportNotice(owned.current);
      });
    };
  }, []);
}

/**
 * The Save section of the Options tab: save status, save now, export to text or a file, import
 * with validation, and Start over (`StartOverDialog`, ETH-399). Everything stays on this machine.
 */
export function SaveOptions() {
  const status = useProfileStore((s) => s.status);
  const error = useProfileStore((s) => s.error);
  const notes = useProfileStore((s) => s.notes);
  const lastSavedAt = useProfileStore((s) => s.lastSavedAt);
  const storeLabel = useProfileStore((s) => s.storeLabel);
  const save = useProfileStore((s) => s.save);
  const importSave = useProfileStore((s) => s.importSave);
  const hasOriginal = useProfileStore((s) => s.hasOriginal);
  const recoverable = useProfileStore((s) => s.recovery !== null);

  const [text, setText] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  // An import rebuilds the screen, so the Save section that comes after it is the one to report it.
  const justImported = useUiStore((s) => s.justImported);
  useEffect(() => {
    if (justImported) useUiStore.getState().seenImport();
  }, [justImported]);
  const writingImport = useUiStore((s) => s.importWriting !== null);
  const notice = useUiStore((s) => s.importNotice);
  useDropOnLeave(notice);
  const unwritten = useProfileStore((s) => (s.dirty ? s.error : null));
  const runActive = useRunActive();
  const importing = useRef(false);
  const outcome: Message | null =
    message ??
    (writingImport
      ? { tone: 'busy', text: 'Writing the imported save…' }
      : notice === null
        ? null
        : unwritten === null
          ? { tone: 'good', text: 'Save imported.' }
          : { tone: 'bad', text: `Save imported, but it isn’t saved yet. ${unwritten}` });
  const importReason = writingImport ? 'Writing the imported save.' : undefined;
  const fileRef = useRef<HTMLInputElement>(null);
  // An import waiting on "lose the old file?".
  const [losing, setLosing] = useState<string | null>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (losing !== null) keepRef.current?.focus();
  }, [losing]);
  const textId = useId();
  const backup = useSaveBackup(status === 'failed');
  // While loading, too, the profile in memory is a blank game.
  const exportReason = status === 'loading' ? 'Still loading your save.' : backup.reason;

  const exportText = () => {
    const exported = backup.read();
    if (exported !== null) setText(exported);
  };

  const exportFile = () => {
    const exported = backup.read();
    if (exported !== null) downloadTextFile(saveFileName(new Date()), exported);
  };

  const exportOriginal = async () => {
    const original = await useProfileStore.getState().originalSave();
    if (original !== null) downloadTextFile(saveFileName(new Date()).replace('-save-', '-old-save-'), original);
    else setMessage({ tone: 'bad', text: 'The kept copy can’t be read.' });
  };

  const refused = (result: { error: string; unreadable?: true }, source: string) => {
    if (result.unreadable) {
      setMessage(null);
      setLosing(source);
    } else setMessage({ tone: 'bad', text: `Import failed: ${result.error}` });
  };

  const runImport = async (source: string, options?: ChoiceOptions) => {
    if (importing.current) return;
    importing.current = true;
    setLosing(null);
    setMessage(null);
    useUiStore.setState({ importNotice: null });
    try {
      // Checked and copied first, so a refused import leaves the run going.
      const decoded = decodeSave(source);
      if (!decoded.ok) return refused(decoded, source);
      const kept = await useProfileStore.getState().keepOriginal(options);
      if (!kept.ok) return refused(kept, source);
      // As after Start over: the old run can't end into the imported town.
      useRunStore.getState().abandonRun();
      useUiStore.getState().resetForNewGame();
      let id: number | null = null;
      // The camp is rebuilt as soon as the town is in place: a slow write is waited for there.
      const result = await importSave(source, {
        ...options,
        onPlaced: () => {
          useUiStore.getState().imported();
          id = useUiStore.getState().importWriting;
        },
      });
      useUiStore.getState().importSettled(id);
      if (!result.ok) return refused(result, source);
    } finally {
      importing.current = false;
    }
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await runImport(await readTextFile(file));
  };

  return (
    <section className={styles.section} aria-labelledby={`${textId}-heading`}>
      <h3 id={`${textId}-heading`} className={styles.heading}>
        Save
      </h3>
      <p className={styles.status} role="status">
        {statusLine(status, lastSavedAt, storeLabel)}
        {status === 'failed' && recoverable && ' To load what can be read, use the warning at the top of the screen.'}
      </p>
      {error !== null && (
        <p className={styles.bad} role="alert">
          <span aria-hidden="true">⚠ </span>
          {error}
        </p>
      )}
      {notes.length > 0 && (
        <ul className={styles.notes}>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <div className={styles.row}>
        <Button disabledReason={saveDisabledReason(status)} onClick={() => void save(true)}>
          Save now
        </Button>
        <Button disabledReason={exportReason} onClick={exportText}>
          Export as text
        </Button>
        <Button disabledReason={exportReason} onClick={exportFile}>
          Export to file
        </Button>
      </div>
      {backup.asStored && (
        <p className={styles.status}>Your save could not be loaded, so an export is a copy of it exactly as it is stored.</p>
      )}

      {hasOriginal && (
        <>
          <p className={styles.status}>A save that could not be loaded was kept aside, exactly as it was.</p>
          <div className={styles.row}>
            <Button onClick={() => void exportOriginal()}>Export the kept old save</Button>
          </div>
        </>
      )}

      <label htmlFor={textId} className={styles.label}>
        Save text
      </label>
      <textarea
        id={textId}
        className={styles.text}
        rows={4}
        spellCheck={false}
        value={text}
        placeholder="Exported save text appears here. Paste a save here to import it."
        onChange={(e) => setText(e.target.value)}
      />
      <div className={styles.row}>
        <Button disabledReason={importReason ?? (text.trim() === '' ? 'Paste save text above first.' : undefined)} onClick={() => void runImport(text)}>
          Import text
        </Button>
        <Button disabledReason={importReason} onClick={() => fileRef.current?.click()}>
          Import from file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json,text/plain"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void onFile(e)}
        />
      </div>
      {losing !== null && (status === 'failed' || status === 'loading') && (
        <div role="group" aria-label="Replace the old save without a copy?">
          <p className={styles.bad} role="alert">
            <span aria-hidden="true">⚠ </span>
            {LOSE_UNREADABLE_TEXT}
          </p>
          <div className={styles.row}>
            <Button ref={keepRef} onClick={() => setLosing(null)}>
              Keep the old save
            </Button>
            <Button
              className={styles.danger}
              onClick={(e) => {
                if (e.detail <= 1) void runImport(losing, { loseUnreadable: true });
              }}
            >
              <span aria-hidden="true">⚠ </span>Replace it and lose the old file
            </Button>
          </div>
        </div>
      )}
      {runActive && <p className={styles.status}>Importing ends the run in progress, without banking anything.</p>}
      {outcome && (
        <p className={TONE_CLASS[outcome.tone]} role="status">
          <span aria-hidden="true">{TONE_SIGN[outcome.tone]}</span>
          {outcome.text}
        </p>
      )}

      <div className={styles.row}>
        <Button
          className={styles.danger}
          disabledReason={status === 'loading' ? 'Still loading your save.' : undefined}
          onClick={() => useUiStore.getState().setStartOverOpen(true)}
        >
          Start over
        </Button>
      </div>
    </section>
  );
}

const TONE_CLASS = { good: styles.good, bad: styles.bad, busy: styles.status };
const TONE_SIGN = { good: '✓ ', bad: '⚠ ', busy: '' };

function saveDisabledReason(status: SaveStatus): string | undefined {
  switch (status) {
    case 'loading':
      return 'Still loading your save.';
    case 'failed':
      return 'Saving is paused until you import a save or start over.';
    case 'ready':
      return undefined;
    default:
      return 'Saving is not set up.';
  }
}

function statusLine(status: SaveStatus, lastSavedAt: number | null, storeLabel: string | null): string {
  const where = storeLabel === null ? '' : ` Saves go to ${storeLabel}.`;
  switch (status) {
    case 'loading':
      return 'Loading your save…';
    case 'failed':
      return `Autosave is off until the save is fixed: import a save or start over.${where}`;
    case 'ready':
      return `${lastSavedAt === null ? 'Not saved yet.' : `Last saved ${TIME_FORMAT.format(lastSavedAt)}.`} Autosaves regularly and on close.${where}`;
    default:
      return 'Saving is not set up.';
  }
}
