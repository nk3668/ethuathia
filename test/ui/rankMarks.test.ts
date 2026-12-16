import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEATURES, ITEMS, MONSTERS, TERRAIN } from '../../src/content';
import { createRun, getEntity, perceiveParty, snapshot, spawnMonster } from '../../src/sim';
import type { ActorEntity, RunState } from '../../src/sim';
import {
  actorGlyphId,
  AsciiTheme,
  BOSS_COLOR,
  buildScene,
  DEEP_WATER_COLOR,
  describeTile,
  glyphStyle,
  GlyphTable,
  GREEK_PROBE,
  Overlay,
  paintWaves,
  WAVES,
  WAVES_CHAR,
  wavesPath,
} from '../../src/ui/map';
import type { AtlasCanvas, AtlasContext, MapContext } from '../../src/ui/map';
import { cellGlyph, cellOverlay } from '../../src/ui/map/scene';
import { coveredCodePoints } from './fontCmap';

const ROOT = join(import.meta.dirname, '..', '..');
const FONT_FILES = join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
const DOC = readFileSync(join(ROOT, 'docs', 'VISUAL-DESIGN.md'), 'utf8');
const CSS = readFileSync(join(ROOT, 'src', 'ui', 'fonts.css'), 'utf8');

/** Greek letters reserved for the Underfold's monsters (ETH-254, the M5.5 design page). */
const RESERVED_GREEK: Record<string, string> = {
  Σ: 'Grave-sexton',
  ι: 'Needlefin school',
  Ψ: 'Harpooner',
  ρ: 'Trench-gulper',
  Φ: 'Dread-psalmist',
  Π: 'Oathshield',
  Δ: 'Oathblade',
  Λ: 'Vow-keeper',
  μ: 'Pollen-mites',
};

const ROOM = ['#####################', '#@@.................#', '#...................#', '#........#..........#', '#####################'];
// A sealed chamber on the right: nothing in it is ever in view.
const SEALED = ['##########', '#@..#...##', '#...#...##', '##########'];

function run(): RunState {
  return createRun(
    {
      party: [
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
        { name: 'Oren', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      floorText: ROOM,
    },
    1,
  );
}

function foe(state: RunState, def: string, x: number, y: number, templates?: string[]): ActorEntity {
  const e = spawnMonster(state, def, 'd1', { x, y }, templates === undefined ? undefined : { templates }) as ActorEntity;
  return getEntity(state, e.id) as ActorEntity;
}

function visible(state: RunState) {
  perceiveParty(state);
  return snapshot(state);
}

/** A theme over recording canvases; returns every call made on the atlas canvas. */
function recordingTheme() {
  const calls: { name: string; args: unknown[]; fillStyle?: unknown; strokeStyle?: unknown; font?: unknown; lineWidth?: unknown }[] = [];
  const makeCtx = () => {
    const props: Record<string, unknown> = {};
    return new Proxy(props, {
      get(target, key: string) {
        if (key in target) return target[key];
        return (...args: unknown[]) =>
          calls.push({ name: key, args, fillStyle: target.fillStyle, strokeStyle: target.strokeStyle, font: target.font, lineWidth: target.lineWidth });
      },
      set(target, key: string, value) {
        target[key] = value;
        return true;
      },
    });
  };
  const atlasCtx = makeCtx();
  const t = new AsciiTheme({
    fontFamily: 'Mono',
    background: '#0e1116',
    badgeColor: '#e3e8ee',
    createCanvas: (width, height) => ({ width, height, getContext: () => atlasCtx }) as unknown as AtlasCanvas,
  });
  t.setCellSize(12, 20);
  const target = makeCtx() as unknown as MapContext;
  return { t, calls, target };
}

describe('bundled Greek glyphs', () => {
  const reserved = [...Object.keys(RESERVED_GREEK)];

  it('are in both bundled weights of JetBrains Mono', () => {
    for (const weight of [400, 700]) {
      const covered = coveredCodePoints(join(FONT_FILES, `jetbrains-mono-greek-${weight}-normal.woff2`));
      for (const ch of [...reserved, ...GREEK_PROBE]) expect(covered.has(ch.codePointAt(0) as number), `${ch} at ${weight}`).toBe(true);
    }
  });

  it('load from fonts.css at weights 400 and 700, with a unicode-range that covers them', () => {
    for (const weight of [400, 700]) {
      const block = CSS.split('@font-face').find((b) => b.includes(`jetbrains-mono-greek-${weight}-normal.woff2`));
      expect(block, `greek ${weight}`).toBeDefined();
      expect(block).toContain(`font-weight: ${weight};`);
      expect(block).toContain('U+0370-0377');
      expect(block).toContain('U+03A3-03FF');
    }
    expect(CSS).not.toMatch(/https?:\/\//);
    expect(CSS).not.toMatch(/\.woff['"]/);
  });

  it('are probed in the load call, so the browser fetches the Greek faces before the atlas is drawn again', () => {
    for (const ch of reserved) expect(GREEK_PROBE).toContain(ch);
    const canvas = readFileSync(join(ROOT, 'src', 'ui', 'map', 'MapCanvas.tsx'), 'utf8');
    expect(canvas).toMatch(/GREEK_PROBE/);
    expect(canvas).toMatch(/\[400, 700\]/);
  });
});

describe('reserved map characters', () => {
  const looks = [
    ...MONSTERS.all().map((d) => ({ id: d.id, ch: d.glyph.ch, boss: d.boss === true })),
    ...TERRAIN.all().map((d) => ({ id: d.id, ch: d.glyph.ch, boss: false })),
    ...FEATURES.all().flatMap((d) => [d.glyph, ...Object.values(d.states ?? {})].map((g) => ({ id: d.id, ch: g.ch, boss: false }))),
    ...ITEMS.all().map((d) => ({ id: d.id, ch: d.glyph.ch, boss: false })),
  ];

  // The Underfold's monsters that already use their reserved letter (ETH-140: the Grave-sexton's Σ).
  // Ψ is shared with the Tidemarshal (ETH-252): a boss may share its family's letter.
  const TAKEN: Record<string, string[]> = {
    Σ: ['monster.grave_sexton'],
    μ: ['monster.pollen_mites'],
    ι: ['monster.needlefin_school'],
    Ψ: ['monster.harpooner', 'monster.tidemarshal'],
    ρ: ['monster.trench_gulper'],
    Φ: ['monster.dread_psalmist'],
    // The Court's Sworn (ETH-253); the Castellan shares the Oathshield's letter.
    Π: ['monster.oathshield', 'monster.unsworn_castellan'],
    Δ: ['monster.oathblade'],
    Λ: ['monster.vow_keeper'],
  };

  it('keep every Greek letter for its monster: nothing else in content takes one', () => {
    for (const look of looks) {
      if (TAKEN[look.ch]?.includes(look.id) === true) continue;
      expect(Object.keys(RESERVED_GREEK), `${look.id} ${look.ch}`).not.toContain(look.ch);
    }
    for (const [ch, ids] of Object.entries(TAKEN)) expect(looks.filter((l) => l.ch === ch).map((l) => l.id).sort(), ch).toEqual([...ids].sort());
  });

  it('keep z for sleep only', () => {
    expect(looks.filter((l) => l.ch === 'z').map((l) => l.id)).toEqual([]);
    // A sleeping monster is the only thing drawn as z.
    expect(glyphStyle('monster.gloam_rat:asleep').ch).toBe('z');
  });

  it('keep ≈ for deep water only', () => {
    expect(looks.filter((l) => l.ch === '≈' && l.id !== 'terrain.deep_water')).toEqual([]);
  });

  it('keep every regular monster letter distinct from map and terrain glyphs', () => {
    const map = new Set([...TERRAIN.all().map((d) => d.glyph.ch), ...FEATURES.all().map((d) => d.glyph.ch), '@']);
    for (const m of MONSTERS.all().filter((d) => !d.boss)) expect(map.has(m.glyph.ch), `${m.id} ${m.glyph.ch}`).toBe(false);
  });

  it('give each regular monster family a single-cell glyph', () => {
    for (const look of looks) expect([...look.ch], look.id).toHaveLength(1);
  });

  it('are listed in docs/VISUAL-DESIGN.md §4.6', () => {
    const section = DOC.slice(DOC.indexOf('### 4.6'));
    for (const [ch, name] of Object.entries(RESERVED_GREEK)) expect(section, name).toContain(`\`${ch}\``);
    expect(section).toContain('#ff626e');
  });
});

describe('rank marks in the snapshot and glyph ids', () => {
  it('mark a boss, an elite, a plain monster and the party apart', () => {
    const state = run();
    const boss = foe(state, 'monster.foreman_dunmarrow', 7, 1);
    const elite = foe(state, 'monster.gloam_rat', 5, 1, ['template.frenzied']);
    const plain = foe(state, 'monster.gloam_rat', 4, 2);
    const snap = visible(state);
    const rank = (id: number) => snap.floor.actors.find((a) => a.id === id)?.rank;
    expect([rank(boss.id), rank(elite.id), rank(plain.id)]).toEqual(['boss', 'elite', undefined]);
    for (const m of snap.party) expect(snap.floor.actors.find((a) => a.id === m.id)?.rank).toBeUndefined();
  });

  it('does not count an Omen-only trait as an elite', () => {
    const state = run();
    const e = foe(state, 'monster.gloam_rat', 5, 1);
    expect(visible(state).floor.actors.find((a) => a.id === e.id)?.rank).toBeUndefined();
  });

  it('gives a boss precedence over the elite underline, even for a boss with templates', () => {
    const state = run();
    const boss = foe(state, 'monster.foreman_dunmarrow', 7, 1, ['template.frenzied']);
    expect(visible(state).floor.actors.find((a) => a.id === boss.id)?.rank).toBe('boss');
  });

  it('only lists actors in view, so a mark is never drawn on unseen ground', () => {
    const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: SEALED }, 1);
    const hiddenBoss = foe(state, 'monster.foreman_dunmarrow', 7, 1);
    const seenBoss = foe(state, 'monster.foreman_dunmarrow', 3, 2);
    const snap = visible(state);
    expect(snap.floor.visible[1 * snap.floor.width + 7]).toBe(0);
    expect(snap.floor.actors.some((a) => a.id === hiddenBoss.id)).toBe(false);
    expect(snap.floor.actors.find((a) => a.id === seenBoss.id)?.rank).toBe('boss');
    // The scene has no glyph at all for the sealed tile, so there is nothing for a mark to attach to.
    const scene = buildScene(snap, { selected: null, hover: null }, new GlyphTable());
    expect(cellGlyph(scene.codes[1 * snap.floor.width + 7] as number)).toBe(0);
  });

  it('builds glyph ids with the rank, the tint and the sleeping mark in a fixed order', () => {
    const base = { id: 1, def: 'monster.gloam_rat', pos: { x: 1, y: 1 }, faction: 'monster' as const, name: 'x', hp: 1, maxHp: 1 };
    expect(actorGlyphId({ ...base, rank: 'boss' }, null)).toBe('monster.gloam_rat:boss');
    expect(actorGlyphId({ ...base, rank: 'elite', tint: '#a6e22e' }, null)).toBe('monster.gloam_rat@#a6e22e:elite');
    expect(actorGlyphId({ ...base, rank: 'boss', asleep: true }, null)).toBe('monster.gloam_rat:boss:asleep');
    // A party slot never carries a rank.
    expect(actorGlyphId({ ...base, rank: 'boss' }, 2)).toBe('party.2');
  });

  it('draws a boss in bold crimson and an elite in its own color, and a sleeper keeps both marks and shows z', () => {
    const rat = glyphStyle('monster.gloam_rat');
    const boss = glyphStyle('monster.gloam_rat:boss');
    expect(boss).toMatchObject({ ch: rat.ch, color: BOSS_COLOR, bold: true, rank: 'boss' });
    expect(BOSS_COLOR).toBe('#ff626e');
    const elite = glyphStyle('monster.gloam_rat@#a6e22e:elite');
    expect(elite).toMatchObject({ ch: rat.ch, color: '#a6e22e', rank: 'elite' });
    expect(glyphStyle('monster.gloam_rat:elite').color).toBe(rat.color);
    expect(glyphStyle('monster.gloam_rat:boss:asleep')).toMatchObject({ ch: 'z', color: BOSS_COLOR, bold: true, rank: 'boss' });
    expect(glyphStyle('monster.gloam_rat@#a6e22e:elite:asleep')).toMatchObject({ ch: 'z', color: '#a6e22e', rank: 'elite' });
    expect(glyphStyle('monster.gloam_rat').rank).toBeUndefined();
  });

  it('keeps the scene glyphs ranked and the overlays on top, unchanged by the marks', () => {
    const state = run();
    const boss = foe(state, 'monster.foreman_dunmarrow', 7, 1);
    const snap = visible(state);
    const table = new GlyphTable();
    const plain = buildScene(snap, { selected: null, hover: null }, table);
    const hovered = buildScene(snap, { selected: null, hover: boss.pos }, table);
    const at = boss.pos.y * snap.floor.width + boss.pos.x;
    expect(table.id(cellGlyph(plain.codes[at] as number))).toBe('monster.foreman_dunmarrow:boss');
    expect(cellGlyph(hovered.codes[at] as number)).toBe(cellGlyph(plain.codes[at] as number));
    expect(cellOverlay(hovered.codes[at] as number) & Overlay.Hover).toBeTruthy();
    expect(cellOverlay(plain.codes[at] as number) & Overlay.Hover).toBeFalsy();
  });

  it('explains the marks in the tile tooltip, including on a sleeper', () => {
    const state = run();
    const boss = foe(state, 'monster.foreman_dunmarrow', 7, 1);
    const elite = foe(state, 'monster.gloam_rat', 5, 1, ['template.frenzied']);
    (getEntity(state, elite.id)?.monster as { asleep?: boolean }).asleep = true;
    const snap = visible(state);
    expect(describeTile(snap, boss.pos)?.things.join('|')).toMatch(/Boss: .*corner brackets/);
    const eliteTip = describeTile(snap, elite.pos)?.things.join('|') ?? '';
    expect(eliteTip).toMatch(/Elite: .*underline/);
    expect(eliteTip).toContain('Asleep (drawn as z)');
    expect(snap.floor.actors.find((a) => a.id === elite.id)).toMatchObject({ asleep: true, rank: 'elite' });
  });

  it('is a read-only projection: taking snapshots leaves the entities as they were', () => {
    const a = run();
    const b = run();
    foe(a, 'monster.foreman_dunmarrow', 7, 1);
    foe(b, 'monster.foreman_dunmarrow', 7, 1);
    perceiveParty(a);
    perceiveParty(b);
    snapshot(a);
    snapshot(a);
    expect(JSON.stringify(a.entities)).toBe(JSON.stringify(b.entities));
  });
});

describe('painting marks', () => {
  const BG = '#0e1116';

  it('draws a boss as a crimson bold letter with four corner brackets inside the cell', () => {
    const { t, calls, target } = recordingTheme();
    t.drawCell(target, 0, 0, 'monster.gloam_rat:boss', 'visible');
    const text = calls.find((c) => c.name === 'fillText');
    expect(text).toMatchObject({ fillStyle: BOSS_COLOR, font: expect.stringContaining('700 ') });
    const bars = calls.filter((c) => c.name === 'fillRect' && c.fillStyle === BOSS_COLOR);
    expect(bars).toHaveLength(8);
    for (const b of bars) {
      const [x, y, w, h] = b.args as [number, number, number, number];
      expect([x, y, x + w, y + h].every((n) => Number.isInteger(n))).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect((x as number) + (w as number)).toBeLessThanOrEqual(12);
      expect((y as number) + (h as number)).toBeLessThanOrEqual(20);
    }
    // One bar in each corner, along each edge.
    const corners = new Set(bars.map((b) => `${(b.args[0] as number) < 6 ? 'L' : 'R'}${(b.args[1] as number) < 10 ? 'T' : 'B'}`));
    expect([...corners].sort()).toEqual(['LB', 'LT', 'RB', 'RT']);
  });

  it('draws an elite with its own color and one short underline, and no brackets', () => {
    const { t, calls, target } = recordingTheme();
    t.drawCell(target, 0, 0, 'monster.gloam_rat@#a6e22e:elite', 'visible');
    expect(calls.find((c) => c.name === 'fillText')).toMatchObject({ fillStyle: '#a6e22e' });
    const bars = calls.filter((c) => c.name === 'fillRect' && c.fillStyle === '#a6e22e');
    expect(bars).toHaveLength(1);
    const [x, y, w, h] = bars[0]?.args as [number, number, number, number];
    expect(y + (h as number)).toBe(20);
    expect(w).toBeLessThan(12);
    expect(x).toBeGreaterThan(0);
    expect(calls.filter((c) => c.fillStyle === BOSS_COLOR)).toHaveLength(0);
  });

  it('draws no mark on a plain monster and scales the marks with the cell', () => {
    const plain = recordingTheme();
    plain.t.drawCell(plain.target, 0, 0, 'monster.gloam_rat', 'visible');
    expect(plain.calls.filter((c) => c.name === 'fillRect')).toHaveLength(1);
    const small = recordingTheme();
    small.t.setCellSize(6, 10);
    small.t.drawCell(small.target, 0, 0, 'monster.gloam_rat:boss', 'visible');
    const big = recordingTheme();
    big.t.setCellSize(24, 40);
    big.t.drawCell(big.target, 0, 0, 'monster.gloam_rat:boss', 'visible');
    const thickness = (r: ReturnType<typeof recordingTheme>) => Math.min(...r.calls.filter((c) => c.fillStyle === BOSS_COLOR && c.name === 'fillRect').map((c) => Math.min(c.args[2] as number, c.args[3] as number)));
    expect(thickness(small)).toBeGreaterThanOrEqual(1);
    expect(thickness(big)).toBeGreaterThan(thickness(small));
  });

  it('keeps the background fill first and puts the marks over the glyph', () => {
    const { t, calls, target } = recordingTheme();
    t.drawCell(target, 0, 0, 'monster.gloam_rat:boss:asleep', 'visible');
    const names = calls.map((c) => c.name);
    expect(calls.find((c) => c.name === 'fillText')?.args[0]).toBe('z');
    expect(calls.find((c) => c.name === 'fillRect')?.fillStyle).toBe(BG);
    expect(names.indexOf('fillText')).toBeLessThan(names.lastIndexOf('fillRect'));
  });

  it('draws ≈ as two waves in deep water blue, never as text', () => {
    const calls: { name: string; strokeStyle?: unknown }[] = [];
    const props: Record<string, unknown> = {};
    const ctx = new Proxy(props, {
      get: (t, k: string) => (k in t ? t[k] : () => calls.push({ name: k, strokeStyle: t.strokeStyle })),
      set: (t, k: string, v) => ((t[k] = v), true),
    }) as unknown as AtlasContext;
    paintWaves(ctx, { x: 0, y: 0, w: 12, h: 20 }, DEEP_WATER_COLOR);
    expect(calls.filter((c) => c.name === 'stroke')).toHaveLength(2);
    expect(calls.filter((c) => c.name === 'stroke').every((c) => c.strokeStyle === '#2f6fb0')).toBe(true);
    expect(calls.some((c) => c.name === 'fillText')).toBe(false);
    expect(calls.filter((c) => c.name === 'quadraticCurveTo')).toHaveLength(4);
    // The glyph is not fixed to a content def yet (ETH-249), so the theme keys on the character.
    expect(WAVES_CHAR).toBe('≈');
  });
});

describe('deep water waves', () => {
  it('have two waves that stay inside the cell, and the icon path uses the same geometry', () => {
    expect(WAVES).toHaveLength(2);
    for (const w of WAVES) {
      const points = [w.start, ...w.curves.flatMap((c) => [[c[0], c[1]] as const, [c[2], c[3]] as const])];
      for (const [x, y] of points) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(1);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(1);
      }
    }
    const d = wavesPath(100);
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d.match(/Q/g)).toHaveLength(4);
    expect(d.startsWith('M14 42 Q32 18 50 42 Q68 66 86 42')).toBe(true);
  });
});
