/**
 * Every content kind, validation over all of them, and lookups by id across kinds for the Codex,
 * tooltips and the map.
 */
import type { Def } from '../core';
import { ABILITY_KIND } from './abilities';
import { ATTRIBUTE_KIND } from './attributes';
import { BOUNTY_KIND } from './bounties';
import { BUNDLE_KIND } from './bundles';
import { CURRENCY_KIND, LOST_CHART_KIND } from './charts';
import { CLASS_KIND, CLASSES, untrainedLootProblems } from './classes';
import { tacticFitContentProblems } from './tacticFit';
import { CONTRACT_KIND } from './contracts';
import { DEITY_KIND } from './deities';
import { DOCTRINE_KIND } from './doctrines';
import { DRAUGHT_KIND } from './draughts';
import { ENCOUNTER_KIND } from './encounters';
import { FORKED_DUNGEON_KIND } from './forkRules';
import { STRATUM_KIND } from './strata';
import { ROUTE_TYPE_KIND } from './routeTypes';
import { AFFIX_KIND } from './affixes';
import { ARTIFACT_KIND } from './artifacts';
import { ENCHANTMENT_KIND } from './enchantments';
import { FAMILY_KIND } from './families';
import { FEATURE_KIND, FEATURES } from './features';
import { FLOOR_TYPE_KIND } from './floors';
import { BONUS_SECTION_KIND } from './bonusSections';
import { GRAMMAR_KIND } from './grammars';
import { gearTypeProblems, ITEM_KIND, ITEMS } from './items';
import { gearWeightCoverageProblems } from './gearCoverage';
import { cursedModifierProblems } from './cursedModifiers';
import { townSupplyProblems } from './reagentItems';
import { checkKinds, ContentError } from './kind';
import type { ContentKind, RefTarget } from './kind';
import { LOADOUT_KIND } from './loadouts';
import { MONSTER_KIND, MONSTERS } from './monsters';
import { MONSTER_TEMPLATE_KIND } from './monsterTemplates';
import './starterMonsters';
import { OMEN_KIND } from './omens';
import { RACE_KIND } from './races';
import { STATUS_KIND } from './statuses';
import { TACTIC_KIND } from './tactics';
import type { Glyph } from './schema';
import { TERRAIN, TERRAIN_KIND } from './terrain';
import { TRAP_KIND, TRAPS } from './traps';
import './town';
import './townOmens';
import { TALENT_KIND, TALENT_TREE_KIND } from './talents';
import { BUILDING_KIND, UPGRADE_KIND } from './upgrades';
import './outriderAbilities';
import './outriderMarksman';
import './outriderPathfinder';
import './outriderSkirmisher';
import './lorekeeperAbilities';
import './lorekeeperHexcraft';
import './lorekeeperInsight';
import './lorekeeperMending';
import './lorekeeperStatuses';
import './reaverAbilities';
import './reaverBloodrage';
import './reaverCarnage';
import './reaverDread';
import './reaverStatuses';
import './vanguardAbilities';
import './vanguardTalents';
import './runewardAbilities';
import './runewardTalents';
import './mistcallerAbilities';
import './mistcallerWellspring';
import './mistcallerPyre';
import './mistcallerUndertow';

/** Every content kind, in the order they are validated. A new kind is added here. */
export const CONTENT_KINDS: readonly ContentKind[] = [
  TERRAIN_KIND,
  FEATURE_KIND,
  ATTRIBUTE_KIND,
  TRAP_KIND,
  CLASS_KIND,
  RACE_KIND,
  FLOOR_TYPE_KIND,
  STRATUM_KIND,
  BONUS_SECTION_KIND,
  FORKED_DUNGEON_KIND,
  ROUTE_TYPE_KIND,
  BUNDLE_KIND,
  STATUS_KIND,
  ABILITY_KIND,
  DRAUGHT_KIND,
  ENCOUNTER_KIND,
  FAMILY_KIND,
  MONSTER_KIND,
  MONSTER_TEMPLATE_KIND,
  ITEM_KIND,
  ENCHANTMENT_KIND,
  AFFIX_KIND,
  ARTIFACT_KIND,
  CONTRACT_KIND,
  BOUNTY_KIND,
  OMEN_KIND,
  DEITY_KIND,
  DOCTRINE_KIND,
  TACTIC_KIND,
  BUILDING_KIND,
  UPGRADE_KIND,
  TALENT_TREE_KIND,
  TALENT_KIND,
  LOADOUT_KIND,
  GRAMMAR_KIND,
  CURRENCY_KIND,
  LOST_CHART_KIND,
];

/**
 * Content kinds whose definitions can appear undiscovered in the Codex and must carry a non-empty
 * `hint` (ETH-091). Checked at load time by `checkDefHints` / `checkContent`.
 */
export const HINT_REQUIRED_KINDS: ReadonlySet<string> = new Set([
  'feature',
  'class',
  'race',
  'floor type',
  'dungeon',
  'stratum',
  'route type',
  'bundle',
  'status',
  'draught',
  'family',
  'monster',
  'template',
  'item',
  'enchantment',
  'affix',
  'artifact',
  'contract',
  'bounty',
  'omen',
  'deity',
  'doctrine',
  'tactic',
  'ability',
  'talent',
  'currency',
  'lost chart',
  'trap',
]);

/** Checks that every def in `kinds` belonging to `HINT_REQUIRED_KINDS` has a non-empty `hint`. */
export function checkDefHints(kinds: readonly ContentKind[] = CONTENT_KINDS): string[] {
  const problems: string[] = [];
  for (const kind of kinds) {
    if (!HINT_REQUIRED_KINDS.has(kind.registry.kind)) continue;
    for (const def of kind.registry.all()) {
      if (def.hint === undefined || def.hint.trim() === '') {
        problems.push(`${kind.registry.kind} "${def.id}": hint: must not be empty`);
      }
    }
  }
  return problems;
}

/**
 * Every problem with the registered content (see `checkKinds`). `targets` are registries outside
 * content that defs refer to, such as the sim's generation steps.
 */
export function checkContent(targets: readonly RefTarget[] = []): string[] {
  return [
    ...checkKinds(CONTENT_KINDS, targets),
    ...checkDefHints(CONTENT_KINDS),
    ...untrainedLootProblems(CLASSES.all()).map((p) => `class: ${p}`),
    ...tacticFitContentProblems(CLASSES.all()),
    ...gearTypeProblems().map((p) => `item: ${p}`),
    ...townSupplyProblems().map((p) => `town supply: ${p}`),
    ...gearWeightCoverageProblems().map((p) => `gear weights: ${p}`),
    ...cursedModifierProblems(targets),
  ];
}

/** Throws a `ContentError` listing every problem with the registered content. */
export function validateContent(targets: readonly RefTarget[] = []): void {
  const problems = checkContent(targets);
  if (problems.length > 0) throw new ContentError(problems);
}

/** The def with this id, of any kind, or `undefined`. */
export function findDef(id: string): Def | undefined {
  for (const kind of CONTENT_KINDS) if (kind.registry.has(id)) return kind.registry.get(id);
  return undefined;
}

/** The name of the def with this id, of any kind, or the id itself if there is none (milestone text). */
export function defName(id: string): string {
  return findDef(id)?.name ?? id;
}

/**
 * The map look for a glyph id: a terrain, feature, item or monster id (`terrain.wall`,
 * `monster.gloam_rat`), or a feature id with a state (`feature.door.open`). A state the feature
 * doesn't list falls back to its plain glyph.
 * `undefined` for anything else.
 */
export function findGlyph(glyphId: string): Glyph | undefined {
  if (TERRAIN.has(glyphId)) return TERRAIN.get(glyphId).glyph;
  if (FEATURES.has(glyphId)) return FEATURES.get(glyphId).glyph;
  if (ITEMS.has(glyphId)) return ITEMS.get(glyphId).glyph;
  if (MONSTERS.has(glyphId)) return MONSTERS.get(glyphId).glyph;
  if (TRAPS.has(glyphId)) return TRAPS.get(glyphId).glyph;
  const dot = glyphId.lastIndexOf('.');
  const base = glyphId.slice(0, dot);
  if (dot >= 0 && TRAPS.has(base)) {
    const state = glyphId.slice(dot + 1);
    return state === 'armed' || state === 'spent' ? TRAPS.get(base).states[state] : TRAPS.get(base).glyph;
  }
  if (dot < 0 || !FEATURES.has(base)) return undefined;
  const feature = FEATURES.get(base);
  return feature.states?.[glyphId.slice(dot + 1)] ?? feature.glyph;
}
