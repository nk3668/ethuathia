import type { ComponentType } from 'react';
import { CodexModal } from '../codex/CodexPanel';
import { ModalWindow } from '../kit/ModalWindow';
import { GraveyardPanel } from '../stats/GraveyardPanel';
import { StatsPanel } from '../stats/StatsPanel';
import { useUiStore } from '../stores/uiStore';
import type { MenuWindow } from '../stores/uiStore';
import { TownPanel } from '../town/TownPanel';
import { OptionsPanel } from './OptionsPanel';
import { SaveOptions } from './SaveOptions';
import { WINDOW_TITLES } from './windowTitles';

function Options() {
  return (
    <>
      <OptionsPanel />
      <SaveOptions />
    </>
  );
}

/** What each window holds. The Codex brings its own window, which the Prepare screen opens too. */
const CONTENT: Readonly<Record<Exclude<MenuWindow, 'codex'>, ComponentType>> = {
  town: () => <TownPanel />,
  graveyard: GraveyardPanel,
  stats: StatsPanel,
  options: Options,
};

/** The window open over the screen, if any (ETH-395). */
export function MenuWindows() {
  const open = useUiStore((s) => s.openWindow);
  if (open === null) return null;
  if (open === 'codex') return <CodexModal />;
  const Content = CONTENT[open];
  return (
    <ModalWindow key={open} title={WINDOW_TITLES[open]} onClose={() => useUiStore.getState().setOpenWindow(null)}>
      <Content />
    </ModalWindow>
  );
}
