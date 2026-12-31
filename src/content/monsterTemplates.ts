/**
 * Monster templates (ETH-117): named changes layered on any monster when it spawns, so "a stronger
 * or stranger version of this monster" needs no new `MonsterDef`. *Venomous*, *Swift*: each is a
 * name prefix, stat changes, a bundle (traits: triggers, extra modifiers), optionally a new role
 * and abilities, and how much more dangerous and better-rewarded it makes the monster.
 *
 * In the sim a monster carries the ids of its templates in its overlay (`MonsterOverlay`,
 * `src/sim/combat/overlay.ts`). Stat changes go through the `combat.overlay` stat provider and the
 * bundle through the `combat.templates` bundle source, each credited to the template, so tooltips
 * say why. Every name and description here is original.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { ABILITIES } from './abilities';
import { bundleRefs, bundleSchema } from './bundles';
import type { Bundle } from './bundles';
import { ecologyTagsOf } from './families';
import type { ContentKind, ContentRef } from './kind';
import { MONSTER_ROLES, MONSTERS, roleAbilityProblems } from './monsters';
import type { MonsterDef, MonsterRole, RoleOverride } from './monsters';
import { defShape, idSchema, nonNegativeInt, positiveInt } from './schema';

/** At most this many templates on one monster (default approved by Nate). */
export const MAX_TEMPLATES = 2;

/** The tag of a template only an Omen puts on a monster: generation never rolls it (ETH-186). */
export const OMEN_ONLY_TAG = 'omen';

/** The tag of a template whose monster walks on fire vents as on plain floor, unburned (ETH-311). */
export const FIRE_WALKER_TAG = 'firewalker';

/** The highest loot tier: 0 is the plain table, higher tiers roll better loot (ETH-052). */
export const MAX_LOOT_TIER = 3;

/** Stat changes by stat id (`hp`, `speed`, …): `add` adds to the base, `mul` multiplies the stat. */
export interface StatChanges {
  readonly add?: Readonly<Record<string, number>>;
  readonly mul?: Readonly<Record<string, number>>;
}

export interface MonsterTemplateDef extends Def, RoleOverride {
  /** Put before the monster's name: "Venomous" makes "Venomous gloam rat". */
  readonly prefix?: string;
  /** Put after the name ("of the Deep"). Content uses prefixes only (the approved default). */
  readonly suffix?: string;
  /** Changes to the monster's base stats, credited to this template in tooltips. */
  readonly stats?: StatChanges;
  /** Traits: modifiers and triggers active on the monster while it lives. */
  readonly bundle?: Bundle;
  /** A new way to fight (`ROLE_RULES`). A caster needs a ranged damage ability, a support a heal or buff one, in `abilities`. */
  readonly role?: MonsterRole;
  /** Ability ids (`ability.m_*`) added to the monster's own (ETH-228). Give MP through `stats.add.mp`. */
  readonly abilities?: readonly string[];
  /** Multiplies the monster's threat, which weighs Trophies and kill XP. */
  readonly threatMul: number;
  /** The loot tier it raises the monster to (0 = the plain table). The highest of a monster's tiers counts. */
  readonly lootTier: number;
  /** How often generation picks it among the templates that fit a monster, relative to the others. */
  readonly weight: number;
  /** Map color for a monster carrying it, lowercase `#rrggbb`. The last template with one wins. */
  readonly glyphTint?: string;
  /** Monster tags or family keys it fits (beast, swarm, vermin and so on); left out, it fits any monster. */
  readonly families?: readonly string[];
  /**
   * The one bonus section (`section.*`) whose layout puts it on a monster (ETH-311, ETH-312), and the Codex says so.
   * Generation never rolls it (`rollsOnItsOwn`).
   */
  readonly section?: string;
}

export const MONSTER_TEMPLATES = new Registry<MonsterTemplateDef>('template');

const statChangesSchema = z.strictObject({
  add: z.record(z.string(), z.number().refine(Number.isFinite, 'must be a finite number')).optional(),
  mul: z.record(z.string(), z.number().positive('must be above 0').refine(Number.isFinite, 'must be a finite number')).optional(),
});

const nameSchema = z.string().trim().min(1, 'must not be empty');

export const MONSTER_TEMPLATE_KIND: ContentKind<MonsterTemplateDef> = {
  registry: MONSTER_TEMPLATES,
  schema: z
    .strictObject({
      ...defShape('template'),
      prefix: nameSchema.optional(),
      suffix: nameSchema.optional(),
      stats: statChangesSchema.optional(),
      bundle: bundleSchema.optional(),
      role: z.enum(MONSTER_ROLES).optional(),
      abilities: z.array(idSchema('ability')).min(1, 'leave it out for none').optional(),
      threatMul: z.number().positive('must be above 0').max(20),
      lootTier: nonNegativeInt.max(MAX_LOOT_TIER),
      weight: positiveInt,
      glyphTint: z.string().regex(/^#[0-9a-f]{6}$/, 'must be a lowercase #rrggbb color').optional(),
      families: z.array(z.string().min(1)).min(1, 'leave it out to fit every monster').optional(),
      section: idSchema('section').optional(),
    })
    .refine((def) => def.prefix !== undefined || def.suffix !== undefined, { message: 'needs a prefix or a suffix', path: ['prefix'] }),
  refs: (def) => [
    ...Object.keys(def.stats?.add ?? {}).map((id): ContentRef => ({ path: `stats.add.${id}`, kind: 'stat', id })),
    ...Object.keys(def.stats?.mul ?? {}).map((id): ContentRef => ({ path: `stats.mul.${id}`, kind: 'stat', id })),
    ...(def.bundle === undefined ? [] : bundleRefs('bundle', def.bundle)),
    ...(def.abilities ?? []).map((id, i): ContentRef => ({ path: `abilities[${i}]`, kind: 'ability', id })),
    ...(def.section === undefined ? [] : [{ path: 'section', kind: 'bonus section', id: def.section }]),
  ],
  check: (defs) => defs.flatMap((d) => [...(d.role === undefined ? [] : roleAbilityProblems(d.role, d.abilities ?? [])), ...templateCostProblems(d)].map((p) => `template "${d.id}": ${p}`)),
};

/**
 * Cost rules for the abilities a template adds (ETH-228): a heal must cost MP or have a cooldown,
 * and an ability that costs MP needs every monster the template fits to have the MP for it (the
 * def's pool plus the template's own `stats.add.mp`).
 */
export function templateCostProblems(t: MonsterTemplateDef): string[] {
  const problems: string[] = [];
  for (const id of t.abilities ?? []) {
    if (!ABILITIES.has(id)) continue;
    const a = ABILITIES.get(id);
    const cost = a.mp ?? 0;
    if (a.abilityTags.includes('heal') && cost === 0 && a.cooldown === 0) problems.push(`${id} heals for free: monster healing must cost MP or have a cooldown`);
    if (cost === 0) continue;
    for (const m of MONSTERS.all()) {
      const pool = (m.stats.mp ?? 0) + (t.stats?.add?.mp ?? 0);
      if (templateFits(t, m) && pool < cost) problems.push(`${id} costs ${cost} MP but it fits ${m.id}, which would have a pool of ${pool}`);
    }
  }
  return problems;
}

/** Registers a def of this kind and returns it. Its shape is checked by `validateContent`. */
export function defineMonsterTemplate(def: MonsterTemplateDef): MonsterTemplateDef {
  return MONSTER_TEMPLATES.register(def);
}

/** True if generation may roll `template`: not one only an Omen or a bonus section puts on a monster. */
export function rollsOnItsOwn(template: MonsterTemplateDef): boolean {
  return template.section === undefined && !template.tags.includes(OMEN_ONLY_TAG);
}

/** True if `template` may be put on a monster of `def`: it lists none of the def's families, or one of them. */
export function templateFits(template: MonsterTemplateDef, def: MonsterDef): boolean {
  return template.families === undefined || template.families.some((f) => ecologyTagsOf(def).includes(f));
}

/** The templates with these ids, in order. Throws on an unknown id. */
export function templateDefs(ids: readonly string[] | undefined): MonsterTemplateDef[] {
  return (ids ?? []).map((id) => MONSTER_TEMPLATES.get(id));
}

/** What a monster's name is built from: its templates, and an own name and title if it has them. */
export interface MonsterNaming {
  readonly templates?: readonly string[];
  /** A proper name ("Vell"): the monster is then called by it, not by its kind. */
  readonly name?: string;
  /** Put after the name ("the Unbowed"). With no name it goes in front, without its "the" ("Roused gloam rat"). */
  readonly title?: string;
}

/**
 * A monster's display name (ETH-117): "Gloam rat", "Venomous gloam rat", "Swift venomous gloam
 * rat", "Vell the Unbowed". A title on a monster with no own name reads as an adjective in front,
 * without its leading "the" and before the template prefixes (ETH-355): "Roused gloam rat",
 * "Roused venomous gloam rat". A unique's def name is already proper, so its title stays behind.
 * With an own `name`, the templates' prefixes are left out (it is someone, not something). Unknown
 * template ids are skipped.
 */
export function monsterDisplayName(def: MonsterDef, naming: MonsterNaming = {}): string {
  if (naming.name !== undefined) return naming.title === undefined ? naming.name : `${naming.name} ${naming.title}`;
  const templates = (naming.templates ?? []).filter((id) => MONSTER_TEMPLATES.has(id)).map((id) => MONSTER_TEMPLATES.get(id));
  // A unique is someone already: its title follows its name, as with an own name.
  const after = def.unique === true && naming.title !== undefined ? ` ${naming.title}` : '';
  const before = def.unique === true || naming.title === undefined ? [] : [naming.title.replace(/^the /i, '')];
  if (templates.length === 0 && before.length === 0) return `${def.name}${after}`;
  const prefixes = templates.flatMap((t) => (t.prefix === undefined ? [] : [t.prefix.toLowerCase()]));
  const suffixes = templates.flatMap((t) => (t.suffix === undefined ? [] : [t.suffix]));
  const text = [...before, ...prefixes, def.name.toLowerCase(), ...suffixes].join(' ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}${after}`;
}

/** True when `naming` gives the monster a proper name, so text uses no article ("Vell", not "the Vell"). */
export function isProperName(naming: MonsterNaming): boolean {
  return naming.name !== undefined;
}

/** A monster def's display name by id, with the naming; the id itself for an unknown def. */
export function monsterDisplayNameOf(defId: string, naming: MonsterNaming = {}): string {
  return MONSTERS.has(defId) ? monsterDisplayName(MONSTERS.get(defId), naming) : defId;
}

// ---------------------------------------------------------------------------------------------
// The first templates

export const TEMPLATE_VENOMOUS = defineMonsterTemplate({
  id: 'template.venomous',
  name: 'Venomous',
  description:
    'Its bite or sting carries a venom that keeps working after the blow: every hit that lands poisons the ' +
    'one it struck for a few turns.',
  hint: 'Green-flecked fangs that leave a lingering burn in the wound.',
  tags: ['trait'],
  prefix: 'Venomous',
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.poisoned', turns: 4, to: 'other' }] }] },
  threatMul: 1.5,
  lootTier: 1,
  weight: 4,
  glyphTint: '#a6e22e',
  families: ['beast', 'swarm'],
});

export const TEMPLATE_SWIFT = defineMonsterTemplate({
  id: 'template.swift',
  name: 'Swift',
  description: 'Lean and quick on its feet: it moves and strikes a third again as often as others of its kind.',
  hint: 'A creature leaner and quicker on the turn than the rest of its litter.',
  tags: ['trait'],
  prefix: 'Swift',
  stats: { mul: { speed: 1.3 } },
  threatMul: 1.5,
  lootTier: 1,
  weight: 4,
  glyphTint: '#7fd1ff',
});

export const TEMPLATE_HULKING = defineMonsterTemplate({
  id: 'template.hulking',
  name: 'Hulking',
  description: 'Half again the size of its kin, with the hide and the heft to match: more HP and heavier blows.',
  hint: 'Broad-backed and scarred, towering a head above its fellows.',
  tags: ['trait'],
  prefix: 'Hulking',
  stats: { mul: { hp: 1.5 }, add: { damage: 1 } },
  threatMul: 2,
  lootTier: 1,
  weight: 3,
  glyphTint: '#e0915a',
});

export const TEMPLATE_HEXSPITTING = defineMonsterTemplate({
  id: 'template.hexspitting',
  name: 'Hexspitting',
  description:
    'Something in the deep dark taught it to spit a sour hex from across a room. It fights as a caster and forgets ' +
    'none of its own spells: it keeps its distance and backs away from anyone who closes in.',
  hint: 'Crackling violet spittle hurled from the far side of a chamber.',
  tags: ['trait'],
  prefix: 'Hexspitting',
  role: 'caster',
  abilities: ['ability.m_sour_hex'],
  threatMul: 1.5,
  lootTier: 1,
  weight: 2,
  glyphTint: '#c58cf2',
});

export const TEMPLATE_IRONCLAD = defineMonsterTemplate({
  id: 'template.ironclad',
  name: 'Ironclad',
  description:
    'Sheathed in calcified plates or salvaged mine-iron that turn aside light blows, though the heavy casing slows its stride and makes it clumsy.',
  hint: 'A dull metallic ring each time an edge strikes thick, mineral-hard hide.',
  tags: ['trait'],
  prefix: 'Ironclad',
  stats: { add: { armor: 2, speed: -10, evasion: -1 }, mul: { hp: 1.2 } },
  threatMul: 1.6,
  lootTier: 1,
  weight: 3,
  glyphTint: '#b0bec5',
});

export const TEMPLATE_KNITFLESH = defineMonsterTemplate({
  id: 'template.knitflesh',
  name: 'Knitflesh',
  description:
    'Torn sinew and split hide draw back together breath by breath, healing 1 HP at the start of every turn until it is put down for good.',
  hint: 'Gashes that pull themselves shut between heartbeats in the lantern light.',
  tags: ['trait'],
  prefix: 'Knitflesh',
  stats: { mul: { hp: 1.25 } },
  bundle: { triggers: [{ on: 'trigger.turn_start', effects: [{ kind: 'heal', amount: 1 }] }] },
  threatMul: 1.8,
  lootTier: 2,
  weight: 2,
  glyphTint: '#7bd88f',
  families: ['beast', 'small_folk', 'fungus', 'giant'],
});

export const TEMPLATE_DAZZLING = defineMonsterTemplate({
  id: 'template.dazzling',
  name: 'Dazzling',
  description:
    'Slick with phosphorescent damp that flares whenever it strikes, leaving spots before its prey’s eyes and making it harder to pin down.',
  hint: 'Pale cavern-fire clinging to claws that leave bright afterimages in the dark.',
  tags: ['trait'],
  prefix: 'Dazzling',
  stats: { add: { evasion: 1 } },
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.dazzled', turns: 3, to: 'other' }] }] },
  threatMul: 1.5,
  lootTier: 1,
  weight: 3,
  glyphTint: '#f4d35e',
});

export const TEMPLATE_RELENTLESS = defineMonsterTemplate({
  id: 'template.relentless',
  name: 'Relentless',
  description:
    'Driven by single-minded hunger, it presses forward recklessly—striking harder and shrugging off ailments while leaving itself open to counterblows.',
  hint: 'A cold, unblinking focus that shakes off poison and never pulls a blow.',
  tags: ['trait'],
  prefix: 'Relentless',
  stats: { add: { accuracy: 2, damage: 1, evasion: -1 } },
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 30 }] },
  threatMul: 1.8,
  lootTier: 2,
  weight: 2,
  glyphTint: '#e36b5b',
});

/**
 * Put on a monster by the Armed Warbands Omen (ETH-186), never rolled on its own (the `omen` tag
 * keeps it out of `rollTemplates`). The Omen's rank adds more armor on top of this one point.
 */
export const TEMPLATE_ARMED = defineMonsterTemplate({
  id: 'template.armed',
  name: 'Armed',
  description:
    'It has taken up arms: scavenged plate and a weapon someone else paid for. It takes a point of armor off every blow, and ' +
    'on a bad day for it, the gear is left where it falls.',
  hint: 'A creature that has taken to wearing what it has killed.',
  tags: ['trait', OMEN_ONLY_TAG],
  prefix: 'Armed',
  bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }] },
  threatMul: 1.3,
  lootTier: 1,
  weight: 1,
  glyphTint: '#c0c7d1',
});
