/** The question before an adventurer is dismissed (ETH-068). They leave for good, without a grave. */
import { useRef } from 'react';
import { dismiss, recordOf } from '../../meta';
import { Button, ConfirmDialog } from '../kit';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive } from '../stores/runStore';

export function DismissDialog({ id, onClose }: { readonly id: string; readonly onClose: () => void }) {
  const record = useProfileStore((s) => recordOf(s.profile, id));
  const editRoster = useProfileStore((s) => s.editRoster);
  const runActive = useRunActive();
  const safeRef = useRef<HTMLButtonElement>(null);
  if (record === undefined) return null;
  return (
    <ConfirmDialog
      title={`Dismiss ${record.name}?`}
      initialFocusRef={safeRef}
      onCancel={onClose}
      actions={
        <>
          <Button ref={safeRef} onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              editRoster((p) => dismiss(p, id, { runActive }));
              onClose();
            }}
          >
            Dismiss for good
          </Button>
        </>
      }
    >
      <p>
        {record.name} leaves the guild and can’t be called back. They get no place in the graveyard. A party slot that names them takes a
        recruit of their class and race.
      </p>
    </ConfirmDialog>
  );
}
