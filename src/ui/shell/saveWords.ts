import type { LoadFault } from '../stores/profileStore';

/** Why the save didn't load, in the player's words (ETH-309). */
export const LOAD_FAULT_TEXT: Readonly<Record<LoadFault, string>> = {
  damaged: 'Parts of your save are damaged, so it could not be loaded.',
  newer: 'Your save was made by a newer version of the game. Update the game to open it.',
  notSave: 'What is stored can’t be read as a save.',
  unreadable: 'Your save file can’t be read at all.',
};

/** What is asked before a save that can't be read is replaced with no copy. */
export const LOSE_UNREADABLE_TEXT =
  'The old save still can’t be read, so no copy of it can be kept. If you go on, the old file is lost for good.';
