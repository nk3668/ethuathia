import { useState } from 'react';
import { useProfileStore } from '../stores/profileStore';

export interface RecoveryWindow {
  /** The window has something to ask or tell. */
  open: boolean;
  /** Why the chosen profile isn't written yet, or null. */
  unwritten: string | null;
  setUnwritten(error: string | null): void;
  /** The chosen profile is being written, so the window stays. */
  writing: boolean;
  setWriting(writing: boolean): void;
}

/**
 * When the save recovery window shows (ETH-309). A save that fails to load opens it, and it stays
 * until a choice has gone ahead.
 */
export function useRecoveryWindow(): RecoveryWindow {
  const failed = useProfileStore((s) => s.status === 'failed');
  const [unwritten, setUnwritten] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  return { open: failed || writing || unwritten !== null, unwritten, setUnwritten, writing, setWriting };
}
