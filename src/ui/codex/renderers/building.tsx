/**
 * Town buildings: the Town tab shows them, so the Codex leaves them out, all but the Cartographer
 * (ETH-301), which is listed once it is in the game. `Explain` still names them all.
 */
import { BUILDING_CARTOGRAPHER, BUILDINGS } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: BUILDINGS,
  label: 'Buildings',
  order: 210,
  alwaysKnown: true,
  visible: (def) => def.id === BUILDING_CARTOGRAPHER.id,
});
