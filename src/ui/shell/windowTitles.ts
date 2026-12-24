import type { MenuWindow } from '../stores/uiStore';

/** Each menu window's name, on the Menu and on the window itself. */
export const WINDOW_TITLES: Readonly<Record<MenuWindow, string>> = {
  town: 'Town',
  codex: 'Codex',
  graveyard: 'Graveyard',
  stats: 'Stats',
  options: 'Options',
};
