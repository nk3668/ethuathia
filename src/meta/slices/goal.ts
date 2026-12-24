/**
 * The `goal` slice (ETH-227): the Town upgrade the player pinned as their goal. Which upgrade the
 * goal line shows, pinned or picked automatically, is derived by `src/meta/goal.ts`.
 *
 * An id with no node in content is kept and ignored, as in the `upgrades` slice.
 */
import { z } from 'zod';
import { idSchema } from '../../content/schema';
import { defineSlice } from '../slice';

export interface GoalPin {
  /** The pinned upgrade node id, or `null` for the automatic pick. */
  readonly pinned: string | null;
}

export const goalSlice = defineSlice<GoalPin>({
  version: 1,
  schema: z.object({ pinned: idSchema('upgrade').nullable() }),
  init: () => ({ pinned: null }),
});
