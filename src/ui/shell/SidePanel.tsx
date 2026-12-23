import { useEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { CodexTab } from '../codex/CodexPanel';
import { keyHint } from '../input/keymap';
import { Button, Panel, Tabs, Tooltip } from '../kit';
import type { TabItem } from '../kit';
import { StatsPanel } from '../stats/StatsPanel';
import { GraveyardPanel } from '../stats/GraveyardPanel';
import { TacticsPanel } from '../tactics/TacticsPanel';
import { isSideTab, SIDE_TABS, useUiStore } from '../stores/uiStore';
import type { SideTab } from '../stores/uiStore';
import { TownPanel } from '../town/TownPanel';
import { OptionsPanel } from './OptionsPanel';
import { SaveOptions } from './SaveOptions';
import styles from './SidePanel.module.css';

/** Each tab's label and, until its feature lands, a line saying when it will. */
const TAB_INFO: Readonly<Record<SideTab, { label: string; empty?: string }>> = {
  tactics: { label: 'Tactics' },
  town: { label: 'Town' },
  codex: { label: 'Codex' },
  graveyard: { label: 'Graveyard', empty: 'No one has fallen yet.' },
  stats: { label: 'Stats' },
  options: { label: 'Options' },
};

/** Tabs whose feature has landed: one line per tab. The rest show their `empty` line. */
const TAB_CONTENT: Partial<Record<SideTab, ReactNode>> = {
  tactics: <TacticsPanel />,
  town: <TownPanel />,
  codex: <CodexTab />,
  graveyard: <GraveyardPanel />,
  stats: <StatsPanel />,
  options: (
    <>
      <OptionsPanel />
      <SaveOptions />
    </>
  ),
};

const ITEMS: TabItem[] = SIDE_TABS.map((id) => ({
  id,
  label: TAB_INFO[id].label,
  content: TAB_CONTENT[id] ?? <p className={styles.empty}>{TAB_INFO[id].empty}</p>,
}));

/** The tabbed side panel: Tactics, Town, Codex, Graveyard, Stats and Options. */
export function SidePanel({ className, onCollapse }: { className?: string; onCollapse?: () => void }) {
  const tab = useUiStore((s) => s.tab);
  const openTab = useUiStore((s) => s.openTab);
  const sideKeys = keyHint({ type: 'toggleSidePanel' });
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
    <Panel aria-label="Side panel" actions={actions} className={className}>
      <Tabs
        label="Side panel"
        items={ITEMS}
        value={tab}
        onChange={(id) => {
          if (isSideTab(id)) openTab(id);
        }}
        className={styles.tabs}
      />
    </Panel>
  );
}

export interface SideDrawerProps {
  id: string;
  /** True while a higher modal (e.g. `CodexModal`) covers the drawer, keeping focus inside it. */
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
