import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { EntityId } from '../../sim';
import { keyHint } from '../input/keymap';
import { Button, Panel, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import { useBuildLinks } from '../tactics/useTactics';
import { HeroDetails } from './HeroDetails';
import { PartyOverview } from './PartyOverview';
import styles from './SidePanel.module.css';

/**
 * The right panel (ETH-395): the selected adventurer's details, or with nobody selected the
 * party's tactics and a line per adventurer.
 */
export function SidePanel({ className, onCollapse }: { className?: string; onCollapse?: () => void }) {
  const selected = useUiStore((s) => s.selected);
  // The selected member's 1-based slot, or 0 with nobody (or a stranger) selected.
  const slot = useSimStore((s) => (s.snapshot?.party.findIndex((m) => m.id === selected) ?? -1) + 1);
  const shown = slot > 0 ? selected : null;
  const links = useBuildLinks();
  const sideKeys = keyHint({ type: 'toggleSidePanel' });

  // A click that swaps the view removes what was clicked: focus goes to its counterpart.
  const backRef = useRef<HTMLButtonElement>(null);
  const lines = useRef(new Map<EntityId, HTMLButtonElement>());
  const focusNext = useRef<{ to: 'back' } | { to: 'line'; id: EntityId } | null>(null);
  useEffect(() => {
    const next = focusNext.current;
    if (next === null) return;
    focusNext.current = null;
    if (next.to === 'back') backRef.current?.focus();
    else lines.current.get(next.id)?.focus();
  }, [shown]);

  const actions =
    onCollapse === undefined ? undefined : (
      <Tooltip content={`Hide side panel to widen the map.${sideKeys.hint ? ` ${sideKeys.hint}` : ''}`}>
        <Button
          variant="ghost"
          aria-label="Collapse side panel"
          aria-keyshortcuts={sideKeys.keys || undefined}
          onClick={onCollapse}
        >
          <span aria-hidden="true">»</span>
        </Button>
      </Tooltip>
    );

  return (
    <Panel
      title={shown === null ? 'Tactics' : 'Adventurer'}
      // The region keeps one name whatever the heading says.
      aria-label="Side panel"
      aria-labelledby={undefined}
      actions={actions}
      className={className}
    >
      {shown === null ? (
        <PartyOverview
          links={links}
          lineRef={(id, line) => {
            if (line === null) lines.current.delete(id);
            else lines.current.set(id, line);
          }}
          onOpen={(id) => {
            focusNext.current = { to: 'back' };
            useUiStore.getState().select(id);
          }}
        />
      ) : (
        <HeroDetails
          // A new hero starts from a clean set of controls (build names, delete prompts).
          key={shown}
          id={shown}
          slot={slot}
          links={links}
          backRef={backRef}
          onBack={() => {
            focusNext.current = { to: 'line', id: shown };
            useUiStore.getState().select(null);
          }}
        />
      )}
    </Panel>
  );
}

export interface SideDrawerProps {
  id: string;
  /** True while a higher modal (a menu window or the keyboard help) covers the drawer, keeping focus inside it. */
  inert?: boolean;
  onClose(): void;
}

/**
 * The side panel as a slide-over drawer, for narrow windows. It is a modal dialog: the shell
 * makes everything behind it inert, Escape and the backdrop close it, and focus starts on its
 * close button.
 */
export function SideDrawer({ id, inert, onClose }: SideDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <div className={styles.overlay} inert={inert || undefined}>
      <div className={styles.backdrop} aria-hidden="true" onClick={onClose} />
      <div
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label="Side panel"
        className={styles.drawer}
        onKeyDown={onKeyDown}
      >
        <div className={styles.drawerHeader}>
          <Button ref={closeRef} variant="ghost" onClick={onClose}>
            <span aria-hidden="true">✕</span> Close
          </Button>
        </div>
        <SidePanel className={styles.drawerPanel} />
      </div>
    </div>
  );
}
