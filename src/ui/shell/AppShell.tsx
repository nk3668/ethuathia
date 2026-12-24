import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useKeymap } from '../input/useKeymap';
import { PrepareScreen } from '../prepare/PrepareScreen';
import { useRunStore } from '../stores/runStore';
import { useUiStore } from '../stores/uiStore';
import styles from './AppShell.module.css';
import { KeyboardHelpModal } from './KeyboardHelpModal';
import { LogPanel } from './LogPanel';
import { LogResizer } from './LogResizer';
import { MapArea } from './MapArea';
import { MenuWindows } from './MenuWindows';
import { PartyColumn } from './PartyColumn';
import { RunSummary } from './RunSummary';
import { SideDrawer, SidePanel } from './SidePanel';
import { StartOverDialog } from './StartOverDialog';
import { TopBar } from './TopBar';
import { NARROW_QUERY, useMediaQuery } from './useMediaQuery';

/**
 * The in-run screen (docs/VISUAL-DESIGN.md §3): a CSS grid with five named areas, `topbar`,
 * `party`, `map`, `tabs` (the right panel) and `log`. Below about 1000px wide (`NARROW_QUERY`) the
 * right panel becomes a drawer opened from the top bar and the party cards go compact. The top
 * bar's Menu opens windows over the whole screen (`MenuWindows`).
 *
 * Between runs (`runStore.screen` is `prepare`) the Prepare Expedition Hub fills the entire
 * main area (no narrow sidebar or drawer); the top bar stays in camp mode.
 */
export function AppShell() {
  const narrow = useMediaQuery(NARROW_QUERY);
  const logHeight = useUiStore((s) => s.logHeight);
  const logCollapsed = useUiStore((s) => s.logCollapsed);
  const drawerOpen = useUiStore((s) => s.drawerOpen);
  const sidePanelCollapsed = useUiStore((s) => s.sidePanelCollapsed);
  const windowOpen = useUiStore((s) => s.openWindow !== null);
  const helpOpen = useUiStore((s) => s.helpOpen);
  const startOverOpen = useUiStore((s) => s.startOverOpen);
  const setStartOverOpen = useUiStore((s) => s.setStartOverOpen);
  // Counts Start overs, so the Prepare screen is built afresh for each new game (ETH-399).
  const [game, setGame] = useState(0);
  const screen = useRunStore((s) => s.screen);
  const summaryShown = useRunStore((s) => s.summaryOpen || s.pastRun !== null);
  const setDrawerOpen = useUiStore((s) => s.setDrawerOpen);
  const setSidePanelCollapsed = useUiStore((s) => s.setSidePanelCollapsed);
  const drawerId = useId();
  const drawerButton = useRef<HTMLButtonElement>(null);
  // Space and 1–5 (src/ui/input/keymap.ts) work anywhere on this screen, drawer open or not.
  useKeymap();

  // The drawer only exists in the narrow in-run layout; widening the window shows the panel in place.
  const drawerShown = screen === 'run' && narrow && drawerOpen;
  const showWideSide = screen === 'run' && !narrow && !sidePanelCollapsed;

  // Focus goes back to the button that opened the drawer when it closes.
  const wasShown = useRef(drawerShown);
  useEffect(() => {
    if (wasShown.current && !drawerShown) drawerButton.current?.focus();
    wasShown.current = drawerShown;
  }, [drawerShown]);

  // A window doesn't outlive the screen it was opened over.
  const lastScreen = useRef(screen);
  useEffect(() => {
    if (lastScreen.current === screen) return;
    lastScreen.current = screen;
    useUiStore.getState().setOpenWindow(null);
  }, [screen]);

  const behindDrawer = drawerShown || windowOpen || helpOpen || startOverOpen || undefined;
  const gridStyle = { '--log-height': `${logHeight}px` } as CSSProperties;

  return (
    <div className={styles.shell} data-layout={narrow ? 'narrow' : 'wide'} style={gridStyle}>
      <div className={styles.topbar} inert={behindDrawer}>
        <TopBar
          narrow={narrow}
          drawerOpen={drawerShown}
          drawerId={drawerId}
          onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
          drawerButtonRef={drawerButton}
          sidePanelCollapsed={sidePanelCollapsed}
          onExpandSidePanel={() => setSidePanelCollapsed(false)}
        />
      </div>
      <main
        className={styles.main}
        data-screen={screen}
        data-side-collapsed={screen === 'run' && !narrow && sidePanelCollapsed ? 'true' : undefined}
        data-log-collapsed={screen === 'run' && logCollapsed ? 'true' : undefined}
        inert={behindDrawer}
      >
        {screen === 'prepare' ? (
          <div className={styles.prepare}>
            <PrepareScreen key={game} />
          </div>
        ) : (
          <>
            <div className={styles.party}>
              <PartyColumn compact={narrow} />
            </div>
            <div className={styles.map}>
              <MapArea />
            </div>
          </>
        )}
        {showWideSide && (
          <div className={styles.tabs}>
            <SidePanel className={styles.fill} onCollapse={() => setSidePanelCollapsed(true)} />
          </div>
        )}
        {screen === 'run' && (
          <div className={styles.log}>
            {!logCollapsed && <LogResizer />}
            <LogPanel />
          </div>
        )}
      </main>
      {drawerShown && <SideDrawer id={drawerId} inert={windowOpen || helpOpen || startOverOpen} onClose={() => setDrawerOpen(false)} />}
      {/* The keyboard help and a run summary (reopened from Stats) sit above a window. */}
      <div className={styles.windows} inert={helpOpen || summaryShown || startOverOpen || undefined}>
        <MenuWindows />
      </div>
      <div className={styles.windows} inert={startOverOpen || undefined}>
        <KeyboardHelpModal />
        <RunSummary />
      </div>
      {startOverOpen && (
        <StartOverDialog
          onCancel={() => setStartOverOpen(false)}
          onStarted={() => {
            setStartOverOpen(false);
            setGame((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
