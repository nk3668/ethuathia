/**
 * What a legendary's effect is worth when gear is weighed (ETH-351, ETH-461). Apart from `legendary.ts`, which the
 * core of the sim loads early: asking what an adventurer can cast from there makes an import cycle.
 */
import { abilitiesOf, resolveAbility } from '../abilities/state';
import type { ActorEntity, Entity, RunState } from '../state';
import type { ItemInstance } from './instance';
import { knownLegendary } from './legendary';

/** True if `entity` has an ability to cast with a direct heal that can reach an ally (ETH-461). */
function healsAllies(state: RunState, entity: Entity): boolean {
  if (entity.actor === undefined) return false;
  return abilitiesOf(entity).some(
    (def) => def.trigger === undefined && [...def.effects, ...resolveAbility(state, entity as ActorEntity, def).extraEffects].some(({ effect }) => effect.kind === 'heal' && effect.to === 'other'),
  );
}

/**
 * What `item`'s effect is worth to `wearer` when gear is weighed: nothing while unidentified or once its save is used,
 * and nothing for a healer's effect (`healersOnly`) unless `wearer` can heal an ally.
 */
export function legendaryPoints(state: RunState, wearer: Entity | undefined, item: ItemInstance | null): number {
  if (item === null) return 0;
  const def = knownLegendary(state, item);
  if (def === undefined || (def.fatalSave !== undefined && item.spent === true)) return 0;
  if (def.healersOnly === true && (wearer === undefined || !healsAllies(state, wearer))) return 0;
  return def.gearPoints;
}
