/**
 * What a monster can do beyond a blow (ETH-228): its abilities on the ability engine, read by tag.
 * A caster has a `damage` + `ranged` ability (its bolt), a support a `heal` or a `buff` one. These
 * helpers are the one place the AI, the threat estimate, the Codex-facing focus kinds and the death
 * cause ask "can it bolt, how far, what is the bolt called".
 */
import { ABILITIES, isBlastAbility, isBoltAbility, isHexAbility, isZoneAbility, MONSTERS, monsterAbilityIds } from '../../content';
import type { AbilityDef, MonsterDef } from '../../content';
import type { AbilityTag } from '../../content';
import type { Entity } from '../state';
import { silencingStatus } from '../stats/statuses';
import { templatesOf } from './overlay';
import type { MonsterTemplateDef } from '../../content';

/** The abilities of a monster of `def` with these templates on it, unknown ids skipped. */
export function monsterAbilityDefs(def: MonsterDef, templates: readonly MonsterTemplateDef[] = []): AbilityDef[] {
  return monsterAbilityIds(def, templates)
    .filter((id) => ABILITIES.has(id))
    .map((id) => ABILITIES.get(id));
}

/** A monster's bolt: its first `damage` + `ranged` ability. */
export function boltOfDef(def: MonsterDef, templates: readonly MonsterTemplateDef[] = []): AbilityDef | undefined {
  return monsterAbilityDefs(def, templates).find(isBoltAbility);
}

/** `entity`'s bolt, if it is a monster that has one. */
export function boltOf(entity: Entity): AbilityDef | undefined {
  return MONSTERS.has(entity.def) ? boltOfDef(MONSTERS.get(entity.def), templatesOf(entity)) : undefined;
}

/** How far `entity`'s bolt reaches, or `undefined` for a creature with none. */
export function boltRange(entity: Entity): number | undefined {
  const bolt = boltOf(entity);
  return bolt === undefined ? undefined : (bolt.range as number);
}

/** What a bolt is called in the log and in a death cause: the ability's name, lower-cased at the start ("gob of bog-slime"). */
export function boltName(bolt: AbilityDef): string {
  return bolt.name.charAt(0).toLowerCase() + bolt.name.slice(1);
}

/** True when `entity` is a monster with an ability tagged `tag`. */
export function hasMonsterTag(entity: Entity, tag: AbilityTag): boolean {
  return MONSTERS.has(entity.def) && monsterAbilityDefs(MONSTERS.get(entity.def), templatesOf(entity)).some((a) => a.abilityTags.includes(tag));
}

/** The longest reach among `entity`'s abilities tagged `tag`, or `fallback` with none. */
export function reachOfTag(entity: Entity, tag: AbilityTag, fallback: number): number {
  if (!MONSTERS.has(entity.def)) return fallback;
  const ranges = monsterAbilityDefs(MONSTERS.get(entity.def), templatesOf(entity))
    .filter((a) => a.abilityTags.includes(tag) && typeof a.range === 'number')
    .map((a) => a.range as number);
  return ranges.length === 0 ? fallback : Math.max(...ranges);
}

/** True for an ability a caster turns on the party: a bolt, a blast or a hex (ETH-042). */
const isOffence = (a: AbilityDef): boolean => isBoltAbility(a) || isBlastAbility(a) || isHexAbility(a);

/** A monster of def's first bolt, blast or hex, or undefined for one that has none. */
export function offenceOfDef(def: MonsterDef, templates: readonly MonsterTemplateDef[] = []): AbilityDef | undefined {
  return monsterAbilityDefs(def, templates).find(isOffence);
}

/** entity's bolts, blasts and hexes (none for a creature without any). */
export function offenceAbilities(entity: Entity): AbilityDef[] {
  return MONSTERS.has(entity.def) ? monsterAbilityDefs(MONSTERS.get(entity.def), templatesOf(entity)).filter(isOffence) : [];
}

/** How far the longest-reaching bolt, blast or hex of entity goes, or undefined with none. */
export function offenceReach(entity: Entity): number | undefined {
  const ranges = offenceAbilities(entity).map((a) => a.range as number);
  return ranges.length === 0 ? undefined : Math.max(...ranges);
}

/** True when `enemy` could bolt, blast or hex `target` from where they stand: it has such a power, is not silenced, and `target` is within its reach (shared by Rush the caster and flight, ETH-320). */
export function reachesWithOffence(enemy: Entity, target: Entity): boolean {
  if (silencingStatus(enemy) !== null) return false;
  const range = offenceReach(enemy);
  return range !== undefined && Math.max(Math.abs(enemy.pos.x - target.pos.x), Math.abs(enemy.pos.y - target.pos.y)) <= range;
}

/**
 * The zone abilities (a cloud, a patch of thorns) of a monster whose role is `caster` (ETH-251). A support that lays
 * a cloud (the Thurifer) is not a kiter, so only casters count: they hold their distance for it and read as ranged.
 */
export function casterZones(entity: Entity): AbilityDef[] {
  return MONSTERS.has(entity.def) && MONSTERS.get(entity.def).role === 'caster'
    ? monsterAbilityDefs(MONSTERS.get(entity.def), templatesOf(entity)).filter(isZoneAbility)
    : [];
}
