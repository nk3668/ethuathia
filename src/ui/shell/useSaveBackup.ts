import { useEffect, useState } from 'react';
import { useProfileStore } from '../stores/profileStore';

export interface SaveBackup {
  /** Why there is no backup to give, or undefined when there is one. */
  reason: string | undefined;
  /** The backup is a copy of the stored save, not of the profile in memory. */
  asStored: boolean;
  /** The text to export, or null while there is none. */
  read(): string | null;
}

/**
 * What an export of the save holds (ETH-399, ETH-402). After a failed load (`failed`) the profile in
 * memory is a blank game, so the export is the stored text as it is.
 */
export function useSaveBackup(failed: boolean): SaveBackup {
  const [stored, setStored] = useState<{ text: string | null } | null>(null);

  useEffect(() => {
    if (!failed) return;
    let live = true;
    void useProfileStore
      .getState()
      .storedSave()
      .then((text) => {
        if (live) setStored({ text });
      });
    // Forgotten on the way out, so a later failure never shows an earlier read.
    return () => {
      live = false;
      setStored(null);
    };
  }, [failed]);

  const reason = !failed
    ? undefined
    : stored === null
      ? 'Reading the stored save.'
      : stored.text === null
        ? 'The stored save can’t be read, so there is nothing to back up.'
        : undefined;

  return {
    reason,
    asStored: failed && typeof stored?.text === 'string',
    read: () => (failed ? (stored?.text ?? null) : useProfileStore.getState().exportSave()),
  };
}
