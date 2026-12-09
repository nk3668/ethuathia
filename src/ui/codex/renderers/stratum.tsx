/** Codex view of dungeon strata (ETH-229): the themed bands of a dungeon, met by entering one. It never says how many floors a band has. */
import { findDef, STRATA } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: STRATA,
  label: 'Strata',
  order: 68,
  discoveredOnly: true,
  hint: 'Go deep enough to enter it.',
  fields: (def) => [
    ...(def.floorType === undefined
      ? []
      : [{ label: 'Floors', value: findDef(def.floorType)?.name ?? def.floorType, hint: 'The kind of floor this stratum is built from.', key: true }]),
  ],
});
