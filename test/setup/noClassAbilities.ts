/**
 * Test helper (ETH-205): the four classes start with abilities, which change what a hero does in a
 * hand-built fight (a Vanguard casts Second Wind instead of fleeing, and so on). The shipped
 * abilities are ON in every test by default. A test file that checks one rule with a blank-slate
 * actor, and genuinely breaks when a hero casts, calls `withoutClassAbilities()` at the top of the
 * file: the abilities are stripped before its tests and put back after them.
 */
import { afterAll, beforeAll } from 'vitest';
import { CLASSES } from '../../src/content';

function set(id: string, abilities: readonly string[] | undefined): void {
  (CLASSES.get(id) as { abilities?: readonly string[] }).abilities = abilities;
}

/**
 * Takes every class's starting abilities away for the tests of this file, and restores them afterwards.
 * The class list is read when the tests start, so a test class the file defines (such as one copied from
 * the Vanguard) loses its abilities too.
 */
export function withoutClassAbilities(): void {
  const saved = new Map<string, readonly string[] | undefined>();
  beforeAll(() => {
    for (const def of CLASSES.all()) {
      saved.set(def.id, def.abilities);
      set(def.id, undefined);
    }
  });
  afterAll(() => {
    for (const [id, abilities] of saved) set(id, abilities);
  });
}
