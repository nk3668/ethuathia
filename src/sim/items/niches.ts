/**
 * Burial niches (ETH-250): one-tile dead-end alcoves cut into the wall beside a corridor, each holding an
 * ordinary loot item and nothing else. They are not rooms: no stairs, cache or squad is ever put in one.
 * The alcoves are picked from the layout RNG, and the items are rolled from the floor's loot stream, so a
 * floor type without `gen.niches` is generated exactly as before.
 */
import { DIRS_4 } from '../../core';
import type { Pos } from '../../core';
import { readParams } from '../gen/params';
import { defineGenStep } from '../gen/types';
import type { FloorDraft } from '../gen/types';
import { Terrain } from '../state';
import { AFFIX_FLOOR_CHANCE } from './affixes';
import { lootTable, pickLootDef, placeLootItem } from './loot';

interface NicheSite {
  /** The corridor tile the alcove opens onto. */
  readonly from: Pos;
  /** The alcove tile. */
  readonly at: Pos;
}

/** True if `pos` is inside, or touching, a room. Niches stay off room walls so they never touch a doorway. */
function nearRoom(draft: FloorDraft, pos: Pos): boolean {
  return draft.rooms.some((r) => pos.x >= r.x - 2 && pos.x <= r.x + r.w + 1 && pos.y >= r.y - 2 && pos.y <= r.y + r.h + 1);
}

/** Whether a niche can be cut at `at`, opening onto the straight corridor tile `from`: solid wall all round except the opening. */
function canCut(draft: FloorDraft, from: Pos, at: Pos): boolean {
  const { terrain } = draft;
  const d = { x: at.x - from.x, y: at.y - from.y };
  // Keep the floor's border wall intact, and the alcove deeper than the corridor's own row.
  if (at.x < 2 || at.y < 2 || at.x > terrain.width - 3 || at.y > terrain.height - 3) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = at.x + dx;
      const y = at.y + dy;
      // The row of tiles beside the corridor tile is the corridor's own wall: only the alcove's far sides matter.
      if (x === from.x && y === from.y) continue;
      if (dx * d.x + dy * d.y < 0) continue;
      if (terrain.get(x, y) !== Terrain.Wall) return false;
    }
  }
  return true;
}

function sites(draft: FloorDraft): NicheSite[] {
  const { terrain } = draft;
  const taken = new Set(draft.features.map((f) => f.pos.y * terrain.width + f.pos.x));
  const out: NicheSite[] = [];
  for (let y = 2; y < terrain.height - 2; y++) {
    for (let x = 2; x < terrain.width - 2; x++) {
      const from = { x, y };
      if (terrain.get(x, y) !== Terrain.Floor || taken.has(y * terrain.width + x) || nearRoom(draft, from)) continue;
      const floors = DIRS_4.filter((d) => terrain.get(x + d.x, y + d.y) === Terrain.Floor);
      // A straight run of corridor: floor on two opposite sides, wall on the other two.
      const first = floors[0];
      const second = floors[1];
      if (floors.length !== 2 || first === undefined || second === undefined || first.x + second.x !== 0 || first.y + second.y !== 0) continue;
      for (const d of DIRS_4) {
        if (terrain.get(x + d.x, y + d.y) !== Terrain.Wall) continue;
        const at = { x: x + d.x, y: y + d.y };
        if (canCut(draft, from, at)) out.push({ from, at });
      }
    }
  }
  return out;
}

export const GEN_NICHES = defineGenStep({
  id: 'gen.niches',
  name: 'Cut burial niches',
  description:
    'Cuts one-tile alcoves into the wall beside straight corridors and lays one ordinary item in each. A niche is a dead end with no guards, found by walking the corridors.',
  parse(raw) {
    return readParams(raw, {
      /** How many niches to cut, if there is room. */
      count: { default: 4, min: 0, max: 100, integer: true },
      affixChance: { default: AFFIX_FLOOR_CHANCE, min: 0, max: 1 },
    });
  },
  run(draft, p, rng) {
    const table = lootTable(draft.depth).filter((d) => d.category !== 'reagent');
    if (table.length === 0) return;
    const candidates = rng.shuffle(sites(draft));
    let cut = 0;
    for (const site of candidates) {
      if (cut >= p.count) break;
      // An earlier niche may have used this wall.
      if (!canCut(draft, site.from, site.at)) continue;
      draft.terrain.set(site.at.x, site.at.y, Terrain.Floor);
      placeLootItem(draft, pickLootDef(table, draft.loot), site.at, p.affixChance);
      cut++;
    }
  },
});
