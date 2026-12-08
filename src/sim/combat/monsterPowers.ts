/**
 * What a monster can do beyond a blow (ETH-228): its abilities on the ability engine, read by tag.
 * A caster has a `damage` + `ranged` ability (its bolt), a support a `heal` or a `buff` one. These
 * helpers are the one place the AI, the threat estimate, the Codex-facing focus kinds and the death
 * cause ask "can it bolt, how far, what is the bolt called".
 */
import { ABILITIES, MONSTERS, monsterAbilityIds } from '../../content';
import type { AbilityDef, MonsterDef } from '../../content';
import type { AbilityTag } from '../../content';
import type { Entity } from '../state';
import { templatesOf } from './overlay';
import type { MonsterTemplateDef } from '../../content';

/** The abilities of a monster of `def` with these templates on it, unknown ids skipped. */
export function monsterAbilityDefs(def: MonsterDef, templates: readonly MonsterTemplateDef[] = []): AbilityDef[] {
  return monsterAbilityIds(def, templates)
    .filter((id) => ABILITIES.has(id))
    .map((id) => ABILITIES.get(id));
}

/** True when `a` is a ranged attack with a numeric reach (a bolt). */
const isBolt = (a: AbilityDef): boolean => a.abilityTags.includes('damage') && a.abilityTags.includes('ranged') && typeof a.range === 'number';

/** A monster's bolt: its first `damage` + `ranged` ability. */
export function boltOfDef(def: MonsterDef, templates: readonly MonsterTemplateDef[] = []): AbilityDef | undefined {
  return monsterAbilityDefs(def, templates).find(isBolt);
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
