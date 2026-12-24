import { useState } from 'react';
import { useProfileStore } from '../stores/profileStore';

export interface RecoveryWindow {
  /** The window has something to ask or tell. */
  open: boolean;
  /** The player is playing on without saving, so the warning stays on screen. */
  unsaved: boolean;
  /** Why the chosen profile isn't written yet, or null. */
  unwritten: string | null;
  setUnwritten(error: string | null): void;
  /** The chosen profile is being written, so the window stays. */
  writing: boolean;
  setWriting(writing: boolean): void;
  dismiss(): void;
  reopen(): void;
}

/** When the save recovery window and its warning show (ETH-309). A save that fails to load opens it. */
export function useRecoveryWindow(): RecoveryWindow {
  const failed = useProfileStore((s) => s.status === 'failed');
  const [dismissed, setDismissed] = useState(false);
  const [unwritten, setUnwritten] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  // A later failure opens the window again.
  if (!failed && dismissed) setDismissed(false);

  return {
    open: writing || unwritten !== null || (failed && !dismissed),
    unsaved: failed && dismissed,
    unwritten,
    setUnwritten,
    writing,
    setWriting,
    dismiss: () => setDismissed(true),
    reopen: () => setDismissed(false),
  };
}
