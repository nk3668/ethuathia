import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button, Tooltip } from '../kit';
import { MENU_WINDOWS, useUiStore } from '../stores/uiStore';
import type { MenuWindow } from '../stores/uiStore';
import styles from './MenuButton.module.css';
import { WINDOW_TITLES } from './windowTitles';

const ABOUT: Readonly<Record<MenuWindow, string>> = {
  town: 'Buy upgrades; most apply from the next run.',
  codex: 'What your expeditions have discovered.',
  graveyard: 'Those who did not come back.',
  stats: 'This run and past runs.',
  options: 'Settings, controls and saves.',
};

/**
 * The top bar's Menu (ETH-395): a list of the windows that open over the run. Opening the menu or
 * a window leaves the run as it is. Arrow keys, Home and End move in the list; Escape closes it.
 */
export function MenuButton({ narrow }: { narrow: boolean }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    items.current[0]?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return;
    // Handled keys are marked, so the keymap leaves them alone.
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    const at = items.current.indexOf(document.activeElement as HTMLButtonElement);
    const n = MENU_WINDOWS.length;
    const to =
      event.key === 'ArrowDown'
        ? (at + 1) % n
        : event.key === 'ArrowUp'
          ? (at - 1 + n) % n
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? n - 1
              : null;
    if (to === null) return;
    event.preventDefault();
    items.current[to]?.focus();
  };

  return (
    <div
      ref={root}
      className={styles.wrap}
      onKeyDown={onKeyDown}
      // Tabbing out of the list closes it.
      onBlur={(e) => {
        if (e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <Tooltip placement="bottom" suppressed={open} content="Menu: Town, Codex, Graveyard, Stats and Options.">
        <Button
          ref={trigger}
          variant="ghost"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          <span aria-hidden="true">≡</span>
          {narrow ? <span className="sr-only">Menu</span> : ' Menu'}
        </Button>
      </Tooltip>
      {open && (
        <ul id={menuId} role="menu" aria-label="Menu" className={styles.menu}>
          {MENU_WINDOWS.map((id, i) => (
            <li key={id} role="none">
              <button
                ref={(el) => {
                  items.current[i] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={styles.item}
                aria-describedby={`${menuId}-${id}`}
                aria-label={WINDOW_TITLES[id]}
                onClick={() => {
                  // Focus is on the Menu button when the window opens, so closing returns it there.
                  close();
                  useUiStore.getState().setOpenWindow(id);
                }}
              >
                <span className={styles.title}>{WINDOW_TITLES[id]}</span>
                <span id={`${menuId}-${id}`} className={styles.about}>
                  {ABOUT[id]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
