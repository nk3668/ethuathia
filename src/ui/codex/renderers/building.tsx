/**
 * Town buildings: the Town tab shows them, so the Codex leaves them out, all but the Cartographer
 * (ETH-301), which is listed once it is in the game and the dungeon of its quest is open. `Explain` still
 * names them all.
 */
import { BUILDING_CARTOGRAPHER, BUILDINGS } from '../../../content';
import { isBuildingShown } from '../../../meta';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: BUILDINGS,
  label: 'Buildings',
  order: 210,
  alwaysKnown: true,
  visible: (def, profile) => def.id === BUILDING_CARTOGRAPHER.id && isBuildingShown(profile, def.id),
});
