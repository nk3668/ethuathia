/** The Ember Glassworks' layout and guards (ETH-311), for every entrance, side and size. */
import { describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_OLD_DELVE, MONSTERS, OMEN_ONLY_TAG, MONSTER_TEMPLATES, checkContent } from '../../src/content';
import { DIRS_8, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { Terrain } from '../../src/sim';
import type { SectionDraft } from '../../src/sim';
import { rollTemplates } from '../../src/sim/combat/overlay';
import { ALONG, buildDraft, EMBER, GLASSWORKS, SIDES, SIZES } from './emberGlassworksSetup';

const key = (p: Pos) => `${p.x},${p.y}`;
const brazierOf = (draft: SectionDraft) => draft.features[0] as SectionDraft['features'][number];

/** The tiles reached from `from` in 8-way steps over tiles `open` accepts. */
function flood(draft: SectionDraft, from: Pos, open: (p: Pos, code: number) => boolean): Set<string> {
  const seen = new Set([key(from)]);
  const queue = [from];
  for (const at of queue) {
    for (const d of DIRS_8) {
      const p = { x: at.x + d.x, y: at.y + d.y };
      if (seen.has(key(p)) || !draft.terrain.inBounds(p.x, p.y) || !open(p, draft.terrain.get(p.x, p.y))) continue;
      seen.add(key(p));
      queue.push(p);
    }
  }
  return seen;
}

const dry = (_p: Pos, code: number) => code === Terrain.Floor;

function tiles(draft: SectionDraft, code: number): Pos[] {
  const out: Pos[] = [];
  const { area, terrain } = draft;
  for (let y = area.y; y < area.y + area.h; y++) for (let x = area.x; x < area.x + area.w; x++) if (terrain.get(x, y) === code) out.push({ x, y });
  return out;
}

const layouts = SIZES.flatMap((size) => SIDES.flatMap((side) => ALONG.map((along) => ({ size, side, along }))));

describe('the glassworks layout', () => {
  it('is the two sizes the spec gives', () => {
    expect(BONUS_SECTIONS.get(GLASSWORKS).size).toEqual({ small: SIZES[0], large: SIZES[2] });
  });

  it('keeps every open tile reachable, the brazier dry-shod, and nothing on a vent, for many seeds', () => {
    for (const layout of layouts) {
      for (let seed = 1; seed <= 8; seed++) {
        const draft = buildDraft({ ...layout, seed });
        const { area, entrance } = draft;
        const label = `${layout.size.w}x${layout.size.h} ${layout.side} ${layout.along} seed ${seed}`;
        const vents = tiles(draft, Terrain.FireVent);
        const floor = tiles(draft, Terrain.Floor);
        expect(vents.length, label).toBeGreaterThan(100);
        const all = flood(draft, entrance, (_p, code) => code !== Terrain.Wall);
        expect(all.size, label).toBe(vents.length + floor.length);
        for (const p of [...vents, ...floor]) expect(p.x > area.x && p.y > area.y && p.x < area.x + area.w - 1 && p.y < area.y + area.h - 1, label).toBe(true);
        const brazier = brazierOf(draft).pos;
        expect(flood(draft, entrance, dry).has(key(brazier)), label).toBe(true);
        for (const d of DIRS_8) expect(draft.terrain.get(brazier.x + d.x, brazier.y + d.y), label).toBe(Terrain.Floor);
        for (const { pos } of [...draft.features, ...draft.spawns]) expect(draft.terrain.get(pos.x, pos.y), label).toBe(Terrain.Floor);
        expect(new Set(draft.spawns.map((s) => key(s.pos))).size, label).toBe(draft.spawns.length);
      }
    }
  });

  it('has two dry ways out from the brazier that share no tile', () => {
    for (const layout of layouts) {
      const draft = buildDraft(layout);
      const { entrance } = draft;
      const brazier = brazierOf(draft).pos;
      // With any one other tile gone the way is still there, so (Menger) there are two that share none.
      for (const cut of tiles(draft, Terrain.Floor)) {
        if (key(cut) === key(entrance) || key(cut) === key(brazier)) continue;
        const reach = flood(draft, entrance, (p, code) => code === Terrain.Floor && key(p) !== key(cut));
        expect(reach.has(key(brazier)), `${layout.side} ${layout.along} ${layout.size.w}: ${key(cut)}`).toBe(true);
      }
    }
  });

  it('posts more guards as the glassworks grows, two in five on piers ringed by vents, all ember-touched', () => {
    for (const layout of layouts) {
      const draft = buildDraft(layout);
      const total = Math.round(5 * draft.scale * 1.25);
      expect(draft.spawns).toHaveLength(total);
      for (const spawn of draft.spawns) expect(spawn.monster?.overlay?.templates).toEqual([EMBER]);
      const piers = draft.spawns.filter((s) => s.monster?.homeRoom?.h === 3 && s.monster.homeRoom.w === 3);
      expect(piers).toHaveLength(Math.round(total * 0.4));
      for (const { monster } of piers) {
        const room = monster?.homeRoom as { x: number; y: number; w: number; h: number };
        for (let x = room.x - 1; x <= room.x + room.w; x++) {
          expect(draft.terrain.get(x, room.y - 1)).toBe(Terrain.FireVent);
          expect(draft.terrain.get(x, room.y + room.h)).toBe(Terrain.FireVent);
        }
      }
      const catwalk = draft.spawns.filter((s) => !piers.includes(s));
      expect(new Set(catwalk.map((s) => s.monster?.homeRoom?.y)).size).toBe(2);
      for (const { pos } of draft.spawns) expect(Math.max(Math.abs(pos.x - draft.entrance.x), Math.abs(pos.y - draft.entrance.y))).toBeGreaterThan(5);
      for (const { monster } of catwalk) {
        expect([2, 3]).toContain(monster?.homeRoom?.h);
      }
    }
  });

  it('draws casters and supports for the piers and the rest for the catwalks, on deep floors and shallow ones', () => {
    const ranged = (def: string) => ['caster', 'support'].includes(MONSTERS.get(def).role);
    const isPier = (s: SectionDraft['spawns'][number]) => s.monster?.homeRoom?.w === 3;
    for (let seed = 1; seed <= 10; seed++) {
      const deep = buildDraft({ seed, depth: 14 });
      for (const s of deep.spawns) expect(ranged(s.def), `${s.def} seed ${seed}`).toBe(isPier(s));
    }
    // The first floor has one caster, so every pier holds it and no catwalk does.
    for (let seed = 1; seed <= 5; seed++) {
      const shallow = buildDraft({ seed, depth: 1, dungeon: DUNGEON_OLD_DELVE.id });
      expect(shallow.spawns).toHaveLength(6);
      for (const s of shallow.spawns) expect(ranged(s.def), `${s.def} seed ${seed}`).toBe(isPier(s));
    }
  });
});

describe('the ember-touched template', () => {
  it('is never rolled by generation', () => {
    const rng = Rng.seeded(1, 'test/templates');
    const rolled = new Set<string>();
    for (const def of MONSTERS.all()) for (let i = 0; i < 40; i++) for (const id of rollTemplates(def, rng, 1)) rolled.add(id);
    expect(rolled.size).toBeGreaterThan(10);
    expect(rolled.has(EMBER)).toBe(false);
    expect(MONSTER_TEMPLATES.get(EMBER).tags).not.toContain(OMEN_ONLY_TAG);
    const anything = (kind: string) => ({ kind, has: () => true });
    expect(checkContent(['generation step', 'section builder', 'stat', 'trigger', 'rule condition', 'rule action'].map(anything))).toEqual([]);
  });
});
