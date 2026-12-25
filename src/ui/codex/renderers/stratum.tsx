/** Codex view of dungeon strata (ETH-229): the themed bands of a dungeon, met by entering one. It never says how many floors a band has. */
import { DUNGEONS, findDef, forkPairs, STRATA } from '../../../content';
import type { Profile } from '../../../meta';
import { defineCodexRenderer } from '../types';

/** The other way at each fork this stratum is one side of, once the party has been in both (ETH-298). */
function otherWays(id: string, profile: Profile | undefined): string[] {
  const entered = (stratum: string) => profile?.codex.entries[stratum] !== undefined;
  const others = forkPairs(DUNGEONS.all()).flatMap(([usual, alternate]) =>
    (usual === id || alternate === id) && entered(usual) && entered(alternate) ? [usual === id ? alternate : usual] : [],
  );
  return [...new Set(others)].map((other) => STRATA.get(other).name);
}

export default defineCodexRenderer({
  registry: STRATA,
  label: 'Strata',
  order: 68,
  discoveredOnly: true,
  hint: 'Go deep enough to enter it.',
  fields: (def, profile) => [
    ...(def.floorType === undefined
      ? []
      : [{ label: 'Floors', value: findDef(def.floorType)?.name ?? def.floorType, hint: 'The kind of floor this stratum is built from.', key: true }]),
    ...otherWays(def.id, profile).map((name) => ({
      label: 'Other way',
      value: name,
      hint: 'At a fork the party takes one of the two, and the stairs to the other collapse. Once the party has found those stairs and read their signs, you can order which.',
      key: true,
    })),
  ],
});
