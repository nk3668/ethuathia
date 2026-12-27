import { z } from 'zod';
import { defineRunChoice } from './choice';

export const EXTRA_FLOORS_CHOICE = defineRunChoice<number>({
  schema: z.number().int().nonnegative(),
  init: () => 0,
  apply({ config }, choice) {
    if (choice > 0) config.maxExtraFloors = choice;
  },
});
