/** Gates in the UI (ETH-303): log lines, look and hover text, and the map across the floor growing. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { UPGRADES } from '../../src/content';
import type { UpgradeNodeDef } from '../../src/content';
import { createRun, getEntity, moveEntity, snapshot, step } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent, Snapshot } from '../../src/sim';
import { reachableTiles } from '../../src/ui/input/targetSight';
import { CONTROL_GROUPS } from '../../src/ui/input/keymap';
import { featureGlyphId } from '../../src/ui/map';
import { followView } from '../../src/ui/map/camera';
import { buildScene, changedTiles, describeTile, GlyphTable } from '../../src/ui/map/scene';
import { describe as describeEvent, logLines, partsText } from '../../src/ui/shell/text';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { registerTestSection, TEST_GATE_ID, TEST_SECTION_ID } from '../../tools/testSection';
import { hideShippedSections } from '../onlyTestSections';

beforeAll(() => {
  hideShippedSections();
  registerTestSection();
});

const nameOf = () => 'Mira';
const line = (e: SimEvent) => partsText(describeEvent(e, nameOf).parts ?? []) || describeEvent(e, nameOf).text;
const NEEDS = 'It needs a chart the guild doesn’t have.';

/** A member possessed beside the gate of a one-floor run, and the events of getting there. */
function atGate(openSections: string[]) {
  for (let seed = 1; ; seed++) {
    const state: RunState = createRun({ ...buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' }), depth: 1, openSections }, seed);
    const section = state.floors.d1?.section;
    if (section === undefined) continue;
    const actor = getEntity(state, state.party[0] as number) as ActorEntity;
    moveEntity(state, actor.id, 'd1', section.approach);
    const events = step(state, [{ type: 'possess', actor: actor.id }]);
    const dir = { x: section.gate.x - section.approach.x, y: section.gate.y - section.approach.y };
    const open = () => step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'bump', dir } }]);
    return { state, actor, section, events, open };
  }
}

const hover = (snap: Snapshot, x: number, y: number) => describeTile(snap, { x, y })?.things ?? [];

describe('a sealed gate', () => {
  it('is logged, drawn and explained with the chart it needs', () => {
    const { state, section, events, open } = atGate([]);
    const sighted = events.find((e) => e.type === 'gateSighted') as SimEvent;
    expect(line(sighted)).toBe(`Mira finds the test gate, sealed, on the way to the Test Hall. ${NEEDS}`);
    expect(line(open()[0] as SimEvent)).toBe(`Mira can’t open it. The test gate is sealed. ${NEEDS}`);
    const snap = snapshot(state);
    const feature = snap.floor.features.find((f) => f.def === TEST_GATE_ID);
    expect(feature && featureGlyphId(feature)).toBe(`${TEST_GATE_ID}.sealed`);
    expect(hover(snap, section.gate.x, section.gate.y)).toContain(`Test gate (sealed): the way to the Test Hall. ${NEEDS}`);
  });

  it('is logged as one the guild can open when the run holds its chart', () => {
    const { events } = atGate([TEST_SECTION_ID]);
    const sighted = events.find((e) => e.type === 'gateSighted') as SimEvent;
    expect(line(sighted)).toBe('Mira finds the test gate, sealed, on the way to the Test Hall. The guild has its chart, so it can be opened.');
  });

  it('names the chart in that line when a node sells it', () => {
    const { events } = atGate([TEST_SECTION_ID]);
    const sighted = events.find((e) => e.type === 'gateSighted') as SimEvent;
    const node = { ...(UPGRADES.all()[0] as UpgradeNodeDef), id: 'upgrade.test_chart_line', name: 'Test Plans', requires: [], grants: [{ kind: 'unlock' as const, id: TEST_SECTION_ID }] };
    const all = vi.spyOn(UPGRADES, 'all').mockReturnValue([node]);
    try {
      expect(line(sighted)).toContain('The guild has its chart, the Test Plans, so it can be opened.');
    } finally {
      all.mockRestore();
    }
  });

  it('says how to open it once the guild has the chart', () => {
    const { state, section } = atGate([TEST_SECTION_ID]);
    expect(hover(snapshot(state), section.gate.x, section.gate.y).join()).toContain(
      'The guild has its chart: the party opens it by itself when its stance goes in. A controlled adventurer opens it by walking into it or pressing F beside it.',
    );
  });

  it('is named in the F help', () => {
    expect(JSON.stringify(CONTROL_GROUPS)).toMatch(/open the gate beside you/);
  });
});

describe('the map as a gate opens', () => {
  it('redraws everything, keeps positions and lets the camera and a targeting cursor carry on', () => {
    const { state, actor, section, open } = atGate([TEST_SECTION_ID]);
    const glyphs = new GlyphTable();
    const options = { selected: null, hover: section.gate };
    const before = snapshot(state);
    const scene = buildScene(before, options, glyphs);
    const viewport = { width: 320, height: 200 };
    const camera = followView(before.floor, viewport, 20, 0.6, section.approach, null);
    const opened = open().find((e) => e.type === 'gateOpened') as SimEvent;
    expect(line(opened)).toBe('Mira opens the test gate. The way to the Test Hall is open.');

    const after = snapshot(state);
    expect(changedTiles(scene, buildScene(after, options, glyphs))).toBeNull();
    // The floor only grows right or down, so the camera need not move.
    expect(followView(after.floor, viewport, 20, 0.6, section.approach, camera)).toEqual(camera);
    expect(hover(after, section.gate.x, section.gate.y)).toContain('Test gate (open): the way to the Test Hall');
    const targeting = { actor: actor.id, floor: 'd1', source: { kind: 'cast' as const, abilityId: 'x' }, mode: 'tile' as const, range: 3, radius: 0, cursor: section.gate };
    const tiles = reachableTiles(after, targeting);
    expect(tiles).toContainEqual(section.gate);
    for (const t of tiles) expect(Math.max(Math.abs(t.x - actor.pos.x), Math.abs(t.y - actor.pos.y))).toBeLessThanOrEqual(3);
  });
});

describe('a held key on a locked gate', () => {
  it('logs one counted line, and the reason again after anything else', () => {
    const { state, actor, section, open } = atGate([]);
    const events = [...open(), ...open(), ...open()];
    const act = (action: { id: 'wait' } | { id: 'bump'; dir: { x: number; y: number } }) =>
      step(state, [{ type: 'playerAction', actor: actor.id, action }]);
    const log = (list: SimEvent[]) =>
      logLines(list.map((event, seq) => ({ seq, event })), nameOf)
        .filter((l) => l.text.includes('can’t open it'))
        .map((l) => l.repeat?.count ?? 1);
    expect(log(events)).toEqual([3]);

    // A wait is quiet in the log and a step may be too: either still ends the count.
    const back = { x: section.approach.x - section.gate.x, y: section.approach.y - section.gate.y };
    expect(log([...events, ...act({ id: 'wait' }), ...open()])).toEqual([3, 1]);
    const away = act({ id: 'bump', dir: back });
    const again = act({ id: 'bump', dir: { x: -back.x, y: -back.y } });
    expect(log([...events, ...away, ...again, ...open()])).toEqual([3, 1]);
  });
});
