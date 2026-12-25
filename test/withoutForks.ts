/**
 * The dungeons without their forks (ETH-298), for tests about what shows before a dungeon has one, or
 * that drive the app, which builds its own run config. A test that builds a config sets `forks: {}`.
 */
import { vi } from 'vitest';
import { DUNGEONS } from '../src/content';
import type { DungeonDef } from '../src/content';

const unforked = (d: DungeonDef): DungeonDef => (d.strata === undefined ? d : { ...d, strata: d.strata.map(({ stratum, length }) => ({ stratum, length })) });

/** Takes every alternate out of `DUNGEONS` until the returned function is called. */
export function withoutForks(): () => void {
  const all = DUNGEONS.all().map(unforked);
  const spies = [
    vi.spyOn(DUNGEONS, 'all').mockReturnValue(all),
    vi.spyOn(DUNGEONS, 'get').mockImplementation((id) => {
      const found = all.find((d) => d.id === id);
      if (found === undefined) throw new Error(`Unknown dungeon "${id}"`);
      return found;
    }),
  ];
  return () => spies.forEach((s) => s.mockRestore());
}
