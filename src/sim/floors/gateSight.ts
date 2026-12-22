/**
 * Making a bonus section's gate (ETH-303). It is created by the first look at its tile, never when
 * the floor is built, so until then no entity, id or event says there is a section. A leaf module:
 * `perception.ts` imports it.
 */
import type { Pos } from '../../core';
import { BONUS_SECTIONS } from '../../content';
import { addEntity } from '../entities';
import type { Entity, Floor, RunState } from '../state';

/**
 * The gate made by this look: `floor`'s section is still sealed, its gate tile is among `visible`
 * and it has no gate entity yet. `undefined` otherwise.
 */
export function sightGate(state: RunState, floor: Floor, visible: readonly Pos[]): Entity | undefined {
  const section = floor.section;
  if (section?.stored === undefined || !BONUS_SECTIONS.has(section.type)) return undefined;
  const { gate } = section;
  if (!visible.some((p) => p.x === gate.x && p.y === gate.y)) return undefined;
  if (floor.entities.some((id) => state.entities[id]?.feature?.kind === 'gate')) return undefined;
  return addEntity(state, { def: BONUS_SECTIONS.get(section.type).gate, floor: floor.id, pos: gate, feature: { kind: 'gate', section: section.type, open: false } });
}
