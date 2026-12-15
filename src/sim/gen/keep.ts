/**
 * The keep (ETH-250): one big hall at the center of a floor, laid out before the other rooms so they keep
 * their distance from it. It is the floor's first room (`draft.rooms[0]`), which `gen.stairs` with `keep: 1`
 * reads as the place for the stairs down. Draws nothing from the rng.
 */
import { Terrain } from '../state';
import { readParams } from './params';
import { defineGenStep, rectTiles } from './types';
import type { Rect } from './types';

export const GEN_KEEP = defineGenStep({
  id: 'gen.keep',
  name: 'Raise the keep',
  description: 'Carves one large hall at the center of the floor, as its first room. Other rooms are laid out around it.',
  parse(raw) {
    return readParams(raw, {
      width: { default: 14, min: 3, max: 250, integer: true },
      height: { default: 8, min: 3, max: 250, integer: true },
    });
  },
  run(draft, p) {
    const { terrain } = draft;
    if (draft.rooms.length > 0) throw new Error('the keep must be the first room: put gen.keep before gen.rooms');
    if (p.width > terrain.width - 2 || p.height > terrain.height - 2) {
      throw new RangeError(`a ${p.width}x${p.height} keep doesn't fit inside the border of a ${terrain.width}x${terrain.height} floor`);
    }
    const keep: Rect = {
      x: Math.floor((terrain.width - p.width) / 2),
      y: Math.floor((terrain.height - p.height) / 2),
      w: p.width,
      h: p.height,
    };
    for (const t of rectTiles(keep)) terrain.set(t.x, t.y, Terrain.Floor);
    draft.rooms.push(keep);
  },
});
