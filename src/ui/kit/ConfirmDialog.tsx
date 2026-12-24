import { useEffect, useId, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import styles from './ConfirmDialog.module.css';

export interface ConfirmDialogProps {
  title: string;
  /** What is about to happen, read out as the dialog's description. */
  children: ReactNode;
  /** The buttons. Put the safe one first and give it `initialFocusRef`. */
  actions: ReactNode;
  initialFocusRef: RefObject<HTMLButtonElement | null>;
  /** Escape. The backdrop does nothing, so a stray click can't decide anything. */
  onCancel(): void;
}

/**
 * A small question over everything else. It is a modal dialog: whoever renders it must make the
 * rest of the screen `inert`. Focus starts on `initialFocusRef` and returns to what had it when
 * the dialog opened, if that is still there. No key pressed in it reaches the screen behind.
 */
export function ConfirmDialog({ title, children, actions, initialFocusRef, onCancel }: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  // Read while rendering: by the time effects run the screen behind is already inert.
  const [trigger] = useState(() => document.activeElement);

  useEffect(() => {
    initialFocusRef.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [trigger, initialFocusRef]);

  return (
    // Pressing on the backdrop must not move focus out of the dialog.
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        // Focusable, so a click on bare content keeps the keys inside the dialog.
        tabIndex={-1}
        className={styles.dialog}
        onKeyDown={(e) => {
          // The keymap on the window (Space, speeds, Escape for a window below) never sees these.
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <div id={bodyId} className={styles.body}>
          {children}
        </div>
        <div className={styles.actions}>{actions}</div>
      </div>
    </div>
  );
}
