import { useEffect, useId, useRef } from 'react';
import { CONTROL_GROUPS } from '../input/keymap';
import { Button } from '../kit';
import { useUiStore } from '../stores/uiStore';
import styles from './KeyboardHelpModal.module.css';

/**
 * Keyboard shortcuts modal opened with `?` or the map's `?` button (ETH-206).
 * Reads `CONTROL_GROUPS` from `keymap.ts` so it always matches Options -> Controls.
 */
export function KeyboardHelpModal() {
  const open = useUiStore((s) => s.helpOpen);
  const setHelpOpen = useUiStore((s) => s.setHelpOpen);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      closeRef.current?.focus();
    } else if (triggerRef.current !== null) {
      const el = triggerRef.current;
      triggerRef.current = null;
      el.focus();
    }
  }, [open]);

  if (!open) return null;

  const close = () => setHelpOpen(false);

  return (
    <div className={styles.backdrop} onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={styles.modal}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            Keyboard Shortcuts
          </h2>
          <Button ref={closeRef} variant="ghost" onClick={close}>
            <span aria-hidden="true">✕</span> Close
          </Button>
        </header>
        <div className={styles.body}>
          {CONTROL_GROUPS.map((group) => (
            <section key={group.title} className={styles.group}>
              <h3 className={styles.groupTitle}>{group.title}</h3>
              <dl className={styles.list}>
                {group.entries.map((entry) => (
                  <div key={entry.keys} className={styles.row}>
                    <dt>
                      <kbd className={styles.kbd}>{entry.keys}</kbd>
                    </dt>
                    <dd className={styles.label}>{entry.label}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
