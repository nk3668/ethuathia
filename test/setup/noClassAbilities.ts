/**
 * Test setup (ETH-205): the four classes start with abilities, which change what a hero does in a
 * hand-built fight (a Vanguard casts Second Wind instead of fleeing, and so on). Most sim tests
 * use a class only as a body and test one rule, so they run with the classes' starting abilities
 * removed. The tests that are about the abilities call `useClassAbilities()` to put them back.
 */
import { CLASSES } from '../../src/content';
import type { ClassDef } from '../../src/content';

const STARTING = new Map<string, readonly string[] | undefined>();
for (const def of CLASSES.all()) STARTING.set(def.id, def.abilities);

function set(id: string, abilities: readonly string[] | undefined): void {
  (CLASSES.get(id) as { abilities?: readonly string[] }).abilities = abilities;
}

for (const id of STARTING.keys()) set(id, undefined);

/** Gives every class its real starting abilities again, for the rest of this test file. */
export function useClassAbilities(): void {
  for (const [id, abilities] of STARTING) set(id, abilities);
}

/** The classes' real starting abilities, whatever the setup has done to the defs. */
export function realClassAbilities(id: string): readonly string[] {
  return STARTING.get(id) ?? [];
}

export type { ClassDef };
