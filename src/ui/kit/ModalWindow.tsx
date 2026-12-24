import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import styles from './ModalWindow.module.css';

export interface ModalWindowProps {
  title: string;
  /** Beside the title, at the right: a count, for example. */
  extra?: ReactNode;
  onClose(): void;
  children: ReactNode;
}

/**
 * A large window over the screen, with a title and a close button. It is a modal dialog: the
 * screen behind it must be made `inert` by whoever renders it. Escape, the backdrop or the Close
 * button closes it, focus starts on Close, and returns to what had it when the window opened.
 */
export function ModalWindow({ title, extra, onClose, children }: ModalWindowProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  // Read while rendering: by the time effects run the screen behind is already inert.
  const [trigger] = useState(() => document.activeElement);

  useEffect(() => {
    closeRef.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [trigger]);

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        // Focusable, so a click on bare content keeps the keys inside the window.
        tabIndex={-1}
        className={styles.window}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !e.defaultPrevented) {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {extra !== undefined && <span className={styles.extra}>{extra}</span>}
          <Button ref={closeRef} variant="ghost" className={styles.close} onClick={onClose}>
            <span aria-hidden="true">✕</span> Close
          </Button>
        </header>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
