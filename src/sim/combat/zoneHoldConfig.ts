/**
 * In a file of its own with no imports so `roles.ts` can read it at load time, whichever module of the combat
 * import cycle is loaded first.
 */

/** Held decisions on the same zone(s), within `ZONE_HOLD_WINDOW` turns of each other, after which the adventurer walks through them. */
export const ZONE_HOLD_MAX = 12;
