/**
 * A section's ambush (ETH-307): monsters that are not there until the first party member steps into
 * the area, however it got there. It is sprung at the end of the turn that moved it in, once, with no
 * RNG draw: the places were chosen when the floor was built.
 */
import { BONUS_SECTIONS, MONSTERS } from '../../content';
import type { TurnCtx } from '../domain';
import { getFloor } from '../entities';
import { scaledToDanger } from '../combat/dangerScaling';
import { spawnMonster } from '../combat/monsters';
import { registerInvariant } from '../invariants';
import { isSheltered } from '../shelter';
import type { BonusSection, RunState } from '../state';
import { arrivalTile, floorDanger } from './dungeon';

/** Whether `section` is joined and still holds an ambush that a member at `x`, `y` springs. */
function springs(section: BonusSection, x: number, y: number): boolean {
  const area = section.ambush?.area;
  return area !== undefined && section.stored === undefined && x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h;
}

/** The floors domain's `turnEnd` hook: any turn can move a member in (walking, a swap, a push, a blink). */
export function springAmbush({ state, emit }: Pick<TurnCtx, 'state' | 'emit'>): void {
  for (const id of state.party) {
    const member = state.entities[id];
    if (member?.actor === undefined || member.actor.hp <= 0) continue;
    const floor = getFloor(state, member.floor);
    const section = floor.section;
    if (section?.ambush === undefined || !springs(section, member.pos.x, member.pos.y)) continue;
    const def = BONUS_SECTIONS.has(section.type) ? BONUS_SECTIONS.get(section.type).ambush : undefined;
    const { places } = section.ambush;
    delete section.ambush;
    if (def === undefined) continue;
    const overlay = scaledToDanger(MONSTERS.get(def.monster), floorDanger(state, floor.depth));
    let count = 0;
    for (const place of places) {
      const pos = arrivalTile(state, floor.id, place, (tile) => isSheltered(state, floor.id, tile));
      if (pos === null) break;
      spawnMonster(state, def.monster, floor.id, pos, overlay);
      count++;
    }
    if (count > 0) emit({ type: 'ambushSprung', actor: member.id, section: section.type, count, floor: floor.id, pos: { x: member.pos.x, y: member.pos.y } });
  }
}

/** Every ambush still waiting has its places on its own section's ground. */
registerInvariant('floors.ambush', (state: RunState) => {
  const problems: string[] = [];
  for (const [floorId, floor] of Object.entries(state.floors)) {
    const ambush = floor.section?.ambush;
    if (ambush === undefined) continue;
    const { area, places } = ambush;
    for (const p of places) {
      if (p.x < area.x || p.y < area.y || p.x >= area.x + area.w || p.y >= area.y + area.h) problems.push(`floor "${floorId}" ambush: (${p.x}, ${p.y}) is outside its area`);
    }
  }
  return problems;
});
