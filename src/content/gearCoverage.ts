/**
 * The content check that every change gear can make to a stat has a weight (ETH-363), so auto-equip can
 * always compare two pieces without triggers. It looks at gear item bundles and at what an item property
 * can add: enchantments (blessings and curses scale the base ones), affixes and artifacts. The derived
 * properties (weapon scaling, training) add only damage, accuracy and evasion, or take back part of the
 * bonuses the gear already has, flat or percentage.
 */
import { AFFIXES } from './affixes';
import { ARTIFACTS } from './artifacts';
import type { Bundle } from './bundles';
import { ENCHANTMENTS } from './enchantments';
import { isWeighedChange } from './gearWeights';
import { ITEMS } from './items';

/** One place a gear stat change can come from. */
export interface GearBundleSource {
  readonly id: string;
  readonly bundle?: Bundle;
}

function gearBundleSources(): readonly GearBundleSource[] {
  return [...ITEMS.all().filter((d) => d.gear !== undefined), ...ENCHANTMENTS.all(), ...AFFIXES.all(), ...ARTIFACTS.all()];
}

/** A problem line for each change in `sources` with no weight. A conditional bonus has none: comparison never reads it. */
export function gearWeightCoverageProblems(sources: readonly GearBundleSource[] = gearBundleSources()): string[] {
  const problems: string[] = [];
  for (const { id, bundle } of sources) {
    for (const m of bundle?.modifiers ?? []) {
      if (!isWeighedChange(m.op, m.stat)) problems.push(`${id}: ${m.op} ${m.stat} has no gear weight (content/gearWeights.ts)`);
    }
    for (const m of bundle?.conditional ?? []) problems.push(`${id}: a conditional ${m.stat} bonus has no gear weight (content/gearWeights.ts)`);
  }
  return problems;
}
