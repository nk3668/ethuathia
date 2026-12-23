/** What the player is shown of the Collapsed Survey (ETH-307): the mapped tiles, the log lines and the glyphs. */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_SURVEY_NOTES, FEATURE_SURVEY_STAKE, MONSTERS } from '../../src/content';
import { snapshot } from '../../src/sim';
import type { SimEvent } from '../../src/sim';
import { mappedColor, parseHex, rememberedColor } from '../../src/ui/map/color';
import { buildScene, cellFog, cellGlyph, describeTile, Fog, GlyphTable, tileSubject } from '../../src/ui/map/scene';
import { AsciiTheme } from '../../src/ui/map/theme';
import type { CellState, MapContext } from '../../src/ui/map/theme';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { onlyTypes, readNotes, surveyRun, SURVEY, takeStairs } from '../sim/collapsedSurveySetup';
import { coveredCodePoints } from './fontCmap';

afterEach(() => vi.restoreAllMocks());

describe('a mapped tile', () => {
  function mapped() {
    onlyTypes(SURVEY);
    const state = surveyRun();
    const events = [...readNotes(state), ...takeStairs(state)];
    return { snap: snapshot(state), events };
  }

  it('is drawn apart from seen ground, and its tooltip says it is from the notes', () => {
    const { snap } = mapped();
    const glyphs = new GlyphTable();
    const scene = buildScene(snap, { selected: null, hover: null }, glyphs);
    const stairs = snap.floor.features.find((f) => f.mapped === true && f.def === 'feature.stairs_up') ?? snap.floor.features.find((f) => f.mapped === true);
    const i = (stairs?.pos.y as number) * snap.floor.width + (stairs?.pos.x as number);
    expect(cellFog(scene.codes[i] as number)).toBe(Fog.Mapped);
    expect(glyphs.id(cellGlyph(scene.codes[i] as number))).toContain(stairs?.def);
    const info = describeTile(snap, stairs?.pos as { x: number; y: number });
    expect(info?.fog).toBe('mapped');
    expect(info?.things.length).toBe(2);
    expect(tileSubject(snap, stairs?.pos as { x: number; y: number })).toBe(stairs?.def);
    // Ground the party has seen keeps its own fog.
    const seen = snap.floor.terrain.findIndex((t) => t !== 0);
    expect([Fog.Visible, Fog.Remembered]).toContain(cellFog(scene.codes[seen] as number));
  });

  it('is dimmer than a remembered one', () => {
    const bright = (hex: string) => parseHex(hex).reduce((n, c) => n + c, 0);
    expect(bright(mappedColor('#ffffff', '#000000'))).toBeLessThan(bright(rememberedColor('#ffffff', '#000000')));
    expect(bright(mappedColor('#ffffff', '#000000'))).toBeGreaterThan(0);
  });

  it('carries a dot pattern that a remembered one does not', () => {
    // How many rectangles painting one cell fills: the background, plus the marks.
    const fills = (state: CellState): number => {
      let count = 0;
      const context = () =>
        new Proxy({} as Record<string, unknown>, {
          get: (target, key: string) => (key in target ? target[key] : () => void (key === 'fillRect' && count++)),
        }) as unknown as MapContext;
      const atlas = context();
      const canvas = { getContext: () => atlas };
      const theme = new AsciiTheme({ fontFamily: 'Mono', background: '#000000', badgeColor: '#ffffff', createCanvas: (() => canvas) as never });
      theme.setCellSize(12, 20);
      theme.drawCell(context(), 0, 0, 'monster.gloam_rat', state);
      return count;
    };
    expect(fills('remembered')).toBe(1);
    expect(fills('mapped')).toBe(3);
  });

  it('has log lines for the charting and the mapping', () => {
    const { events } = mapped();
    const text = events.map((e: SimEvent) => describeEvent(e, () => 'Ana').text).join('\n');
    expect(text).toContain('Ana reads the survey notes');
    expect(text).toContain('Ana finds floor 2, the one below, charted in the survey notes.');
    expect(text).toContain('The survey notes map floor 2');
  });
});

describe('the survey’s glyphs', () => {
  it('are in both bundled weights of the map font', () => {
    const files = join(import.meta.dirname, '..', '..', 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
    const chars = [FEATURE_SURVEY_STAKE.states?.sealed?.ch, FEATURE_SURVEY_STAKE.states?.open?.ch, FEATURE_SURVEY_NOTES.glyph.ch, FEATURE_SURVEY_NOTES.states?.spent?.ch, MONSTERS.get('monster.rubble_burrower').glyph.ch];
    expect(chars).toEqual(['÷', 'º', '¿', '_', 'w']);
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(files, `jetbrains-mono-latin-${weight}-normal.woff2`));
      for (const ch of chars) expect(covered.has((ch as string).codePointAt(0) as number), `${ch} at ${weight}`).toBe(true);
    }
  });
});
