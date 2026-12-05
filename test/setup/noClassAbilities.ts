/**
 * Test helper (ETH-205): the four classes start with abilities, which change what a hero does in a
 * hand-built fight (a Vanguard casts Second Wind instead of fleeing, and so on). The shipped
 * abilities are ON in every test by default. A test file that checks one rule with a blank-slate
 * actor, and genuinely breaks when a hero casts, calls `withoutClassAbilities()` at the top of the
 * file: the abilities are stripped before its tests and put back after them.
 */
import { afterAll, beforeAll } from 'vitest';
import { CLASSES } from '../../src/content';

const STARTING = new Map<string, readonly string[] | undefined>();
for (const def of CLASSES.all()) STARTING.set(def.id, def.abilities);

function set(id: string, abilities: readonly string[] | undefined): void {
  (CLASSES.get(id) as { abilities?: readonly string[] }).abilities = abilities;
}

/** Takes every class's starting abilities away for the tests of this file, and restores them afterwards. */
export function withoutClassAbilities(): void {
  beforeAll(() => {
    for (const id of STARTING.keys()) set(id, undefined);
  });
  afterAll(() => {
    for (const [id, abilities] of STARTING) set(id, abilities);
  });
}
