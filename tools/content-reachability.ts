/**
 * ETH-143: a content check that every def a player can discover can also come up in a run, so no
 * Codex entry is stuck at `???` forever. It complements the Codex reachability test
 * (`test/ui/codex.test.tsx`, ETH-131), which proves an event would mark an entry but not that the
 * sim ever produces the event for that def.
 *
 * It lives in `tools/` because it uses sim helpers (`monsterWeightAt`, `lootTable`); `src/content`
 * may not import `src/sim`. `validateContent` (tools/validate-content.ts) runs it, so it is part of
 * `npm run validate:content` and of `npm test`. Every problem names the def and why it cannot be
 * reached, so a balance pass that moves a Danger range gets a pointed failure.
 *
 * What counts as reachable is deliberately narrow: a dungeon's own floors, `1..depth.max`, at
 * `danger.start + (floor - 1) * danger.perFloor`. Return-trip shifts and out-of-depth boosts are
 * not counted, so a def that only appears through them is reported rather than silently passing.
 */
import {
  contractFoes,
  AFFIXES,
  affixFits,
  ARTIFACTS,
  ABILITIES,
  BONUS_SECTIONS,
  CLASSES,
  CONTRACTS,
  DUNGEONS,
  ENCHANTMENTS,
  STRATA,
  stratumPossibleSpans,
  withForks,
  ITEMS,
  MONSTER_TEMPLATES,
  killTiersFor,
  MONSTERS,
  OMENS,
  TALENTS,
  UPGRADES,
  baseEnchantmentFor,
  issuedItemIds,
  enchantmentFits,
  templateFits,
} from '../src/content';
import type { AbilityDef, AffixDef, ArtifactDef, ClassDef, ContractDef, DungeonDef, DungeonEcology, StratumDef, EnchantmentDef, ItemDef, MonsterDef, MonsterTemplateDef, OmenDef, TalentDef, UpgradeNodeDef } from '../src/content';
// The sim's entry point first: its modules import each other in a cycle that only resolves from there.
import '../src/sim';
import { monsterWeightAt } from '../src/sim/combat/monsters';
import { lootTable } from '../src/sim/items/loot';

/**
 * The content the check reads; each field defaults to the registered defs. Tests pass fixtures.
 * Items and loot are always read from the registered item table (`lootTable`), so item and
 * enchantment checks are only exercised with other dungeons, not other items.
 */
export interface ReachabilityInput {
  monsters?: readonly MonsterDef[];
  templates?: readonly MonsterTemplateDef[];
  items?: readonly ItemDef[];
  enchantments?: readonly EnchantmentDef[];
  affixes?: readonly AffixDef[];
  artifacts?: readonly ArtifactDef[];
  dungeons?: readonly DungeonDef[];
  strata?: readonly StratumDef[];
  contracts?: readonly ContractDef[];
  omens?: readonly OmenDef[];
  upgrades?: readonly UpgradeNodeDef[];
  abilities?: readonly AbilityDef[];
  classes?: readonly ClassDef[];
  talents?: readonly TalentDef[];
}


/**
 * Strata built ahead of the item that names them: by dungeon, the stratum each will be offered
 * beside. They are checked as if the fork were already there, so what lives in one is still held to
 * that fork's floors and Danger. An entry is itself a problem once its dungeon names the staged
 * stratum anywhere, or names an alternate of its own where the entry would put one.
 */
export const STAGED_FORKS: Readonly<Record<string, Readonly<Record<string, string>>>> = {};

/** `dungeons` with the forks of `staged` in place, and a problem line for each entry that is out of date. */
function withStagedForks(dungeons: readonly DungeonDef[], staged: typeof STAGED_FORKS): { dungeons: readonly DungeonDef[]; stale: string[] } {
  const stale: string[] = [];
  const out = dungeons.map((d) => {
    const forks = staged[d.id];
    if (forks === undefined) return d;
    const refs = d.strata ?? [];
    const named = Object.fromEntries(refs.flatMap((r) => (r.alternate === undefined ? [] : [[r.stratum, r.alternate]])));
    const waiting = Object.entries(forks).filter(([beside, staging]) => {
      const taken = named[beside] !== undefined;
      const inUse = refs.some((r) => r.stratum === staging || r.alternate === staging);
      if (inUse) stale.push(`dungeon "${d.id}": "${staging}" is named now, so take "${staging}" out of STAGED_FORKS.`);
      else if (taken) stale.push(`dungeon "${d.id}": "${beside}" has its fork now, so take "${staging}" out of STAGED_FORKS.`);
      return !inUse && !taken;
    });
    return withForks(d, { ...Object.fromEntries(waiting), ...named });
  });
  return { dungeons: out, stale };
}

interface Floor {
  readonly dungeon: DungeonDef;
  readonly depth: number;
  readonly danger: number;
  /** The ecology the floor spawns under: its stratum's, else the dungeon's. */
  readonly ecology: DungeonEcology | undefined;
}

/** The ecology a stratum's floors spawn under, with its `dangerCap` merged in as the sim does (`floorEcology`, ETH-314). */
function stratumEcology(stratum: StratumDef | undefined, dungeon: DungeonDef): DungeonEcology | undefined {
  const ecology = stratum?.ecology ?? dungeon.ecology;
  if (ecology === undefined || stratum?.dangerCap === undefined) return ecology;
  return { ...ecology, dangerCap: stratum.dangerCap };
}

/**
 * Every floor a dungeon can have on some roll. With strata (ETH-229) a depth can fall in more than one
 * stratum depending on the roll, so it gets one entry per stratum that can cover it.
 */
function floorsOf(dungeons: readonly DungeonDef[], strata: readonly StratumDef[]): Floor[] {
  const byId = new Map(strata.map((s) => [s.id, s]));
  return dungeons.flatMap((dungeon) => {
    const spans = stratumPossibleSpans(dungeon);
    return Array.from({ length: dungeon.depth.max }, (_, i) => i + 1).flatMap((depth) => {
      const danger = dungeon.danger.start + (depth - 1) * dungeon.danger.perFloor;
      const covering = spans.filter((s) => depth >= s.from && depth <= s.to);
      if (covering.length === 0) return [{ dungeon, depth, danger, ecology: dungeon.ecology }];
      return covering.map((s) => ({ dungeon, depth, danger, ecology: stratumEcology(byId.get(s.stratum), dungeon) }));
    });
  });
}

function describeDangers(dungeons: readonly DungeonDef[]): string {
  return dungeons
    .map((d) => `${d.id} ${d.danger.start}..${d.danger.start + (d.depth.max - 1) * d.danger.perFloor}`)
    .join(', ');
}

/** A monster whose best effective spawn weight is at or below this counts as rare (ETH-150). */
export const RARE_WEIGHT_MAX = 3;
/** The highest lore kill tier a rare monster may keep without a warning (ETH-150). */
export const RARE_LORE_MAX = 10;

/**
 * ETH-150: warnings (not problems) for a rare spawn whose lore tier is too high to reach. "Rare" uses
 * the effective weight: the best `monsterWeightAt` over every floor of every dungeon and stratum,
 * ecology and Danger taper included. Hand-placed defs set their own tiers; a def that never spawns is
 * already a problem in `reachabilityProblems`, so it is skipped here.
 */
export function rareLoreWarnings(input: ReachabilityInput = {}): string[] {
  const monsters = input.monsters ?? MONSTERS.all();
  const floors = floorsOf(input.dungeons ?? withStagedForks(DUNGEONS.all(), STAGED_FORKS).dungeons, input.strata ?? STRATA.all());
  const warnings: string[] = [];
  for (const m of monsters) {
    if (m.handPlaced === true) continue;
    const best = floors.reduce((w, f) => Math.max(w, monsterWeightAt(m, f.danger, f.ecology)), 0);
    const lore = killTiersFor(m).lore;
    if (best <= 0 || best > RARE_WEIGHT_MAX || lore <= RARE_LORE_MAX) continue;
    warnings.push(
      `monster "${m.id}": a rare spawn (best weight ${best}, at most ${RARE_WEIGHT_MAX}) keeps its lore at ${lore} kills, ` +
        `above ${RARE_LORE_MAX}. Set codexTiers (e.g. 1 / 3 / ${RARE_LORE_MAX}) so the player can read it.`,
    );
  }
  return warnings;
}

/** Every problem found, each naming the def and why it can't come up. Empty when all is reachable. */
export function reachabilityProblems(input: ReachabilityInput = {}): string[] {
  const monsters = input.monsters ?? MONSTERS.all();
  const templates = input.templates ?? MONSTER_TEMPLATES.all();
  const items = input.items ?? ITEMS.all();
  const enchantments = input.enchantments ?? ENCHANTMENTS.all();
  const affixes = input.affixes ?? AFFIXES.all();
  const artifacts = input.artifacts ?? ARTIFACTS.all();
  const { dungeons, stale } = input.dungeons === undefined ? withStagedForks(DUNGEONS.all(), STAGED_FORKS) : { dungeons: input.dungeons, stale: [] };
  const contracts = input.contracts ?? CONTRACTS.all();
  const omens = input.omens ?? OMENS.all();
  const upgrades = input.upgrades ?? UPGRADES.all();
  const abilities = input.abilities ?? ABILITIES.all();
  const classes = input.classes ?? CLASSES.all();
  const floors = floorsOf(dungeons, input.strata ?? STRATA.all());
  const maxDepth = dungeons.reduce((m, d) => Math.max(m, d.depth.max), 0);
  const problems: string[] = [...stale];

  // Monsters: a nonzero spawn weight on some floor of some dungeon, ecology included.
  const spawnable = monsters.filter(
    (m) => m.handPlaced !== true && floors.some((f) => monsterWeightAt(m, f.danger, f.ecology) > 0),
  );
  // A unique (ETH-041) is placed by hand: it must be some stratum's mini-boss, a slay contract's foe (ETH-026) or a
  // section's own (ETH-387), or it is dead content.
  if (input.strata !== undefined || input.dungeons === undefined) {
    const bosses = new Set([
      ...(input.strata ?? STRATA.all()).flatMap((s) => (s.miniBoss === undefined ? [] : [s.miniBoss.monster])),
      ...contractFoes().map((f) => f.monster),
    ]);
    for (const m of monsters) {
      if (m.unique === true && m.section !== undefined) {
        if (!BONUS_SECTIONS.has(m.section)) problems.push(`monster "${m.id}": its section "${m.section}" is not a registered type, so it can never appear.`);
        continue;
      }
      if (m.unique === true && m.rare === undefined && !bosses.has(m.id)) problems.push(`monster "${m.id}": a unique that no stratum places as its mini-boss, so it can never appear.`);
    }
  }
  // A stratum no dungeon lists can never be entered, so its Codex entry would stay locked.
  const usedStrata = new Set(dungeons.flatMap((d) => (d.strata ?? []).flatMap((r) => [r.stratum, ...(r.alternate === undefined ? [] : [r.alternate])])));
  for (const stratum of input.strata ?? (input.dungeons === undefined ? STRATA.all() : [])) {
    if (!usedStrata.has(stratum.id)) problems.push(`stratum "${stratum.id}": no dungeon lists it, so the party can never enter it.`);
  }
  for (const m of monsters) {
    if (m.handPlaced === true || spawnable.includes(m)) continue;
    problems.push(
      `monster "${m.id}": can't spawn in any dungeon. Its Danger band ${m.danger.min}..${m.danger.max} meets no floor ` +
        `or its tags are filtered out by the dungeon ecology (floor Danger: ${describeDangers(dungeons)}). ` +
        `Fix its band, or set handPlaced if it is only ever placed by hand.`,
    );
  }

  // Templates: some dungeon must roll templates, and a monster that can spawn must fit each one.
  const rollsTemplates = dungeons.some((d) => {
    const ramp = d.encounters?.templateRamp;
    return (ramp !== undefined && ramp.max > 0) || (d.encounters?.surge?.templateBonus ?? 0) > 0;
  });
  for (const t of templates) {
    if (!rollsTemplates) {
      problems.push(`template "${t.id}": no dungeon rolls templates (none has encounters.templateRamp with max above 0).`);
    } else if (!spawnable.some((m) => templateFits(t, m))) {
      problems.push(`template "${t.id}": fits no monster that can spawn (families: ${t.families?.join(', ') ?? 'any'}).`);
    }
  }

  // Items: a loot entry on some reachable floor, or named as a contract's item.
  const relics = new Set(contracts.flatMap((c) => (c.objective.kind === 'recover' || c.objective.kind === 'gather' ? [c.objective.item] : [])));
  // Items a class kit or an upgrade issues at the start of a run (ETH-187) need no loot entry.
  const issued = issuedItemIds();
  // An artifact's base item with no loot entry of its own lies nowhere itself: only the artifact is made on it (ETH-109).
  const artifactBases = new Set(ARTIFACTS.all().map((a) => a.base));
  const lootable = new Set<string>();
  for (let depth = 1; depth <= maxDepth; depth++) for (const d of lootTable(depth)) lootable.add(d.id);
  for (const item of items) {
    if (lootable.has(item.id) || relics.has(item.id) || issued.has(item.id) || (artifactBases.has(item.id) && item.loot === undefined)) continue;
    problems.push(
      item.loot === undefined
        ? `item "${item.id}": has no loot entry and no source names it (it is not a contract's recover item, nor issued at run start by a class kit or an upgrade).`
        : `item "${item.id}": its loot depth ${item.loot.minDepth ?? 1}..${item.loot.maxDepth ?? 'any'} is outside every dungeon floor (1..${maxDepth}).`,
    );
  }

  // Enchantments: a base must be used by some gear def; a special must fit gear that loots at a
  // depth in its range. A special with weight 0 is hand-crafted or Smithy-only (EnchantmentDef.weight).
  const gear = items.filter((i) => i.gear !== undefined);
  for (const e of enchantments) {
    if (e.kind === 'base') {
      if (!gear.some((g) => baseEnchantmentFor(g)?.id === e.id)) {
        problems.push(`enchantment "${e.id}": no gear def uses this base enchantment (appliesTo: ${e.appliesTo.join(', ')}).`);
      }
      continue;
    }
    if (e.weight <= 0) continue;
    const fitting = gear.filter((g) => enchantmentFits(e, g));
    if (fitting.length === 0) {
      problems.push(`enchantment "${e.id}": fits no gear item (appliesTo: ${e.appliesTo.join(', ')}).`);
      continue;
    }
    const rolls = fitting.some((g) => {
      for (let depth = Math.max(1, e.minDepth ?? 1); depth <= Math.min(maxDepth, e.maxDepth ?? Infinity); depth++) {
        if (lootTable(depth).some((d) => d.id === g.id)) return true;
      }
      return false;
    });
    if (!rolls) {
      problems.push(
        `enchantment "${e.id}": none of the gear it fits (${fitting.map((g) => g.id).join(', ')}) loots at a depth in ` +
          `its range ${e.minDepth ?? 1}..${e.maxDepth ?? 'any'} within floors 1..${maxDepth}.`,
      );
    }
  }

  // Affixes (ETH-045): some gear it fits must loot at a floor where one of its tiers has opened.
  for (const a of affixes) {
    const from = Math.min(...a.tiers.map((t) => t.minDepth));
    const fitting = gear.filter((g) => affixFits(a, g));
    const rolls = fitting.some((g) => {
      for (let depth = Math.max(1, from); depth <= maxDepth; depth++) if (lootTable(depth).some((d) => d.id === g.id)) return true;
      return false;
    });
    if (fitting.length === 0) problems.push(`affix "${a.id}": fits no gear item (appliesTo: ${a.appliesTo.join(', ')}).`);
    else if (!rolls) problems.push(`affix "${a.id}": none of the gear it fits loots from floor ${from} within floors 1..${maxDepth}.`);
  }

  // Artifacts (ETH-045): the cache can only lie on a floor the dungeon has, and its base must be gear.
  for (const a of artifacts) {
    if (a.weight <= 0) continue;
    if (a.minDepth > maxDepth) problems.push(`artifact "${a.id}": its minDepth ${a.minDepth} is below every dungeon floor (1..${maxDepth}).`);
    if (!gear.some((g) => g.id === a.base)) problems.push(`artifact "${a.id}": its base "${a.base}" is not a gear item.`);
  }

  // Omens (ETH-186): an Omen starts locked, so some upgrade node or its own milestone (ETH-067)
  // must unlock it or it can never be switched on.
  const unlocked = new Set(upgrades.flatMap((u) => u.grants.flatMap((g) => (g.kind === 'unlock' ? [g.id] : []))));
  for (const o of omens) {
    if (!unlocked.has(o.id) && o.unlock === undefined) problems.push(`omen "${o.id}": no upgrade node unlocks it, so it stays locked forever.`);
    // A win with Omens needs enough of them from the town nodes to reach the bonus it asks for.
    if (o.unlock?.kind === 'winWithOmens') {
      const most = omens.filter((other) => unlocked.has(other.id)).reduce((sum, other) => sum + (other.ranks.at(-1)?.reward ?? 0), 0);
      if (most < o.unlock.bonus - 1e-9) problems.push(`omen "${o.id}": the Omens town nodes unlock are worth at most ${most}, below the ${o.unlock.bonus} it asks a win with.`);
    }
  }

  // Abilities (ETH-037, ETH-088, ETH-228): a class or talent must grant it, or a monster or monster template must list it.
  const talents = input.talents ?? TALENTS.all();
  const listed = new Set([
    ...classes.flatMap((c) => c.abilities ?? []),
    ...talents.flatMap((t) => t.grants.flatMap((g) => (g.kind === 'ability' ? [g.ability] : []))),
    ...MONSTERS.all().flatMap((m) => m.abilities ?? []),
    ...MONSTER_TEMPLATES.all().flatMap((t) => t.abilities ?? []),
  ]);
  for (const a of abilities) {
    if (!listed.has(a.id)) problems.push(`ability "${a.id}": no class lists it, no talent grants it and no monster or template has it, so nothing ever uses it.`);
  }

  return problems;
}
