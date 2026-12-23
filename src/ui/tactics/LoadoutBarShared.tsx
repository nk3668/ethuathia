/**
 * Shared UI building blocks for `PartyLoadoutBar` and `BuildBar` (ETH-164): tooltip-wrapped
 * action buttons, accessible inline save/rename/delete controls (never browser prompt/confirm),
 * and `role="status"` notices highlighting skipped locked or over-limit options.
 */
import type { ReactNode } from 'react';
import { MAX_LOADOUT_NAME } from '../../meta';
import { Button, Tooltip } from '../kit';
import type { ButtonProps } from '../kit';
import { cx } from '../kit/cx';
import styles from './tactics.module.css';

export interface LoadoutStatus {
  readonly tone: 'ok' | 'warn' | 'error';
  readonly text: string;
}

export type InlineEditorMode =
  | { readonly kind: 'idle' }
  | { readonly kind: 'save'; readonly draft: string }
  | { readonly kind: 'rename'; readonly draft: string }
  | { readonly kind: 'delete' };

export interface TipButtonProps extends Omit<ButtonProps, 'title'> {
  readonly tooltip: ReactNode;
}

/** A `Button` with a tooltip when enabled, or its `disabledReason` tooltip when disabled. */
export function TipButton({ tooltip, disabledReason, ...rest }: TipButtonProps) {
  if (disabledReason !== undefined && disabledReason !== null && disabledReason !== '') {
    return <Button disabledReason={disabledReason} {...rest} />;
  }
  return (
    <Tooltip content={tooltip}>
      <Button {...rest} />
    </Tooltip>
  );
}

export interface LoadoutInlineEditorProps {
  readonly mode: InlineEditorMode;
  readonly nameLabel: string;
  readonly placeholder: string;
  readonly deleteTargetName: string;
  readonly deleteNote?: string;
  readonly saveExtra?: ReactNode;
  readonly onDraftChange: (draft: string) => void;
  readonly onSubmitName: () => void;
  readonly onConfirmDelete: () => void;
  readonly onCancel: () => void;
}

/** Inline save/rename input or inline delete confirmation rendered inside a bar. */
export function LoadoutInlineEditor({
  mode,
  nameLabel,
  placeholder,
  deleteTargetName,
  deleteNote,
  saveExtra,
  onDraftChange,
  onSubmitName,
  onConfirmDelete,
  onCancel,
}: LoadoutInlineEditorProps) {
  if (mode.kind === 'idle') return null;

  if (mode.kind === 'delete') {
    return (
      <div className={styles.confirmRow} role="group" aria-label={`Confirm deleting ${deleteTargetName}`}>
        <span>
          Delete &ldquo;{deleteTargetName}&rdquo;?{deleteNote === undefined ? '' : ` ${deleteNote}`}
        </span>
        <TipButton
          variant="primary"
          tooltip={`Permanently delete "${deleteTargetName}".`}
          onClick={onConfirmDelete}
        >
          Confirm delete
        </TipButton>
        <TipButton variant="ghost" tooltip="Keep it and cancel." onClick={onCancel}>
          Cancel
        </TipButton>
      </div>
    );
  }

  return (
    <div className={styles.nameForm}>
      <input
        type="text"
        className={styles.nameInput}
        aria-label={nameLabel}
        placeholder={placeholder}
        maxLength={MAX_LOADOUT_NAME}
        value={mode.draft}
        onChange={(e) => onDraftChange(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSubmitName();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
      />
      <TipButton
        variant="primary"
        tooltip={mode.kind === 'save' ? 'Save with this name.' : 'Keep this new name.'}
        onClick={onSubmitName}
      >
        Save
      </TipButton>
      <TipButton variant="ghost" tooltip="Cancel without saving." onClick={onCancel}>
        Cancel
      </TipButton>
      {mode.kind === 'save' && saveExtra}
    </div>
  );
}

/** Live status line reporting applied/saved/renamed/deleted results and any skipped options. */
export function LoadoutStatusNotice({ status }: { readonly status: LoadoutStatus | null }) {
  if (status === null) return null;
  return (
    <p
      role="status"
      className={cx(
        styles.notice,
        status.tone === 'warn' && styles.noticeWarn,
        status.tone === 'error' && styles.noticeError,
      )}
    >
      {status.text}
    </p>
  );
}
