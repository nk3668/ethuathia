/**
 * Deep water on screen (ETH-249): the terrain's glyph resolves to the ETH-254 waves drawing (never
 * text), the map scene names it by its content id, and the offline icon renders the same strokes.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TERRAIN } from '../../src/content';
import { createRun, snapshot, TERRAIN_IDS, Terrain } from '../../src/sim';
import { DEEP_WATER_COLOR, WavesIcon, WAVES_CHAR } from '../../src/ui/map';
import { glyphStyle } from '../../src/ui/map/glyphs';
import { tileSubject } from '../../src/ui/map/scene';
import { GlyphMark } from '../../src/ui/codex/Explain';

describe('deep water rendering', () => {
  it('maps the terrain code to its content id, whose glyph is the waves mark in deep water blue', () => {
    // Map memory and the scene store 1 + the terrain code and look the id up in TERRAIN_IDS.
    expect(TERRAIN_IDS[Terrain.DeepWater]).toBe('terrain.deep_water');
    const style = glyphStyle('terrain.deep_water');
    expect(style.ch).toBe(WAVES_CHAR);
    expect(style.color).toBe(DEEP_WATER_COLOR);
    expect(TERRAIN.get('terrain.deep_water').glyph.ch).toBe(WAVES_CHAR);
  });

  it('shows the Codex glyph as the waves icon, not as typed text', () => {
    const html = renderToStaticMarkup(<GlyphMark glyph={TERRAIN.get('terrain.deep_water').glyph} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain(WAVES_CHAR);
  });

  it('has an offline icon drawn as strokes, with no font and no text', () => {
    const html = renderToStaticMarkup(<WavesIcon size={24} />);
    expect(html).toContain('<svg');
    expect(html).toContain(DEEP_WATER_COLOR);
    expect(html).not.toContain('<text');
    expect(html).not.toContain('≈');
  });

  it('scales the Codex glyph with the text around it (1em, fixed drawing box)', () => {
    const html = renderToStaticMarkup(<GlyphMark glyph={TERRAIN.get('terrain.deep_water').glyph} />);
    expect(html).toContain('width="1em"');
    expect(html).toContain('viewBox="0 0 16 16"');
  });

  it('explains a deep-water tile on hover, and leaves plain floor and wall to the tile line', () => {
    const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: ['#####', '#@.~#', '#####'], monsters: false }, 1);
    const snap = snapshot(state);
    expect(tileSubject(snap, { x: 3, y: 1 })).toBe('terrain.deep_water');
    expect(tileSubject(snap, { x: 2, y: 1 })).toBeNull();
    expect(tileSubject(snap, { x: 0, y: 0 })).toBeNull();
  });
});
