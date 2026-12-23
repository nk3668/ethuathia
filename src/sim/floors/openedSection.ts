/**
 * The one "inside an opened bonus section" check (ETH-303): its ground, its tunnel and its gate.
 * The AI sets no goal there outside a visit (`visitBar`, `sectionBar.ts`, ETH-376): no exploring and
 * no errands. It limits goals, not paths, so an adventurer released inside walks out, and fighting
 * and following a leader work as usual.
 * Two goals go in on purpose: `act.recover_contract_item` (without the item the run couldn't be won)
 * and `act.seek_fallen_ally` (the ally is one of the party's own).
 * A leaf module: any domain may import it.
 */
import type { Floor } from '../state';

/** Whether a tile is in `floor`'s opened section, or `null` when the floor has none, so callers pay nothing. */
export function openedSectionTest(floor: Floor): ((x: number, y: number) => boolean) | null {
  const section = floor.section;
  if (section === undefined || section.stored !== undefined) return null;
  const { area, gate, tunnel } = section;
  return (x, y) =>
    (x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h) ||
    (x === gate.x && y === gate.y) ||
    tunnel.some((p) => p.x === x && p.y === y);
}
