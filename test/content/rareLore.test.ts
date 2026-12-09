import { describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, MONSTERS } from '../../src/content';
import type { DungeonDef, MonsterDef } from '../../src/content';
import { RARE_LORE_MAX, rareLoreWarnings } from '../../tools/content-reachability';

const rat = MONSTERS.all()[0] as MonsterDef;
// No strata, so the dungeon's own ecology is the one in force (ETH-229).
const dungeon: DungeonDef = { ...DUNGEON_OLD_DELVE, depth: { min: 1, max: 1 } };
delete (dungeon as { strata?: unknown }).strata;

/** A monster of weight `weight` spanning every Danger, judged in `dungeon` (or `with` another one). */
function warningsFor(def: Partial<MonsterDef>, with_: DungeonDef = dungeon): string[] {
  const m: MonsterDef = { ...rat, id: 'monster.test_rare', danger: { min: dungeon.danger.start, max: dungeon.danger.start }, ...def };
  return rareLoreWarnings({ monsters: [m], dungeons: [with_], strata: [] });
}

describe('rare spawn lore warning (ETH-150)', () => {
  it('names a rare spawn left on the default lore tier', () => {
    const warnings = warningsFor({ weight: 2 });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('monster "monster.test_rare"');
    expect(warnings[0]).toContain('50 kills');
  });

  it('is quiet when the lore tier is low enough, the monster is common, or it is hand placed', () => {
    expect(warningsFor({ weight: 2, codexTiers: { basics: 1, stats: 3, lore: RARE_LORE_MAX } })).toEqual([]);
    expect(warningsFor({ weight: 2, codexTiers: { basics: 1, stats: 3, lore: RARE_LORE_MAX + 1 } })).toHaveLength(1);
    expect(warningsFor({ weight: 5 })).toEqual([]);
    expect(warningsFor({ weight: 2, handPlaced: true })).toEqual([]);
  });

  it('judges the effective weight: an ecology boost lifts a weight-3 def out of rare, a cut keeps it in', () => {
    const boosted: DungeonDef = { ...dungeon, ecology: { tagWeights: { test_rare: 2 } } };
    expect(warningsFor({ weight: 3 })).toHaveLength(1);
    expect(warningsFor({ weight: 3 }, boosted)).toEqual([]);
    const cut: DungeonDef = { ...dungeon, ecology: { tagWeights: { test_rare: 0.5 } } };
    expect(warningsFor({ weight: 5 }, cut)).toHaveLength(1);
  });

  it('skips a def that never spawns (ETH-143 reports that)', () => {
    expect(warningsFor({ weight: 2, danger: { min: 50, max: 60 } })).toEqual([]);
  });

  it('finds nothing in the shipped content', () => {
    expect(rareLoreWarnings()).toEqual([]);
  });
});
