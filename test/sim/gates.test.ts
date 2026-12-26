/** Gates that seal bonus sections (ETH-303): finding, opening, secrecy and the AI staying out unless it visits. */
import { beforeAll, describe, expect, it } from 'vitest';
import { DIRS_4, DIRS_8 } from '../../src/core';
import type { Pos } from '../../src/core';
import {
  BONUS_SECTION_KIND,
  BONUS_SECTIONS,
  defineFeature,
  FEATURE_CACHE,
  FEATURES,
  UPGRADES,
} from '../../src/content';
import type { BonusSectionDef, UpgradeNodeDef } from '../../src/content';
import {
  addEntity,
  bumpTarget,
  checkInvariants,
  createRun,
  deserialize,
  discoveriesOf,
  ensureFloor,
  explored,
  floorIdAt,
  floorTurnCap,
  getEntity,
  moveEntity,
  placeItem,
  removeEntity,
  runOver,
  serialize,
  STATE_VERSION,
  snapshot,
  spawnMonster,
  step,
  surgeFloor,
  Terrain,
  validateAction,
} from '../../src/sim';
import type { ActorEntity, BonusSection, Command, Entity, EntityId, Floor, RunConfig, RunState, SimEvent } from '../../src/sim';
import { encounterPart } from '../../src/sim/floors/encounters';
import { openedSectionTest } from '../../src/sim/floors/openedSection';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { registerTestSection, TEST_GATE_ID, TEST_SECTION_ID, TEST_STRONGBOX_ID } from '../../tools/testSection';
import { hideShippedSections } from '../onlyTestSections';

const config = (extra: Partial<RunConfig> = {}): RunConfig => ({ ...buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' }), depth: 1, ...extra });
const unlocked = (extra: Partial<RunConfig> = {}): RunConfig => config({ openSections: [TEST_SECTION_ID], ...extra });
const D1 = floorIdAt(1);
const RELIC = 'item.ember_reliquary';

beforeAll(() => {
  hideShippedSections();
  registerTestSection();
});

const floorOf = (state: RunState): Floor => state.floors[D1] as Floor;
const sectionOf = (state: RunState): BonusSection => floorOf(state).section as BonusSection;
const gatesOf = (state: RunState): Entity[] => Object.values(state.entities).filter((e) => e.feature?.kind === 'gate');
const member = (state: RunState, i: number): ActorEntity => getEntity(state, state.party[i] as EntityId) as ActorEntity;
const tileOf = (state: RunState, p: Pos): number => p.y * floorOf(state).terrain.width + p.x;

/** The first seed whose floor `d1` has a section on `side` (either, by default) and passes `ok`. */
function seedWith(cfg: RunConfig, side?: BonusSection['side'], ok: (state: RunState) => boolean = () => true): number {
  for (let seed = 1; seed < 300; seed++) {
    const section = createRun(cfg, seed).floors[D1]?.section;
    if (section !== undefined && (side === undefined || section.side === side) && ok(createRun(cfg, seed))) return seed;
  }
  throw new Error('no such seed');
}

/** Puts party member `i` on `pos`, takes possession and lets everyone look. */
function control(state: RunState, i: number, pos: Pos): { actor: ActorEntity; events: SimEvent[] } {
  const actor = member(state, i);
  moveEntity(state, actor.id, D1, pos);
  return { actor, events: step(state, [{ type: 'possess', actor: actor.id }]) };
}

const act = (state: RunState, actor: ActorEntity, action: Command extends infer C ? (C extends { type: 'playerAction'; action: infer A } ? A : never) : never): SimEvent[] =>
  step(state, [{ type: 'playerAction', actor: actor.id, action }]);

const toward = (from: Pos, to: Pos): Pos => ({ x: to.x - from.x, y: to.y - from.y });
const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

/** The section's ground, gate and tunnel, worked out here so the tests don't lean on the code under test. */
function within(state: RunState): (x: number, y: number) => boolean {
  const { area, gate, tunnel } = sectionOf(state);
  return (x, y) =>
    (x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h) || [gate, ...tunnel].some((p) => p.x === x && p.y === y);
}

/** A run with a member possessed beside the gate, on the approach. */
function atGate(cfg: RunConfig, seed = seedWith(cfg)): { state: RunState; actor: ActorEntity; dir: Pos; events: SimEvent[] } {
  const state = createRun(cfg, seed);
  const { approach, gate } = sectionOf(state);
  const { actor, events } = control(state, 0, approach);
  return { state, actor, dir: toward(approach, gate), events };
}

describe('gate content', () => {
  const problems = (defs: BonusSectionDef[]): readonly string[] => BONUS_SECTION_KIND.check?.(defs) ?? [];

  it('wants a gate of its own per type, told apart sealed from open by more than color', () => {
    const def = BONUS_SECTIONS.get(TEST_SECTION_ID);
    const gate = FEATURES.get(TEST_GATE_ID);
    expect(problems([def])).toEqual([]);
    expect(problems([def, { ...def, id: 'section.copy' }])).toEqual([expect.stringContaining('already the gate of')]);
    const same = defineFeature({ ...gate, id: 'feature.same_gate', states: { sealed: gate.glyph, open: { ...gate.glyph, color: '#000000' } } });
    expect(problems([{ ...def, gate: same.id }])).toEqual([expect.stringContaining('but for color')]);
    expect(problems([{ ...def, gate: FEATURE_CACHE.id }])).toEqual([expect.stringContaining('sealed and an open')]);
  });
});

describe('finding a gate', () => {
  it('makes no entity, event or snapshot entry until its tile is seen', () => {
    const state = createRun(config(), seedWith(config(), undefined, (s) => gatesOf(s).length === 0));
    expect(gatesOf(state)).toEqual([]);
    const { gate } = sectionOf(state);
    const next = state.nextEntityId;
    const { events } = control(state, 0, sectionOf(state).approach);
    const [sighted] = ofType(events, 'gateSighted');
    expect(sighted).toMatchObject({ section: TEST_SECTION_ID, pos: gate, floor: D1 });
    expect(sighted).not.toHaveProperty('charted');
    expect(gatesOf(state).map((e) => [e.id, e.def, e.pos])).toEqual([[next, TEST_GATE_ID, gate]]);
    expect(floorOf(state).terrain.cells[tileOf(state, gate)]).toBe(Terrain.Wall);
    expect(snapshot(state).floor.features).toContainEqual({ pos: gate, def: TEST_GATE_ID, feature: { kind: 'gate', section: TEST_SECTION_ID, open: false } });
    expect(snapshot(state).floor.width).toBe(floorOf(state).terrain.width);
    expect(discoveriesOf(sighted as SimEvent)).toEqual([{ id: TEST_GATE_ID, mark: 'seen' }]);
    expect(checkInvariants(state)).toEqual([]);

    // Once only, a reload included.
    const loaded = deserialize(serialize(state));
    expect(ofType(step(loaded, []), 'gateSighted')).toEqual([]);
    expect(gatesOf(loaded)).toHaveLength(1);
  });

  it('makes a gate in view at the start in createRun, and announces it on the first step', () => {
    const state = createRun(config(), seedWith(config(), undefined, (s) => gatesOf(s).length > 0));
    expect(gatesOf(state).map((e) => e.pos)).toEqual([sectionOf(state).gate]);
    expect((state.memory[D1] as RunState['memory'][string]).features[tileOf(state, sectionOf(state).gate)]?.def).toBe(TEST_GATE_ID);
    expect(checkInvariants(state)).toEqual([]);
    const events = step(state, []);
    expect(ofType(events, 'gateSighted')).toHaveLength(1);
    expect(ofType(step(state, []), 'gateSighted')).toEqual([]);
    expect(gatesOf(state)).toHaveLength(1);
  });

  it.each([
    { chart: 'without', make: () => config(), flag: {} },
    { chart: 'with', make: () => unlocked(), flag: { charted: true } },
  ])('flags the sighting $chart the chart, seen on the way or at the start', ({ make, flag }) => {
    const unseen = createRun(make(), seedWith(make(), undefined, (s) => gatesOf(s).length === 0));
    const atStart = createRun(make(), seedWith(make(), undefined, (s) => gatesOf(s).length > 0));
    for (const events of [control(unseen, 0, sectionOf(unseen).approach).events, step(atStart, [])]) {
      const [sighted] = ofType(events, 'gateSighted');
      expect(sighted && 'charted' in sighted ? { charted: sighted.charted } : {}).toEqual(flag);
    }
  });

  it('plays the same with and without the section, unlocked or not, until the gate is seen', () => {
    let compared = 0;
    for (let seed = 1; seed <= 40 && compared < 200; seed++) {
      if (createRun(config(), seed).floors[D1]?.section === undefined) continue;
      const runs = [config({ bonusSections: 'none' }), config(), unlocked()].map((c) => createRun(c, seed));
      if (runs.some((r) => gatesOf(r).length > 0)) continue;
      const [absent, ...present] = runs as [RunState, RunState, RunState];
      for (let i = 0; i < 60 && !runOver(absent); i++) {
        const expected = step(absent, []);
        const seen = present.map((r) => step(r, []));
        if (ofType(seen[0] as SimEvent[], 'gateSighted').length > 0) break;
        // Events carry the log's text, the sounds' cues and the AI trace.
        for (const events of seen) expect(events).toEqual(expected);
        for (const r of present) expect(snapshot(r).floor).toEqual(snapshot(absent).floor);
        expect(present[0]?.rng).toEqual(absent.rng);
        expect(present[0]?.nextEntityId).toBe(absent.nextEntityId);
        compared++;
      }
    }
    expect(compared).toBeGreaterThanOrEqual(200);
  });
});

describe('a locked gate', () => {
  let node: UpgradeNodeDef;
  beforeAll(() => {
    node = UPGRADES.register({ ...(UPGRADES.all()[0] as UpgradeNodeDef), id: 'upgrade.test_chart', name: 'Test Plans', requires: [], grants: [{ kind: 'unlock', id: TEST_SECTION_ID }] });
  });

  it('says which chart it needs for a bump or F, and costs no turn', () => {
    const { state, actor, dir } = atGate(config());
    const before = { turn: state.turn, energy: actor.actor.energy, width: floorOf(state).terrain.width };
    expect(bumpTarget({ state, actor }, dir)).toMatch(/sealed\. It needs Test Plans, sold by the /);
    for (const action of [{ id: 'bump', dir }, { id: 'interact' }, { id: 'openGate', dir }] as const) {
      const events = act(state, actor, action);
      expect(ofType(events, 'gateRefused')).toEqual([expect.objectContaining({ actor: actor.id, section: TEST_SECTION_ID, reason: expect.stringContaining(node.name) })]);
      expect(events.map((e) => e.type)).toEqual(['gateRefused']);
      expect({ turn: state.turn, energy: actor.actor.energy, width: floorOf(state).terrain.width }).toEqual(before);
      expect(actor.actor.queued).toBeUndefined();
    }
  });

  it('is left alone without the chart, and by a party whose stance passes it: no lone adventurer opens it', () => {
    // A party that goes in does so through a visit (ETH-376, `sectionVisit.test.ts`).
    for (const cfg of [config(), unlocked({ tactics: { ...buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' }).tactics, stance: 'tactic.delve' } })]) {
      const state = createRun(cfg, seedWith(cfg));
      const actor = member(state, 0);
      moveEntity(state, actor.id, D1, sectionOf(state).approach);
      step(state, []);
      const at = sectionOf(state);
      moveEntity(state, actor.id, D1, at.approach);
      expect(validateAction(state, actor, { id: 'openGate', dir: toward(at.approach, at.gate) })).toBe('Only an adventurer you control, or a party gathered to go in, opens gates');
      for (let i = 0; i < 300 && !runOver(state); i++) expect(ofType(step(state, []), 'gateOpened')).toEqual([]);
      expect(state.floors[D1]?.section?.stored).toBeDefined();
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('plays the same as an unlocked one on the same seed until it is opened', () => {
    const seed = seedWith(config());
    const locked = createRun(config(), seed);
    const held = createRun(unlocked(), seed);
    for (let i = 0; i < 200 && !runOver(locked); i++) {
      // A gate sighting reports chart ownership even before anyone opens it.
      const expected = step(locked, []).map((e) => e.type === 'gateSighted' && e.section === TEST_SECTION_ID ? { ...e, charted: true } : e);
      expect(step(held, [])).toEqual(expected);
    }
  });

  it('reads the charts when the run starts', () => {
    const owned: string[] = [];
    const cfg = config({ openSections: owned });
    const { state, actor, dir } = atGate(cfg);
    owned.push(TEST_SECTION_ID); // Bought mid-run.
    expect(ofType(act(state, actor, { id: 'bump', dir }), 'gateRefused')).toHaveLength(1);
  });

  it('keeps the section out of the turn limit and the surge', () => {
    const { state } = atGate(config());
    const width = floorOf(state).terrain.width;
    const cap = floorTurnCap(state, D1);
    const wall = sectionOf(state);
    surgeFloor(state, D1, wall.approach, 1, { min: 60, max: 60 });
    expect(Object.values(state.entities).every((e) => e.pos.x < width && (e.pos.x !== wall.gate.x || e.pos.y !== wall.gate.y || e.feature !== undefined))).toBe(true);
    const open = atGate(unlocked(), state.seed);
    act(open.state, open.actor, { id: 'bump', dir: open.dir });
    expect(floorTurnCap(open.state, D1)).toBeGreaterThan(cap);
  });
});

describe('opening a gate', () => {
  it.each([{ id: 'bump' }, { id: 'openGate' }, { id: 'interact' }] as const)('takes one turn by $id, joins the section and puts the memory right', ({ id }) => {
    const { state, actor, dir } = atGate(unlocked());
    const { gate } = sectionOf(state);
    const { width, height } = floorOf(state).terrain;
    const energy = actor.actor.energy;
    const events = act(state, actor, id === 'interact' ? { id } : { id, dir });
    const [opened] = ofType(events, 'gateOpened');
    expect(opened).toMatchObject({ actor: actor.id, section: TEST_SECTION_ID, pos: gate });
    expect(actor.actor.energy).toBe(energy - 100);
    expect(discoveriesOf(opened as SimEvent)).toEqual([{ id: TEST_GATE_ID, mark: 'used' }]);
    const grown = floorOf(state).terrain;
    expect(grown.width > width || grown.height > height).toBe(true);
    expect(sectionOf(state).stored).toBeUndefined();
    expect((state.memory[D1] as RunState['memory'][string]).terrain.cells[tileOf(state, gate)]).toBe(Terrain.Floor + 1);
    expect((state.memory[D1] as RunState['memory'][string]).features[tileOf(state, gate)]?.feature).toEqual({ kind: 'gate', section: TEST_SECTION_ID, open: true });
    expect(gatesOf(state)).toHaveLength(1);
    expect(checkInvariants(state)).toEqual([]);
    // It stays open: nothing closes it, and it is walked through.
    expect(ofType(act(state, actor, { id: 'bump', dir }), 'moved').filter((e) => e.actor === actor.id)).toHaveLength(1);
    expect(actor.pos).toEqual(gate);
    expect(ofType(act(state, actor, { id: 'bump', dir: { x: -dir.x, y: -dir.y } }), 'moved').filter((e) => e.actor === actor.id)).toHaveLength(1);
  });

  it('works diagonally, as a door does', () => {
    const found = (state: RunState): Pos | undefined => {
      const { gate } = sectionOf(state);
      const cells = floorOf(state).terrain;
      return DIRS_8.filter((d) => d.x !== 0 && d.y !== 0)
        .map((d) => ({ x: gate.x + d.x, y: gate.y + d.y }))
        .find((p) => cells.cells[p.y * cells.width + p.x] === Terrain.Floor && !Object.values(state.entities).some((e) => e.pos.x === p.x && e.pos.y === p.y));
    };
    const state = createRun(unlocked(), seedWith(unlocked(), undefined, (s) => found(s) !== undefined));
    const from = found(state) as Pos;
    const { actor } = control(state, 0, from);
    expect(ofType(act(state, actor, { id: 'bump', dir: toward(from, sectionOf(state).gate) }), 'gateOpened')).toHaveLength(1);
  });

  it('comes after an encounter in reach for F', () => {
    const { state, actor } = atGate(unlocked());
    const box = DIRS_4.map((d) => ({ x: actor.pos.x + d.x, y: actor.pos.y + d.y })).find(
      (p) => floorOf(state).terrain.cells[tileOf(state, p)] === Terrain.Floor && !Object.values(state.entities).some((e) => e.pos.x === p.x && e.pos.y === p.y),
    ) as Pos;
    addEntity(state, { def: FEATURE_CACHE.id, floor: D1, pos: box, feature: encounterPart(TEST_STRONGBOX_ID, 1) });
    const first = act(state, actor, { id: 'interact' });
    expect([ofType(first, 'encounterUsed').length, ofType(first, 'gateOpened').length]).toEqual([1, 0]);
    expect(ofType(act(state, actor, { id: 'interact' }), 'gateOpened')).toHaveLength(1);
  });

  it('opens after a reload between sighting and opening, and stays open after one', () => {
    const { state, actor, dir } = atGate(unlocked());
    let loaded = deserialize(serialize(state));
    expect(ofType(act(loaded, getEntity(loaded, actor.id) as ActorEntity, { id: 'bump', dir }), 'gateOpened')).toHaveLength(1);
    loaded = deserialize(serialize(loaded));
    expect(gatesOf(loaded).map((e) => e.feature)).toEqual([{ kind: 'gate', section: TEST_SECTION_ID, open: true }]);
    expect(checkInvariants(loaded)).toEqual([]);
  });

  it('pays its one reward once, however often the party comes back', () => {
    const { state, actor, dir } = atGate(unlocked({ monsters: false }));
    act(state, actor, { id: 'bump', dir });
    const box = Object.values(state.entities).find((e) => e.feature?.kind === 'encounter' && e.feature.encounter === TEST_STRONGBOX_ID) as Entity;
    const beside = { x: box.pos.x - 1, y: box.pos.y };
    moveEntity(state, actor.id, D1, beside);
    const gold = state.domains.items.gold;
    expect(ofType(act(state, actor, { id: 'interact' }), 'encounterGranted')).toHaveLength(1);
    // Away and back, by way of a save.
    moveEntity(state, actor.id, D1, sectionOf(state).approach);
    const loaded = deserialize(serialize(state));
    const again = getEntity(loaded, actor.id) as ActorEntity;
    ensureFloor(loaded, D1);
    moveEntity(loaded, again.id, D1, beside);
    expect(ofType(act(loaded, again, { id: 'interact' }), 'encounterGranted')).toEqual([]);
    expect(loaded.domains.items.gold).toBeLessThanOrEqual(gold + 25);
    expect(gatesOf(loaded)).toHaveLength(1);
  });

  it('lets the surge spawn inside, on ground the party can reach', () => {
    const { state, actor, dir } = atGate(unlocked({ monsters: false }));
    act(state, actor, { id: 'bump', dir });
    const inside = openedSectionTest(floorOf(state)) as (x: number, y: number) => boolean;
    for (let i = 0; i < 40 && !Object.values(state.entities).some((e) => e.monster !== undefined && inside(e.pos.x, e.pos.y)); i++) {
      surgeFloor(state, D1, sectionOf(state).approach, i + 1, { min: 60, max: 60 });
    }
    expect(Object.values(state.entities).some((e) => e.monster !== undefined && inside(e.pos.x, e.pos.y))).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it.each(['right', 'below'] as const)('joins a section on the %s from inside the action, keeping what the party remembers', (side) => {
    // Play first, so there are features and items remembered to carry over.
    const remembered = (s: RunState) => {
      for (let i = 0; i < 120 && !runOver(s); i++) step(s, []);
      return !runOver(s) && s.floors[D1] !== undefined && Object.keys(s.domains.items.known[D1] ?? {}).length > 0;
    };
    const cfg = unlocked();
    const seed = seedWith(cfg, side, remembered);
    const state = createRun(cfg, seed);
    remembered(state);
    const at = sectionOf(state);
    const { actor } = control(state, 0, at.approach);
    const before = snapshot(state);
    const events = act(state, actor, { id: 'bump', dir: toward(at.approach, at.gate) });
    expect(ofType(events, 'gateOpened')).toHaveLength(1);
    expect(ofType(events, 'actionFailed')).toEqual([]);
    const after = snapshot(state);
    expect(side === 'right' ? after.floor.width > before.floor.width : after.floor.height > before.floor.height).toBe(true);
    const others = (view: typeof after) => view.floor.features.filter((f) => f.def !== TEST_GATE_ID);
    for (const f of others(before)) expect(others(after)).toContainEqual(f);
    const lying = (view: typeof after) => view.domains.items.floor.map((it) => `${it.def} ${it.pos.x},${it.pos.y}`);
    expect(lying(after)).toEqual(expect.arrayContaining(lying(before)));
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('the AI and an opened section', () => {
  it('never explores it or runs errands there; an adventurer released inside walks out', () => {
    for (let n = 0, seed = 1; n < 3; seed++) {
      // A stance that never goes in, so the bar holds for the whole run.
      const open = unlocked({ monsters: false });
      const cfg = { ...open, tactics: { ...open.tactics, stance: 'tactic.delve' } };
      if (createRun(cfg, seed).floors[D1]?.section === undefined) continue;
      n++;
      const { state, actor, dir } = atGate(cfg, seed);
      expect(ofType(act(state, actor, { id: 'bump', dir }), 'gateOpened')).toHaveLength(1);
      const { entrance } = sectionOf(state);
      // Things worth having inside, seen by the party: none may draw anyone in.
      const spot = { x: entrance.x + 1, y: entrance.y };
      placeItem(state, D1, spot, { def: 'item.gold', qty: 50 });
      moveEntity(state, actor.id, D1, entrance);
      step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'wait' } }]);
      const inside = within(state);
      step(state, [{ type: 'release', actor: actor.id }]);

      let out = !inside(actor.pos.x, actor.pos.y);
      const strayed: string[] = [];
      for (let i = 0; i < 600 && !runOver(state); i++) {
        step(state, []);
        for (const id of state.party) {
          const e = state.entities[id];
          if (e === undefined || e.floor !== D1) continue;
          const within = inside(e.pos.x, e.pos.y);
          if (id === actor.id && !within) out = true;
          if (within && (id !== actor.id || out)) strayed.push(`seed ${seed} turn ${state.turn}: ${id} at ${e.pos.x},${e.pos.y}`);
        }
      }
      expect(out).toBe(true);
      expect(strayed).toEqual([]);
      expect(Object.values(state.entities).some((e) => e.pos.x === spot.x && e.pos.y === spot.y && e.item !== undefined)).toBe(true);
      expect(Object.values(state.entities).some((e) => e.feature?.kind === 'encounter' && e.feature.encounter === TEST_STRONGBOX_ID && e.feature.used === 0)).toBe(true);
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('still fetches a contract item left inside, then walks out without exploring', () => {
    const { state, actor, dir } = atGate(unlocked({ monsters: false }));
    const relic = Object.values(state.entities).find((e) => e.item?.def === RELIC) as Entity;
    const item = relic.item as NonNullable<Entity['item']>;
    removeEntity(state, relic.id);
    act(state, actor, { id: 'bump', dir });
    const { entrance, approach } = sectionOf(state);
    placeItem(state, D1, { x: entrance.x + 2, y: entrance.y }, item);
    // Someone sees it, comes back out and is let go.
    moveEntity(state, actor.id, D1, entrance);
    act(state, actor, { id: 'wait' });
    moveEntity(state, actor.id, D1, approach);
    step(state, [{ type: 'release', actor: actor.id }]);

    const inside = within(state);
    let carrier: EntityId | null = null;
    let out = false;
    const events: SimEvent[] = [];
    const back: string[] = [];
    for (let i = 0; i < 1200 && !runOver(state); i++) {
      events.push(...step(state, []));
      carrier ??= ofType(events, 'pickedUp').find((e) => e.item === RELIC)?.actor ?? null;
      if (carrier === null) continue;
      const within = state.party.map((id) => getEntity(state, id)).filter((e) => e.floor === D1 && inside(e.pos.x, e.pos.y));
      if (!within.some((e) => e.id === carrier)) out = true;
      if (out) back.push(...within.map((e) => `turn ${state.turn}: ${e.id} at ${e.pos.x},${e.pos.y}`));
    }
    expect(ofType(events, 'ruleFired').some((e) => e.action === 'act.recover_contract_item')).toBe(true);
    expect(carrier).not.toBeNull();
    expect(out).toBe(true);
    expect(back).toEqual([]);
    expect(ofType(events, 'runEnded').map((e) => e.outcome)).toEqual(['victory']);
  });

  it('leaves ordinary items a party member left inside, without stalling', () => {
    for (let n = 0, seed = 1; n < 3; seed++) {
      const cfg = unlocked({ monsters: false });
      if (createRun(cfg, seed).floors[D1]?.section === undefined) continue;
      n++;
      const { state, actor, dir } = atGate(cfg, seed);
      act(state, actor, { id: 'bump', dir });
      const { entrance, approach } = sectionOf(state);
      const spot = { x: entrance.x + 2, y: entrance.y };
      // What the player dropped there; a fallen member drops nothing.
      for (const def of ['item.mending_draught', 'item.round_shield']) placeItem(state, D1, spot, { def, qty: 1 });
      moveEntity(state, actor.id, D1, entrance);
      act(state, actor, { id: 'wait' });
      moveEntity(state, actor.id, D1, approach);
      step(state, [{ type: 'release', actor: actor.id }]);
      const events: SimEvent[] = [];
      for (let i = 0; i < 3000 && !runOver(state); i++) events.push(...step(state, []));
      expect(ofType(events, 'runEnded').map((e) => e.outcome), `seed ${seed}`).toEqual(['victory']);
      expect(ofType(events, 'stuck'), `seed ${seed}`).toEqual([]);
      expect(Object.values(state.entities).filter((e) => e.item !== undefined && e.pos.x === spot.x && e.pos.y === spot.y)).toHaveLength(2);
    }
  });

  it('leaves it out of the explored share it heads down on', () => {
    const { state, actor, dir } = atGate(unlocked({ monsters: false }));
    const before = explored(state, D1).total;
    act(state, actor, { id: 'bump', dir });
    expect(explored(state, D1).total).toBeGreaterThan(before);
    expect(explored(state, D1, openedSectionTest(floorOf(state)) ?? undefined).total).toBe(before);
  });

  it('still fights what comes out, and the way out stays open', () => {
    const { state, actor, dir } = atGate(unlocked({ monsters: false }));
    act(state, actor, { id: 'bump', dir });
    const { entrance } = sectionOf(state);
    moveEntity(state, actor.id, D1, entrance);
    const rat = spawnMonster(state, 'monster.gloam_rat', D1, { x: entrance.x + 1, y: entrance.y }).id;
    const events = step(state, [{ type: 'release', actor: actor.id }]);
    const inside = within(state);
    const out = (): boolean => !inside(actor.pos.x, actor.pos.y);
    for (let i = 0; i < 600 && !runOver(state) && !(state.entities[rat] === undefined && out()); i++) events.push(...step(state, []));
    expect(ofType(events, 'attacked').some((e) => e.target === rat)).toBe(true);
    expect(ofType(events, 'killed').map((e) => e.victim)).toContain(rat);
    expect(out()).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('leaving the floor by the stairs and coming back', () => {
  it.each([{ opened: false }, { opened: true }])('keeps the gate and its section as they were (opened: $opened)', ({ opened }) => {
    const cfg = unlocked({ depth: 2, monsters: false });
    const { state, actor, dir } = atGate(cfg);
    if (opened) act(state, actor, { id: 'bump', dir });
    const gates = gatesOf(state).map((e) => [e.id, e.pos, e.feature]);
    const terrain = structuredClone(floorOf(state).terrain);
    const down = Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'stairs' && e.feature.dir === 'down') as Entity;
    moveEntity(state, actor.id, D1, down.pos);
    const events = act(state, actor, { id: 'stairs', dir: 'down' });
    expect(actor.floor).toBe(floorIdAt(2));
    events.push(...act(state, actor, { id: 'stairs', dir: 'up' }));
    expect(actor.floor).toBe(D1);

    moveEntity(state, actor.id, D1, sectionOf(state).approach);
    events.push(...act(state, actor, { id: 'wait' }));
    expect(ofType(events, 'gateSighted')).toEqual([]);
    expect(gatesOf(state).map((e) => [e.id, e.pos, e.feature])).toEqual(gates);
    expect(floorOf(state).terrain).toEqual(terrain);
    expect(sectionOf(state).stored === undefined).toBe(opened);
    expect(checkInvariants(state)).toEqual([]);
    const next = act(state, actor, { id: 'bump', dir });
    expect(ofType(next, 'gateOpened')).toHaveLength(opened ? 0 : 1);
    if (opened) expect(actor.pos).toEqual(sectionOf(state).gate);
  });
});

describe('a version 61 save', () => {
  it('loads and makes the gate the next time its tile is in view', () => {
    const state = createRun(config(), seedWith(config(), undefined, (s) => gatesOf(s).length === 0));
    const old = JSON.parse(serialize(state)) as { version: number };
    old.version = 61;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(ofType(control(loaded, 0, sectionOf(loaded).approach).events, 'gateSighted')).toHaveLength(1);
    expect(checkInvariants(loaded)).toEqual([]);
  });
});
