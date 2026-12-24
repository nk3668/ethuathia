/** What the player is shown of the Ember Glassworks (ETH-311): the log lines, tooltips and glyphs. */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, FEATURE_EVER_BURNING_BRAZIER, FEATURE_FURNACE_SHUTTER, TERRAIN_FIRE_VENT } from '../../src/content';
import { snapshot, step, Terrain } from '../../src/sim';
import type { SimEvent } from '../../src/sim';
import { describeTile } from '../../src/ui/map/scene';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { atBrazier, brazierOf, glassworksRun, GLASSWORKS, member, onlyGlassworks } from '../sim/emberGlassworksSetup';
import { coveredCodePoints } from './fontCmap';

afterEach(() => vi.restoreAllMocks());

describe('the Ember Glassworks on screen', () => {
  it('logs the brazier, and has tooltips for it and for the vents', () => {
    onlyGlassworks();
    const state = glassworksRun();
    atBrazier(state);
    const view = snapshot(state);
    expect(JSON.stringify(describeTile(view, brazierOf(state).pos))).toContain('Ever-Burning Brazier');
    const width = state.floors.d1?.terrain.width as number;
    const vents = Array.from(state.floors.d1?.terrain.cells ?? []).flatMap((c, i) => (c === Terrain.FireVent ? [{ x: i % width, y: Math.floor(i / width) }] : []));
    const tiles = vents.map((pos) => JSON.stringify(describeTile(view, pos)));
    expect(tiles.some((t) => t.includes('Fire vent: burns whoever enters it or starts a turn on it'))).toBe(true);

    const actor = member(state, 0);
    const events: SimEvent[] = [...step(state, [{ type: 'possess', actor: actor.id }])];
    events.push(...step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'interact' } as never }]));
    const text = events.map((e) => describeEvent(e, () => 'Ana').text).join('\n');
    expect(text).toContain('Ana stokes the ever-burning brazier.');
    expect(text).toContain('+7 Chart Fragments.');
  });

  it('has its glyphs in both bundled weights of the map font', () => {
    const files = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
    const chars = [
      FEATURE_FURNACE_SHUTTER.states?.sealed?.ch,
      FEATURE_FURNACE_SHUTTER.states?.open?.ch,
      FEATURE_EVER_BURNING_BRAZIER.states?.ready?.ch,
      FEATURE_EVER_BURNING_BRAZIER.states?.spent?.ch,
      TERRAIN_FIRE_VENT.glyph.ch,
    ];
    expect(chars).toEqual(['Æ', 'æ', 'Û', 'û', '^']);
    expect(BONUS_SECTIONS.get(GLASSWORKS).gate).toBe(FEATURE_FURNACE_SHUTTER.id);
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(files, `jetbrains-mono-latin-${weight}-normal.woff2`));
      for (const ch of chars) expect(covered.has((ch as string).codePointAt(0) as number), `${ch} at ${weight}`).toBe(true);
    }
  });
});
