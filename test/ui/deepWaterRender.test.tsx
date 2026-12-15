/**
 * Deep water on screen (ETH-249): the terrain's glyph resolves to the ETH-254 waves drawing (never
 * text), the map scene names it by its content id, and the offline icon renders the same strokes.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TERRAIN } from '../../src/content';
import { TERRAIN_IDS, Terrain } from '../../src/sim';
import { DEEP_WATER_COLOR, WavesIcon, WAVES_CHAR } from '../../src/ui/map';
import { glyphStyle } from '../../src/ui/map/glyphs';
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
});
