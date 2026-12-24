import type { LoadFault } from '../stores/profileStore';

/** Why the save didn't load, in the player's words (ETH-309). */
export const LOAD_FAULT_TEXT: Readonly<Record<LoadFault, string>> = {
  damaged: 'Parts of your save are damaged, so it could not be loaded.',
  newer: 'Your save was made by a newer version of the game. Update the game to open it.',
  notSave: 'What is stored can’t be read as a save.',
  unreadable: 'Your save file can’t be read at all.',
};

/** What is asked when no copy of the old save can be kept: it couldn't be read, or copying it failed. */
export const LOSE_OLD_SAVE_TEXT = 'No copy of the old save could be kept. If you go on, the old file is lost for good.';
