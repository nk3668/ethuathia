/**
 * Adventurer classes: what an adventurer was trained to do. A class sets the starting attributes
 * (ETH-033), which the race then adjusts; the stats domain derives max HP, MP, accuracy, damage
 * and the rest from them (`src/sim/stats/attributes.ts`). Its `growth` says how each attribute
 * may rise when the adventurer levels up (ETH-034, rolled since ETH-110). Its optional `kit` is the
 * gear each adventurer of the class carries, equipped, from the first turn (ETH-176). Skills join
 * them as those systems arrive.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { isMonsterAbilityId } from './abilities';
import { ATTRIBUTE_IDS, attributesSchema } from './attributes';
import type { AttributeId, Attributes } from './attributes';
import { gearFamily, GEAR_FAMILIES, gearSlots, isRangedWeapon, isTwoHanded, isUsable, ITEMS } from './items';
import { isStampId, STAMP_IDS, STAMPS } from './stamps';
import type { StampId } from './stamps';
import type { GearFamily } from './itemTypes';
import type { ContentKind } from './kind';
import { defShape } from './schema';
import { fitChecker } from './tacticFit';
import { FOCUS_WEAKEST, NEUTRAL_PICKS, picksProblems, picksRefs, picksSchema, RANGE_BACK_LINE, RANGE_FRONT_LINE } from './tactics';
import { ROLE_AEGIS, ROLE_BERSERKER, ROLE_BULWARK, ROLE_SKIRMISHER, ROLE_TIDEWEAVER, ROLE_WARDEN } from './tacticsClassRoles';
import { FOCUS_CASTERS, FOCUS_PROTECT_ALLIES } from './tacticsRoles';
import type { AdventurerPicks } from './tactics';

/**
 * How one attribute grows on a level-up (ETH-110): with probability `chance` (default 1) it gains
 * a whole number of points from `min` to `max` inclusive, else nothing. The roll is seeded, so a
 * caster's Brawn can be `{ min: 1, max: 1, chance: 0.25 }` and a warrior's Grit `{ min: 1, max: 2 }`.
 */
export interface GrowthRoll {
  readonly min: number;
  readonly max: number;
  readonly chance?: number;
}

/** Each attribute's level-up roll. An attribute left out never grows. */
export type AttributeGrowth = Readonly<Partial<Record<AttributeId, GrowthRoll>>>;

/** The most points one attribute may gain in one level: a sanity bound for content. */
export const MAX_GROWTH_RATE = 5;

/** The points one roll gains on average: `chance × (min + max) / 2`. */
export function expectedGrowth(roll: GrowthRoll): number {
  return (roll.chance ?? 1) * ((roll.min + roll.max) / 2);
}

export interface ClassDef extends Def {
  /** Starting attributes, before the race's adjustments. */
  readonly attributes: Attributes;
  /** How each attribute may rise per level (`AttributeGrowth`). */
  readonly growth: AttributeGrowth;
  /**
   * The gear families the class is trained in (ETH-035, `src/content/proficiency.ts`): gear of any
   * other family gives half its bonuses. Gear with no family (helms, boots, jewelry) is for everyone.
   * Every kit piece must be trained.
   */
  readonly proficiencies: readonly GearFamily[];
  /**
   * Item def ids every adventurer of the class starts each run wearing (ETH-176): identified, plain,
   * and marked as kit so they are never sold for Trophies. Each must be gear, and no two may fit
   * only the same slot, except that the kit may hold one melee and one ranged main-hand weapon
   * (ETH-208): the one the adventurer's Range pick wants is worn at the start and the other is
   * carried. Left out, the class starts empty-handed.
   */
  readonly kit?: readonly string[];
  /**
   * The class's own Tier-1 version of its kit's main-hand items and first piece of armor (ETH-188):
   * what the Smithy's Artisan Implements and Tailored Attire swap in for the base piece. Each must
   * fit the slot of the piece it replaces. A class that has a `kit` names an upgrade for each piece it
   * has: `weapon` for the melee main-hand item, `ranged` for a ranged one (ETH-208), `defense` for the
   * first armor piece (a kit with no armor needs no `defense`).
   */
  readonly kitUpgrade?: { readonly weapon?: string; readonly ranged?: string; readonly defense?: string };
  /**
   * Consumables every adventurer of the class carries from the start, one of each (ETH-195): known on
   * sight and never sold, like start stock. Unlike `kit` they are not worn, so they may be any usable item.
   */
  readonly supplies?: readonly string[];
  /** The class's Apprentice Trinket (ETH-188): a ring or amulet worn from the start as kit. Required of every class with a `kit`. */
  readonly trinket?: string;
  /** The class's default Forge Stamp (ETH-188), used for random recruits and a slot left on the default. Required of every class with a `kit`. */
  readonly stamp?: StampId;
  /**
   * The class's default build on each tactics axis but the party's (ETH-162, CLAUDE.md §5.2):
   * role, range, focus and habits. Random recruits use it, and a roster adventurer who has made
   * no picks of their own does. Left out, the class plays the neutral option on every axis
   * (`NEUTRAL_PICKS`), which behaves as the baseline always has.
   */
  readonly tactics?: AdventurerPicks;
  /** The class's starting abilities (ETH-037), ids of `ability.*` defs. Every adventurer of the class has them from the first turn. */
  readonly abilities?: readonly string[];
}

/** The default tactics picks of the class `classId`: its own build, or the neutral one. */
export function classTactics(def: Pick<ClassDef, 'tactics'>): AdventurerPicks {
  return def.tactics ?? NEUTRAL_PICKS;
}

/**
 * The kit's upgradeable pieces (ETH-188, ETH-208), as def ids: the first melee item that fits the main
 * hand (`weapon`; the first main-hand item if the kit has no melee one), the first ranged one
 * (`ranged`) and the first piece of armor (`defense`). Any may be missing.
 */
export function kitPieceIds(kit: readonly string[]): { weapon?: string; ranged?: string; defense?: string } {
  const out: { weapon?: string; ranged?: string; defense?: string } = {};
  let firstMain: string | undefined;
  for (const id of kit) {
    if (!ITEMS.has(id)) continue;
    const def = ITEMS.get(id);
    if (gearSlots(def).includes('mainHand')) {
      firstMain ??= id;
      if (isRangedWeapon(def)) out.ranged ??= id;
      else out.weapon ??= id;
    }
    if (out.defense === undefined && def.category === 'armor') out.defense = id;
  }
  if (out.weapon === undefined && firstMain !== undefined) {
    out.weapon = firstMain;
    delete out.ranged;
  }
  return out;
}

export const CLASSES = new Registry<ClassDef>('class');

const points = z.number().int('must be a whole number').min(0, 'must be at least 0').max(MAX_GROWTH_RATE, `must be at most ${MAX_GROWTH_RATE}`);

const growthRollSchema = z
  .strictObject({
    min: points,
    max: points,
    chance: z.number().gt(0, 'must be above 0').max(1, 'must be at most 1').optional(),
  })
  .refine((r) => r.max >= r.min, 'max must be at least min');

const growthSchema = z
  .partialRecord(z.enum(ATTRIBUTE_IDS), growthRollSchema)
  .refine((g) => Object.values(g).some((r) => r !== undefined && expectedGrowth(r) > 0), 'must raise at least one attribute');

/**
 * Why `kit` can't be worn at once, as problem lines: an item that is not gear, or two items that
 * can't both be worn (more kit pieces than slots they share). Ids that don't exist are skipped:
 * the ref check reports them.
 */
export function kitProblems(kit: readonly string[]): string[] {
  const problems: string[] = [];
  const used = new Set<string>();
  const mainHand = new Set<'ranged' | 'melee'>();
  for (const id of kit) {
    if (!ITEMS.has(id)) continue;
    const def = ITEMS.get(id);
    const slots = gearSlots(def);
    if (slots.length === 0) {
      problems.push(`kit item "${id}" is not gear`);
      continue;
    }
    // One melee and one ranged main-hand weapon may both be in the kit (ETH-208): one is worn, the other carried.
    if (slots.includes('mainHand')) {
      const kind = isRangedWeapon(def) ? 'ranged' : 'melee';
      if (mainHand.has(kind)) problems.push(`kit item "${id}" is a second ${kind} main-hand weapon`);
      else if (mainHand.size > 0 && used.has('mainHand')) {
        mainHand.add(kind);
        continue;
      } else mainHand.add(kind);
    }
    const free = slots.find((s) => !used.has(s));
    if (free === undefined) problems.push(`kit item "${id}" shares a slot (${slots.join(', ')}) with another kit item`);
    else used.add(free);
  }
  for (const id of kit) {
    if (ITEMS.has(id) && isTwoHanded(ITEMS.get(id)) && used.has('offHand')) problems.push(`kit item "${id}" is two-handed but the kit has an off-hand item`);
  }
  return problems;
}

/** The item categories a kit consumable (class supplies, start stock) may be in: the same set `propertyProblems` allows for a kit mark. */
export const SUPPLY_CATEGORIES = ['potion', 'flask', 'scroll', 'food'] as const;

/**
 * Why a class's `supplies` can't be issued, as problem lines (ETH-195): each must be an existing,
 * usable item in a kit-consumable category. Ids that don't exist are left to the ref check.
 */
export function suppliesProblems(supplies: readonly string[]): string[] {
  const problems: string[] = [];
  for (const id of supplies) {
    if (!ITEMS.has(id)) continue;
    const def = ITEMS.get(id);
    if (!isUsable(def)) problems.push(`supplies item "${id}" cannot be used`);
    if (!(SUPPLY_CATEGORIES as readonly string[]).includes(def.category)) {
      problems.push(`supplies item "${id}" is a ${def.category}, not one of ${SUPPLY_CATEGORIES.join(', ')}`);
    }
  }
  return problems;
}

/** Why a class's Smithy pieces (`kitUpgrade`, `trinket`, `stamp`) don't work with its kit, as problem lines (ETH-188). */
export function smithyKitProblems(def: Pick<ClassDef, 'kit' | 'kitUpgrade' | 'trinket' | 'stamp'>): string[] {
  const kit = def.kit ?? [];
  if (kit.length === 0) {
    return def.kitUpgrade !== undefined || def.trinket !== undefined || def.stamp !== undefined ? ['has a kitUpgrade, trinket or stamp but no kit'] : [];
  }
  const problems: string[] = [];
  const pieces = kitPieceIds(kit);
  for (const part of ['weapon', 'ranged', 'defense'] as const) {
    {
      const base = pieces[part];
      const id = def.kitUpgrade?.[part];
      const what = part === 'weapon' ? 'main-hand item' : part === 'ranged' ? 'ranged weapon' : 'armor piece';
      if (base === undefined) {
        if (id !== undefined) problems.push(`kitUpgrade.${part}: the kit has no ${what} to upgrade`);
        continue;
      }
      if (id === undefined) {
        problems.push(`has a kit ${what} but no kitUpgrade.${part} (its Tier-1 version)`);
        continue;
      }
      if (!ITEMS.has(id)) continue;
      const item = ITEMS.get(id);
      const baseSlots = gearSlots(ITEMS.get(base));
      if (id === base) problems.push(`kitUpgrade.${part} "${id}" is the base kit piece`);
      else if (!gearSlots(item).some((slot) => baseSlots.includes(slot))) problems.push(`kitUpgrade.${part} "${id}" does not fit the slot of "${base}"`);
      if (part === 'defense' && item.category !== 'armor') problems.push(`kitUpgrade.defense "${id}" is not armor`);
    }
  }
  if (def.trinket === undefined) problems.push('has a kit but no trinket (a ring or amulet)');
  else if (ITEMS.has(def.trinket)) {
    if (ITEMS.get(def.trinket).category !== 'jewelry') problems.push(`trinket "${def.trinket}" is not a ring or amulet`);
    else if (kitProblems([...kit, def.trinket]).length > kitProblems(kit).length) {
      problems.push(`trinket "${def.trinket}" has no free slot alongside the kit`);
    }
  }
  if (def.stamp === undefined) problems.push('has a kit but no default stamp');
  else if (!isStampId(def.stamp)) problems.push(`unknown stamp "${def.stamp as string}"`);
  else if (pieces[STAMPS[def.stamp].piece] === undefined) {
    problems.push(`default stamp "${def.stamp}" targets a ${STAMPS[def.stamp].piece} piece, which the kit does not have`);
  }
  return problems;
}

/** Why a class's kit pieces can't be worn at full strength by it, as problem lines (ETH-035): each must be a family it is trained in. */
export function proficiencyProblems(def: Pick<ClassDef, 'proficiencies' | 'kit' | 'kitUpgrade' | 'trinket'>): string[] {
  const ids = [...(def.kit ?? []), ...Object.values(def.kitUpgrade ?? {}), ...(def.trinket === undefined ? [] : [def.trinket])];
  const problems: string[] = [];
  for (const id of ids) {
    if (!ITEMS.has(id)) continue;
    const family = gearFamily(ITEMS.get(id));
    if (family !== undefined && !def.proficiencies.includes(family)) problems.push(`kit item "${id}" is a ${family} item, which the class is not trained in`);
  }
  return problems;
}

/**
 * Gear families that loot can place but no class is trained in (ETH-035), as problem lines: a find nobody
 * in the guild could ever use at full strength. Looks at every lootable item that has a family. It
 * spans all classes and all items, so `checkContent` runs it over the registered ones (a per-class
 * check would trip on a test registry of one class).
 */
export function untrainedLootProblems(classes: readonly Pick<ClassDef, 'proficiencies'>[]): string[] {
  const problems: string[] = [];
  for (const def of ITEMS.all()) {
    const family = gearFamily(def);
    if (family === undefined || def.loot === undefined) continue;
    if (!classes.some((c) => c.proficiencies.includes(family))) problems.push(`no class is trained in ${family}, the family of lootable item "${def.id}"`);
  }
  return problems;
}

export const CLASS_KIND: ContentKind<ClassDef> = {
  registry: CLASSES,
  schema: z.strictObject({
    ...defShape('class'),
    attributes: attributesSchema,
    growth: growthSchema,
    proficiencies: z
      .array(z.enum(GEAR_FAMILIES))
      .min(1, 'a class is trained in at least one gear family')
      .refine((l) => new Set(l).size === l.length, 'a family may be listed once'),
    kit: z.array(z.string().min(1)).min(1, 'a kit lists at least one item (leave it out for none)').optional(),
    kitUpgrade: z.strictObject({ weapon: z.string().min(1).optional(), ranged: z.string().min(1).optional(), defense: z.string().min(1).optional() }).optional(),
    trinket: z.string().min(1).optional(),
    stamp: z.enum(STAMP_IDS).optional(),
    supplies: z.array(z.string().min(1)).min(1, 'supplies list at least one item (leave it out for none)').optional(),
    tactics: picksSchema.optional(),
    abilities: z.array(z.string().min(1)).min(1, 'abilities list at least one (leave it out for none)').optional(),
  }),
  refs: (def) => [
    ...(def.kit ?? []).map((id, i) => ({ path: `kit[${i}]`, kind: 'item' as const, id })),
    ...(def.supplies ?? []).map((id, i) => ({ path: `supplies[${i}]`, kind: 'item' as const, id })),
    ...(['weapon', 'ranged', 'defense'] as const).flatMap((part) => {
      const id = def.kitUpgrade?.[part];
      return id === undefined ? [] : [{ path: `kitUpgrade.${part}`, kind: 'item' as const, id }];
    }),
    ...(def.trinket === undefined ? [] : [{ path: 'trinket', kind: 'item' as const, id: def.trinket }]),
    ...(def.tactics === undefined ? [] : picksRefs('tactics', def.tactics)),
    ...(def.abilities ?? []).map((id, i) => ({ path: `abilities[${i}]`, kind: 'ability' as const, id })),
  ],
  check: (defs) =>
    defs.flatMap((d) =>
      [...(d.abilities ?? []).filter(isMonsterAbilityId).map((id) => `${id} is a monster ability`), ...kitProblems(d.kit ?? []), ...suppliesProblems(d.supplies ?? []), ...smithyKitProblems(d), ...proficiencyProblems(d), ...(d.tactics === undefined ? [] : picksProblems(d.tactics, undefined, undefined, fitChecker({ classId: d.id, talents: {} })).map((p) => `tactics: ${p}`))].map(
        (p) => `class "${d.id}": ${p}`,
      ),
    ),
};

/** Registers a class def and returns it. Its shape is checked by `validateContent`. */
export function defineClass(def: ClassDef): ClassDef {
  return CLASSES.register(def);
}

export const CLASS_VANGUARD = defineClass({
  id: 'class.vanguard',
  name: 'Vanguard',
  description:
    'A shield-bearer who walks at the head of the party and takes the first blow. Hardy, steady and ' +
    'nearly deaf to magic.',
  hint: 'The first shield into the dark, built to take what the hall throws first.',
  tags: ['martial'],
  attributes: { brawn: 11, finesse: 9, wits: 4, grit: 13 },
  // Each level, on average: Brawn +1, Grit +1.5, Finesse +0.5, Wits +0.25 (a point one level in four).
  growth: {
    brawn: { min: 0, max: 2 },
    finesse: { min: 0, max: 1 },
    wits: { min: 1, max: 1, chance: 0.25 },
    grit: { min: 1, max: 2 },
  },
  proficiencies: ['blade', 'blunt', 'shield', 'light', 'medium', 'heavy'],
  kit: ['item.oak_cudgel', 'item.quilted_jerkin', 'item.round_shield'],
  kitUpgrade: { weapon: 'item.flanged_mace', defense: 'item.riveted_mail' },
  trinket: 'item.copper_band',
  stamp: 'warding',
  // Holds the front, stuns the biggest threat first and answers whoever hits an ally (ETH-193, ETH-038, CLAUDE.md §5.2).
  tactics: { role: ROLE_BULWARK.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_PROTECT_ALLIES.id, habits: [] },
  abilities: ['ability.second_wind', 'ability.shield_bash'],
});

export const CLASS_OUTRIDER = defineClass({
  id: 'class.outrider',
  name: 'Outrider',
  description:
    'A rider without a horse: the guild’s eyes on the road ahead. Quick hands, quick feet, and no wish ' +
    'to be the one standing when the fighting starts.',
  hint: 'Ranges ahead of the party and is first to see the trap.',
  tags: ['martial', 'scout'],
  // 37 starting points and +3.25 a level, the Vanguard's budget (ETH-177 repriced Finesse so it fits).
  attributes: { brawn: 8, finesse: 14, wits: 7, grit: 8 },
  // Each level, on average: Finesse +1.5, Brawn +0.75, Wits +0.5, Grit +0.5.
  growth: {
    brawn: { min: 1, max: 1, chance: 0.75 },
    finesse: { min: 1, max: 2 },
    wits: { min: 1, max: 1, chance: 0.5 },
    grit: { min: 1, max: 1, chance: 0.5 },
  },
  // A shortbow and a knife (ETH-208): the neutral default wields the knife until the player picks Back line or Keep away.
  proficiencies: ['blade', 'bow', 'sling', 'light'],
  kit: ['item.shortbow', 'item.skinning_knife', 'item.soft_boots'],
  kitUpgrade: { weapon: 'item.trail_dirk', ranged: 'item.recurve_shortbow', defense: 'item.ridge_boots' },
  trinket: 'item.knotwork_pendant',
  stamp: 'nimble',
  // Shoots from behind with the bow in hand, so Aimed Shot works (ETH-038). The Scout role and Close support cost wins at party 3 (ETH-193).
  tactics: { role: ROLE_SKIRMISHER.id, range: RANGE_BACK_LINE.id, focus: FOCUS_WEAKEST.id, habits: [] },
  abilities: ['ability.field_bandage', 'ability.aimed_shot'],
});

export const CLASS_LOREKEEPER = defineClass({
  id: 'class.lorekeeper',
  name: 'Lorekeeper',
  description:
    'A scholar of the guild’s library who goes down to read the dungeon itself: its marks, its traps and the ' +
    'things it leaves lying about. Its Mend and Mending Circle keep the party on its feet, but in a fight of its ' +
    'own the Lorekeeper is a weak fighter, and the most fragile of the guild.',
  hint: 'Reads the dark the way others read a ledger.',
  tags: ['scholar'],
  // 33 starting points, +3.25 a level. Wits only feeds Mend and Mending Circle, not blows, so the Lorekeeper is trimmed to trail the field.
  attributes: { brawn: 5, finesse: 8, wits: 12, grit: 8 },
  // Each level, on average: Wits +1.5, Grit +0.75, Brawn +0.5, Finesse +0.5.
  growth: {
    brawn: { min: 1, max: 1, chance: 0.5 },
    finesse: { min: 1, max: 1, chance: 0.5 },
    wits: { min: 1, max: 2 },
    grit: { min: 1, max: 1, chance: 0.75 },
  },
  // A sling and a staff (ETH-208): Back line wields the sling and keeps the staff for a change of pick.
  proficiencies: ['staff', 'sling', 'light'],
  kit: ['item.sling', 'item.ashwood_staff', 'item.quilted_jerkin'],
  // Tools of a scholar who would rather keep a fight at a distance (ETH-195): a stun and a slow to throw.
  supplies: ['item.thunderpod', 'item.hobbling_tar'],
  kitUpgrade: { weapon: 'item.ironshod_staff', ranged: 'item.stitched_sling', defense: 'item.scribes_coat' },
  trinket: 'item.hearthstone_amulet',
  stamp: 'warding',
  // A fragile scholar fights from behind the others, going for casters first (ETH-193).
  tactics: { role: ROLE_WARDEN.id, range: RANGE_BACK_LINE.id, focus: FOCUS_CASTERS.id, habits: [] },
  abilities: ['ability.mend', 'ability.mending_circle'],
});

export const CLASS_REAVER = defineClass({
  id: 'class.reaver',
  name: 'Reaver',
  description: 'A hireling from the border holds who settles every argument with an axe. Hits hard, thinks later.',
  hint: 'Clears a room by making it smaller.',
  tags: ['martial'],
  // 33 starting points and +3.25 a level: four under the Vanguard's 37, since the hatchet's +2 damage
  // is the rest of its edge (ETH-177; on 37 it won twice as often as the Vanguard).
  attributes: { brawn: 11, finesse: 9, wits: 4, grit: 9 },
  // Each level, on average: Brawn +1.5, Grit +1, Finesse +0.5, Wits +0.25.
  growth: {
    brawn: { min: 1, max: 2 },
    finesse: { min: 1, max: 1, chance: 0.5 },
    wits: { min: 1, max: 1, chance: 0.25 },
    grit: { min: 1, max: 1 },
  },
  proficiencies: ['axe', 'blade', 'blunt', 'light', 'medium'],
  kit: ['item.iron_hatchet', 'item.iron_cap'],
  kitUpgrade: { weapon: 'item.bearded_axe', defense: 'item.brow_helm' },
  trinket: 'item.garnet_signet',
  stamp: 'keen',
  // Seeks the fight, since each kill heals it (ETH-038). It was the control group of the tactics defaults (ETH-193).
  tactics: { role: ROLE_BERSERKER.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_WEAKEST.id, habits: [] },
  abilities: ['ability.blood_tithe'],
});

export const CLASS_RUNEWARD = defineClass({
  id: 'class.runeward',
  name: 'Runeward',
  description:
    'A scholar-guardian trained to hold the line with staff, buckler, and etched barriers. Less heavy-handed than a Vanguard, ' +
    'a Runeward turns blows with Runic Ward and patches its own hurts with Siphon Mend while stepping between allies and danger.',
  hint: 'Holds the door with ashwood, shield, and a shell of drawn runes.',
  tags: ['scholar', 'ward'],
  attributes: { brawn: 5, finesse: 8, wits: 12, grit: 11 },
  growth: {
    brawn: { min: 1, max: 1, chance: 0.25 },
    finesse: { min: 1, max: 1, chance: 0.5 },
    wits: { min: 1, max: 2 },
    grit: { min: 0, max: 2 },
  },
  proficiencies: ['staff', 'blunt', 'shield', 'light', 'medium'],
  kit: ['item.ashwood_staff', 'item.round_shield'],
  // A single control tool gives Aegis a way to seal a threat from the start.
  supplies: ['item.thunderpod'],
  kitUpgrade: { weapon: 'item.runed_stave', defense: 'item.sigil_buckler' },
  trinket: 'item.wardstone_band',
  stamp: 'warding',
  tactics: { role: ROLE_AEGIS.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_PROTECT_ALLIES.id, habits: [] },
  abilities: ['ability.runic_ward', 'ability.siphon_mend'],
});

export const CLASS_MISTCALLER = defineClass({
  id: 'class.mistcaller',
  name: 'Mistcaller',
  description:
    'A hearth-and-river caster who binds fire and cold water into mist. Keeps the party on its feet with steady heals over time ' +
    'ahead of the blows, and answers from the back line with bolts of ember when the line holds.',
  hint: 'Where hearth-fire meets cold water, the mist rises — and mends.',
  tags: ['scholar', 'elemental'],
  attributes: { brawn: 5, finesse: 9, wits: 12, grit: 8 },
  growth: {
    brawn: { min: 1, max: 1, chance: 0.25 },
    finesse: { min: 1, max: 1, chance: 0.75 },
    wits: { min: 1, max: 2 },
    grit: { min: 1, max: 1, chance: 0.75 },
  },
  proficiencies: ['staff', 'sling', 'light'],
  kit: ['item.sling', 'item.ashwood_staff', 'item.quilted_jerkin'],
  kitUpgrade: { weapon: 'item.steambound_staff', ranged: 'item.stitched_sling', defense: 'item.mistweave_coat' },
  trinket: 'item.sea_glass_pendant',
  stamp: 'nimble',
  tactics: { role: ROLE_TIDEWEAVER.id, range: RANGE_BACK_LINE.id, focus: FOCUS_CASTERS.id, habits: [] },
  abilities: ['ability.spring_rain', 'ability.ember_bolt'],
});
