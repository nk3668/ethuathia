/** The Cold Crucible (ETH-312): its layout, its Guardian and tenders, and the Quench-bound template. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, DUNGEONS, monsterRole, MONSTERS } from '../../src/content';
import { Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { checkInvariants, createRun, floorIdAt, SECTION_BUILDERS, Terrain } from '../../src/sim';
import type { SectionDraft, SectionSide } from '../../src/sim';
import { eliteTier } from '../../src/sim/combat/elite';
import { rollTemplates } from '../../src/sim/combat/overlay';
import { zoneStatusOnly } from '../../src/sim/combat/zoneAi';
import { statValue } from '../../src/sim/stats/getStat';
import { cruciblePlan, guardianPool } from '../../src/sim/floors/coldCrucible';
import { floorDanger, floorDungeon } from '../../src/sim/floors/dungeon';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { guardianOf, loneGuardian, monsterTurn, onlyCrucible, partyAt } from './coldCrucibleSetup';

afterEach(() => vi.restoreAllMocks());

const SIDES: readonly SectionSide[] = ['right', 'below'];

function draftOf(size: { w: number; h: number }, side: SectionSide, offset: number, extra: Partial<SectionDraft> = {}): SectionDraft {
  const area = side === 'right' ? { x: 64, y: 3, ...size } : { x: 2, y: 32, ...size };
  const entrance: Pos = side === 'right' ? { x: area.x + 1, y: area.y + offset } : { x: area.x + offset, y: area.y + 1 };
  const small = BONUS_SECTIONS.get('section.cold_crucible').size.small;
  return {
    depth: 8,
    danger: 9,
    dungeon: DUNGEONS.get(DUNGEON_UNDERFOLD.id),
    partySize: 4,
    terrain: new Grid(area.x + area.w, area.y + area.h, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed: 1,
    floorId: floorIdAt(8),
    bossFloors: [6, 12, 18],
    siblings: [floorIdAt(8)],
    claimed: [],
    scale: (size.w * size.h) / (small.w * small.h),
    nextGroupId: 9,
    rng: Rng.seeded(offset, 'test/build'),
    loot: Rng.seeded(offset, 'test/loot'),
    features: [],
    items: [],
    spawns: [],
    ...extra,
  };
}

const build = (draft: SectionDraft): SectionDraft => {
  SECTION_BUILDERS.get('builder.cold_crucible').build(draft);
  return draft;
};

/** What is wrong with a built hall. Only dry floor counts as a way through. */
function problems(draft: SectionDraft): string[] {
  const out: string[] = [];
  const { area, terrain } = draft;
  const plan = cruciblePlan(draft);
  const key = (p: Pos) => `${p.x},${p.y}`;
  const flood = (from: Pos, open: (p: Pos) => boolean) => {
    const seen = new Set([key(from)]);
    const todo = [from];
    while (todo.length > 0) {
      const p = todo.pop() as Pos;
      for (const n of [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }]) {
        if (seen.has(key(n)) || !terrain.inBounds(n.x, n.y) || terrain.get(n.x, n.y) !== Terrain.Floor || !open(n)) continue;
        seen.add(key(n));
        todo.push(n);
      }
    }
    return seen;
  };
  const reached = flood(draft.entrance, () => true);
  let floor = 0;
  let water = 0;
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      const code = terrain.get(x, y);
      if (code === Terrain.Wall) continue;
      if (x <= area.x || y <= area.y || x >= area.x + area.w - 1 || y >= area.y + area.h - 1) out.push(`carved outside at ${x},${y}`);
      if (code === Terrain.Floor) floor++;
      else water++;
    }
  }
  if (terrain.get(draft.entrance.x, draft.entrance.y) !== Terrain.Floor) out.push('entrance is rock');
  if (floor !== reached.size) out.push(`${floor - reached.size} tiles not reachable dry`);
  if (water !== 12) out.push(`${water} tiles of water, not two troughs`);
  // A dry loop round the dais, inside the troughs: cutting it on any one side still joins the other sides.
  const ring: Pos[] = [];
  for (let d = -2; d <= 2; d++) ring.push({ x: plan.anvil.x + d, y: plan.anvil.y - 2 }, { x: plan.anvil.x + d, y: plan.anvil.y + 2 }, { x: plan.anvil.x - 2, y: plan.anvil.y + d }, { x: plan.anvil.x + 2, y: plan.anvil.y + d });
  if (ring.some((p) => terrain.get(p.x, p.y) !== Terrain.Floor)) out.push('no dry loop round the dais');

  const [anvil, ...others] = draft.features;
  if (anvil === undefined || others.length > 0 || anvil.pos.x !== plan.anvil.x || anvil.pos.y !== plan.anvil.y) out.push('not one anvil on the dais');
  const inHall = (p: Pos) => p.x >= plan.hall.x && p.y >= plan.hall.y && p.x < plan.hall.x + plan.hall.w && p.y < plan.hall.y + plan.hall.h;
  if (inHall(draft.entrance)) out.push('no throat');
  const guards = draft.spawns.filter((s) => s.monster?.guards !== undefined);
  const tenders = draft.spawns.filter((s) => s.monster?.guards === undefined);
  if (guards.length !== 1) out.push(`${guards.length} guardians`);
  if (tenders.length < 2 || tenders.length > 4) out.push(`${tenders.length} tenders`);
  for (const s of draft.spawns) {
    if (terrain.get(s.pos.x, s.pos.y) !== Terrain.Floor || !inHall(s.pos)) out.push(`${s.def} off the hall floor`);
  }
  if (new Set(draft.spawns.map((s) => key(s.pos))).size !== draft.spawns.length) out.push('two monsters on one tile');
  for (const t of tenders) if (Math.abs(t.pos.y - plan.anvil.y) <= Math.floor(plan.hall.h / 4) + 2) out.push('a tender outside the alcoves');
  return out;
}

const { small, large } = BONUS_SECTIONS.get('section.cold_crucible').size;
const sizes = [small, { w: 41, h: 25 }, { w: 43, h: 26 }, { w: 46, h: 27 }, large];

describe('the Cold Crucible’s layout', () => {
  it.each(sizes.flatMap((size) => SIDES.map((side) => [size, side] as const)))('holds at %o entered from the %s, wherever the entrance falls', (size, side) => {
    const last = (side === 'right' ? size.h : size.w) - 2;
    for (let offset = 1; offset <= last; offset++) expect(problems(build(draftOf(size, side, offset))), `${offset}`).toEqual([]);
  });

  it('has two tenders in the smallest hall and four in the largest', () => {
    const count = (size: { w: number; h: number }) => build(draftOf(size, 'right', 5)).spawns.length - 1;
    expect([count(small), count(large)]).toEqual([2, 4]);
  });
});

describe('the Guardian', () => {
  it.each([DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id])('stands on every floor of %s, over several seeds', (dungeonId) => {
    const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
    for (let seed = 1; seed <= 4; seed++) {
      const state = createRun({ ...base, dungeonId, depth: undefined, contracts: [] }, seed);
      for (const node of Object.values(state.dungeon.nodes)) {
        const danger = floorDanger(state, node.depth);
        const draft = build(draftOf(small, 'right', 5, { depth: node.depth, danger, dungeon: floorDungeon(state, node.depth), rng: Rng.seeded(seed, `g/${node.id}`) }));
        const guardians = draft.spawns.filter((s) => s.monster?.guards !== undefined);
        expect(guardians, `${node.id} at Danger ${danger}`).toHaveLength(1);
        expect(['brute', 'skirmisher', 'swarm']).toContain(monsterRole(MONSTERS.get((guardians[0] as { def: string }).def)));
      }
    }
  });

  it('prefers a heavy brute, then any brute, then anything that fights hand to hand', () => {
    const all = MONSTERS.all().filter((m) => m.handPlaced !== true && m.sharesTile !== true && !m.tags.includes('swimmer'));
    const heavy = all.find((m) => m.role === 'brute' && m.stats.armor >= 2) ?? all.find((m) => m.family === 'family.constructs' && m.role === 'brute');
    const light = all.find((m) => m.role === 'brute' && m.stats.armor < 2 && m.family !== 'family.constructs' && m.family !== 'family.giants');
    const nimble = all.find((m) => m.role === 'skirmisher');
    const caster = all.find((m) => m.role === 'caster');
    if (heavy === undefined || light === undefined || nimble === undefined || caster === undefined) throw new Error('the bestiary lacks a kind');
    expect(guardianPool([caster, nimble, light, heavy])).toEqual([heavy]);
    expect(guardianPool([caster, nimble, light])).toEqual([light]);
    expect(guardianPool([caster, nimble])).toEqual([nimble]);
    expect(guardianPool([caster])).toEqual([]);
  });

  it('is a tier 2 elite with 1.8x HP, 2 more Armor and 15% less speed', () => {
    onlyCrucible();
    const state = loneGuardian();
    const guardian = guardianOf(state);
    const def = MONSTERS.get(guardian.def);
    expect(guardian.monster?.overlay?.templates).toEqual(['template.quench_bound']);
    expect(eliteTier(guardian)).toBe(2);
    expect(statValue(state, guardian, 'hp')).toBe(Math.round(def.stats.hp * 1.8));
    expect(guardian.actor.hp).toBe(statValue(state, guardian, 'hp'));
    expect(statValue(state, guardian, 'armor')).toBeGreaterThanOrEqual(def.stats.armor + 2);
    expect(statValue(state, guardian, 'speed')).toBe(Math.round(def.stats.speed * 0.85));
    expect(checkInvariants(state)).toEqual([]);
  });

  it('leaves a chilling pool of radius 1 under whoever it hits, which does no damage', () => {
    onlyCrucible();
    const state = loneGuardian();
    const guardian = guardianOf(state);
    partyAt(state, { x: guardian.pos.x - 1, y: guardian.pos.y });
    for (let i = 0; i < 80 && (state.domains.combat.zones?.length ?? 0) === 0; i++) {
      for (const id of state.party) {
        const e = state.entities[id];
        if (e?.actor !== undefined) e.actor.hp = 200;
      }
      monsterTurn(state, guardian);
    }
    const [zone] = state.domains.combat.zones ?? [];
    expect(zone).toMatchObject({ name: 'Quench-Chill', radius: 1, affects: 'foes' });
    expect(zone && zoneStatusOnly(zone)).toBe(true);
  });
});

describe('the Quench-bound template', () => {
  it('is never rolled by generation', () => {
    const rng = Rng.seeded(1, 'test/templates');
    for (const def of MONSTERS.all()) {
      for (let i = 0; i < 20; i++) expect(rollTemplates(def, rng, 1)).not.toContain('template.quench_bound');
    }
  });
});
