/**
 * Codex rows for the abilities a monster, or a monster template, has (ETH-228): one row per
 * ability with its reach, cost and cooldown, so a player can see that a healer will run dry.
 */
import { ABILITIES } from '../../../content';
import type { AbilityDef } from '../../../content';
import type { CodexField } from '../types';

/** "4 tiles, 2 MP, cooldown 3 turns" for one ability. */
export function abilityCostText(def: AbilityDef): string {
  const parts: string[] = [];
  if (typeof def.range === 'number' && def.range > 0) parts.push(`${def.range} tiles`);
  parts.push(def.mp === undefined || def.mp === 0 ? 'no MP' : `${def.mp} MP`);
  parts.push(def.cooldown === 0 ? 'no cooldown' : `cooldown ${def.cooldown} ${def.cooldown === 1 ? 'turn' : 'turns'}`);
  return parts.join(', ');
}

/** One row per known ability id; `minKills` hides them until that Codex tier. */
export function abilityRows(ids: readonly string[], minKills?: number): CodexField[] {
  return ids
    .filter((id) => ABILITIES.has(id))
    .map((id) => {
      const def = ABILITIES.get(id);
      return {
        label: def.name,
        value: abilityCostText(def),
        hint: def.description,
        ...(minKills === undefined ? {} : { minKills }),
      };
    });
}
