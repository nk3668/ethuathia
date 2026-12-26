import { describe, expect, it } from 'vitest';
import { AFFIX_BRUTAL, ARTIFACT_EMBERBRAND, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, ENCHANT_HONED, ENCHANT_KEEN, MONSTER_TEMPLATES, MONSTERS, OMEN_DEEP_SURGE, SECTION_TREASURE_VAULT, STRATA, ITEMS } from '../../src/content';
import type { AbilityDef, ClassDef, DungeonDef, EnchantmentDef, MonsterDef, MonsterTemplateDef } from '../../src/content';
import { reachabilityProblems } from '../../tools/content-reachability';

const rat = MONSTERS.all()[0] as MonsterDef;
const shallow: DungeonDef = { ...DUNGEON_OLD_DELVE, depth: { min: 1, max: 1 } };

describe('content reachability (ETH-143)', () => {
  it('finds every shipped def reachable in a run', () => {
    expect(reachabilityProblems()).toEqual([]);
  });

  it('names a monster whose Danger band meets no floor', () => {
    const deep: MonsterDef = { ...rat, id: 'monster.too_deep', danger: { min: 50, max: 60 } };
    const problems = reachabilityProblems({ monsters: [...MONSTERS.all(), deep] });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('monster "monster.too_deep"');
    expect(problems[0]).toContain('50..60');
  });

  it('applies a stratum dangerCap, so a def its cap hides is named (ETH-314)', () => {
    // A synthetic stratum with a cap: the live Underfold strata no longer set one (ETH-315).
    const capped = { ...STRATA.get('stratum.black_fathoms'), id: 'stratum.test_capped', dangerCap: 12 };
    const fathoms: DungeonDef = {
      ...DUNGEON_UNDERFOLD,
      strata: [{ stratum: capped.id, length: { min: 21, max: 25 } }],
    };
    const hidden: MonsterDef = { ...rat, id: 'monster.hidden_deep', tags: ['floodborn'], family: 'family.floodborn', danger: { min: 16, peak: 18, max: 21 } };
    const problems = reachabilityProblems({ dungeons: [fathoms], strata: [capped], monsters: [hidden], templates: [] });
    expect(problems.some((p) => p.includes('monster.hidden_deep'))).toBe(true);
    const shown: MonsterDef = { ...hidden, id: 'monster.shown_deep', danger: { min: 12, peak: 17, max: 21 } };
    expect(reachabilityProblems({ dungeons: [fathoms], strata: [capped], monsters: [shown], templates: [] })).toEqual([]);
  });

  it('names a monster the dungeon ecology filters out, and lets handPlaced opt out', () => {
    // No strata: a stratum's own ecology would replace the dungeon's (ETH-229).
    const dungeon: DungeonDef = { ...DUNGEON_OLD_DELVE, ecology: { allowTags: ['beast'] } };
    delete (dungeon as { strata?: unknown }).strata;
    const other = MONSTERS.all().find((m) => !m.tags.includes('beast')) as MonsterDef;
    const problems = reachabilityProblems({ dungeons: [dungeon], monsters: [other], templates: [], items: [], affixes: [], enchantments: [], artifacts: [] });
    expect(problems.some((p) => p.includes(`monster "${other.id}"`) && p.includes('ecology'))).toBe(true);
    const opted = reachabilityProblems({ dungeons: [dungeon], monsters: [{ ...other, handPlaced: true }], templates: [], items: [], affixes: [], enchantments: [], artifacts: [] });
    expect(opted).toEqual([]);
  });

  it('lets a unique belong to a section instead of a stratum, if that section is a registered type (ETH-387)', () => {
    const champion: MonsterDef = { ...rat, id: 'monster.section_champion', handPlaced: true, unique: true, section: SECTION_TREASURE_VAULT.id };
    expect(reachabilityProblems({ monsters: [...MONSTERS.all(), champion] })).toEqual([]);
    const stray: MonsterDef = { ...champion, section: 'section.nowhere' };
    expect(reachabilityProblems({ monsters: [...MONSTERS.all(), stray] })).toEqual([expect.stringContaining('its section "section.nowhere" is not a registered type')]);
  });

  it('names a template that fits no spawnable monster', () => {
    const t = { ...(MONSTER_TEMPLATES.all()[0] as MonsterTemplateDef), id: 'template.nobody', families: ['no_such_family'] };
    const problems = reachabilityProblems({ templates: [t] });
    expect(problems).toEqual([expect.stringContaining('template "template.nobody": fits no monster that can spawn')]);
  });

  it('names every template when no dungeon rolls templates', () => {
    const bare: DungeonDef = { ...DUNGEON_OLD_DELVE };
    delete (bare as { encounters?: unknown }).encounters;
    const problems = reachabilityProblems({ dungeons: [bare] });
    // The Underfold's monsters are out of reach of an Old Delve alone, so only the template lines are counted.
    const templateProblems = problems.filter((p) => p.startsWith('template '));
    expect(templateProblems.length).toBe(MONSTER_TEMPLATES.size);
    expect(templateProblems[0]).toContain('no dungeon rolls templates');
  });

  it('names items whose loot depth is beyond every floor', () => {
    const problems = reachabilityProblems({ dungeons: [shallow], monsters: [], templates: [], enchantments: [] });
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('item "item.forged_breastplate": its loot depth 5..any is outside every dungeon floor (1..1)'),
      ]),
    );
  });

  it('names an item with no loot entry and no contract naming it', () => {
    const problems = reachabilityProblems({ contracts: [], monsters: [], templates: [], enchantments: [] });
    expect(problems).toEqual([
      expect.stringContaining('item "item.ember_reliquary": has no loot entry'),
      expect.stringContaining('item "item.guild_anvil": has no loot entry'),
      expect.stringContaining('item "item.star_iron": has no loot entry'),
      expect.stringContaining('item "item.chained_folio": has no loot entry'),
      expect.stringContaining('item "item.sealed_index": has no loot entry'),
      expect.stringContaining('item "item.wardlamp": has no loot entry'),
      expect.stringContaining('item "item.waystone": has no loot entry'),
      // The Cartographer's case, a contract item like the others, is in the game once a section type is.
      ...(ITEMS.has('item.surveyors_case') ? [expect.stringContaining('item "item.surveyors_case": has no loot entry')] : []),
    ]);
  });

  it('names a special enchantment out of reach and an unused base enchantment', () => {
    const farOff: EnchantmentDef = { ...ENCHANT_KEEN, id: 'enchant.far_off', minDepth: 40 };
    const nobody: EnchantmentDef = { ...ENCHANT_KEEN, id: 'enchant.fits_nothing', appliesTo: [] };
    const base: EnchantmentDef = { ...ENCHANT_HONED, id: 'enchant.unused_base', appliesTo: [] };
    const problems = reachabilityProblems({ enchantments: [farOff, nobody, base], monsters: [], templates: [] });
    expect(problems).toHaveLength(3);
    expect(problems[0]).toContain('enchantment "enchant.far_off": none of the gear it fits');
    expect(problems[1]).toContain('enchantment "enchant.fits_nothing": fits no gear item');
    expect(problems[2]).toContain('enchantment "enchant.unused_base": no gear def uses this base enchantment');
  });

  it('names an Omen no upgrade node unlocks', () => {
    const lonely = { ...OMEN_DEEP_SURGE, id: 'omen.lonely' };
    const problems = reachabilityProblems({ omens: [OMEN_DEEP_SURGE, lonely], monsters: [], templates: [], enchantments: [] }).filter((p) =>
      p.startsWith('omen'),
    );
    expect(problems).toEqual([expect.stringContaining('omen "omen.lonely": no upgrade node unlocks it')]);
  });
});

describe('ability reachability (ETH-037)', () => {
  const ability = { id: 'ability.unlisted' } as unknown as AbilityDef;
  const klass = (abilities?: string[]) => ({ id: 'class.t', ...(abilities === undefined ? {} : { abilities }) }) as unknown as ClassDef;

  it('names an ability no class lists, and passes one a class lists', () => {
    expect(reachabilityProblems({ abilities: [ability], classes: [klass()] })).toEqual([expect.stringContaining('ability "ability.unlisted": no class lists it')]);
    expect(reachabilityProblems({ abilities: [ability], classes: [klass(['ability.unlisted'])] })).toEqual([]);
  });
});

describe('affix and artifact reachability (ETH-045)', () => {
  it('names an affix that fits no gear and an affix too deep to loot, and passes the shipped ones', () => {
    const nobody = { ...AFFIX_BRUTAL, id: 'affix.fits_nothing', appliesTo: [] };
    const deep = { ...AFFIX_BRUTAL, id: 'affix.too_deep', tiers: [{ minDepth: 99, min: 1, max: 1 }] };
    const problems = reachabilityProblems({ affixes: [nobody, deep], monsters: [], templates: [] });
    expect(problems).toEqual([expect.stringContaining('affix "affix.fits_nothing": fits no gear'), expect.stringContaining('affix "affix.too_deep": none of the gear it fits loots from floor 99')]);
  });

  it('names an artifact below every floor and one made on something that is not gear', () => {
    const deep = { ...ARTIFACT_EMBERBRAND, id: 'artifact.too_deep', minDepth: 99, maxDepth: undefined };
    const potion = { ...ARTIFACT_EMBERBRAND, id: 'artifact.potion', base: 'item.mending_draught' };
    const problems = reachabilityProblems({ artifacts: [deep, potion], monsters: [], templates: [] });
    expect(problems).toEqual([expect.stringContaining('artifact "artifact.too_deep": its minDepth 99'), expect.stringContaining('artifact "artifact.potion": its base')]);
  });
});
