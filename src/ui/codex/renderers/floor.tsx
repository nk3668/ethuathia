/** Codex view of floor types. */
import { DUNGEONS, FLOOR_TYPES, reachableFloorTypes } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: FLOOR_TYPES,
  label: 'Floors',
  order: 70,
  hint: 'Walk one to learn about it.',
  // Retired placeholder sizes stay registered for old saves and `--floor-type`, out of normal discovery (ETH-339).
  visible: (def, profile, discovered) =>
    reachableFloorTypes(DUNGEONS.all()).has(def.id) || (profile.codex.entries[def.id]?.length ?? 0) > 0 || (discovered[def.id]?.length ?? 0) > 0,
  fields: (def) => [{ label: 'Size', value: `${def.size.w} × ${def.size.h}`, hint: 'Width and height in tiles.', key: true }],
});
