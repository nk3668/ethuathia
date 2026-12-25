// @vitest-environment jsdom
/**
 * Giving a route order from the screen (ETH-418): the click or Enter on a fork's staircase, the strip over the map,
 * and the mark on the ordered one.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STRATA } from '../../src/content';
import { moveEntity, snapshot, step } from '../../src/sim';
import type { Command, RunConfig, RunState } from '../../src/sim';
import { CONTROL_GROUPS } from '../../src/ui/input/keymap';
import type { TargetingState } from '../../src/ui/input/targeting';
import { fitView, tileRect } from '../../src/ui/map';
import { buildScene, cellOverlay, describeTile, Overlay } from '../../src/ui/map/scene';
import { MapArea } from '../../src/ui/shell/MapArea';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { ALTERNATE_STAIRS, handBuilt, hero, MIDDLE, possess, start, takeStairs, USUAL_STAIRS, WARREN } from '../sim/forkSetup';

const TYPES: [string, string] = ['route.quiet', 'route.laden'];
const HIDDEN_FORK = ['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'];
const WIDTH = 600;
const HEIGHT = 400;
const USUAL = `${STRATA.get(MIDDLE).name} · Quiet Way`;
const ALTERNATE = `${STRATA.get(WARREN).name} · Laden Way`;

/** `moveTo` calls the map made, to find the mark's strokes. */
let moves: [number, number][] = [];
/** Commands sent and not yet applied. */
let sent: Command[] = [];
let state: RunState;
const realSend = useSimStore.getState().send;

beforeEach(() => {
  moves = [];
  sent = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) =>
      key in target
        ? target[key]
        : (...args: unknown[]) => {
            if (key === 'moveTo') moves.push(args as [number, number]);
          },
    set: (target, key: string, value) => {
      target[key] = value;
      return true;
    },
  });
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, get: () => WIDTH });
  Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, get: () => HEIGHT });
  localStorage.clear();
  useSimStore.getState().reset();
  useSimStore.setState({ send: (command) => void sent.push(command) });
  useUiStore.setState({ selected: null, targeting: null, palette: null, helpOpen: false, mapCamera: 'fit' });
});
afterEach(() => {
  cleanup();
  useSimStore.setState({ send: realSend });
  localStorage.clear();
});

const show = () => act(() => useSimStore.getState().receiveSnapshot(snapshot(state)));
/** Applies what was sent, as the next step would, and shows the result. */
function flush(): void {
  step(state, sent.splice(0));
  show();
}
function open(extra: Partial<RunConfig> = {}): void {
  state = start(handBuilt({ forkRouteTypes: TYPES, ...extra }));
  show();
  render(<MapArea />);
}

const canvas = () => screen.getByRole('application', { name: /Dungeon map/ });
const view = () => fitView(snapshot(state).floor, { width: WIDTH, height: HEIGHT }, 0.6);
function point(pos: { x: number; y: number }) {
  const r = tileRect(view(), pos);
  return { clientX: r.x + r.w / 2, clientY: r.y + r.h / 2 };
}
const click = (pos: { x: number; y: number }, detail = 1) => fireEvent.click(canvas(), { ...point(pos), detail });
const strip = () => screen.queryByRole('region', { name: 'Route at the fork' });
const button = (name: string) => within(strip() as HTMLElement).getByRole('button', { name });
const ordered = (route: 'usual' | 'alternate' | null) => ({ type: 'orderRoute', floor: 'd1', route });

describe('a click on a fork’s staircase', () => {
  it('orders the party down it, a second takes the order back, and another staircase replaces it', () => {
    open();
    click(ALTERNATE_STAIRS);
    expect(sent).toEqual([ordered('alternate')]);
    flush();
    click(ALTERNATE_STAIRS);
    expect(sent).toEqual([ordered(null)]);
    sent = [];
    click(USUAL_STAIRS);
    expect(sent).toEqual([ordered('usual')]);
  });

  it('takes the order back on two slow, separate clicks', () => {
    open();
    click(ALTERNATE_STAIRS, 1);
    flush();
    click(ALTERNATE_STAIRS, 1);
    flush();
    expect(state.dungeon).not.toHaveProperty('routeOrders');
    expect(button(ALTERNATE).getAttribute('aria-pressed')).toBe('false');
  });

  it('counts once on a double-click', () => {
    open();
    click(ALTERNATE_STAIRS, 1);
    flush();
    click(ALTERNATE_STAIRS, 2);
    fireEvent.doubleClick(canvas(), { ...point(ALTERNATE_STAIRS), detail: 2 });
    expect(sent).toEqual([]);
    expect(state.dungeon.routeOrders).toEqual({ d1: 'alternate' });
  });

  it('goes to an adventurer standing on the stairs instead', () => {
    open();
    moveEntity(state, hero(state, 0).id, 'd1', ALTERNATE_STAIRS);
    show();
    click(ALTERNATE_STAIRS);
    expect(useUiStore.getState().selected).toBe(state.party[0]);
    expect(sent).toEqual([]);
    // The strip is not blocked by them.
    fireEvent.click(button(ALTERNATE));
    expect(sent).toEqual([ordered('alternate')]);
  });

  it('still orders while an adventurer is possessed, and confirms the target while aiming instead', () => {
    open();
    possess(state, 0);
    show();
    click(ALTERNATE_STAIRS);
    expect(sent).toEqual([ordered('alternate')]);
    sent = [];
    act(() => useUiStore.setState({ targeting: { actor: state.party[0], floor: 'd1', source: { kind: 'cast', abilityId: 'ability.none' }, mode: 'tile', range: 1, radius: 0, cursor: { x: 1, y: 1 } } as unknown as TargetingState }));
    click(USUAL_STAIRS);
    expect(sent.filter((c) => c.type === 'orderRoute')).toEqual([]);
  });

  it('does nothing while the sign is unread', () => {
    open({ floorTexts: [HIDDEN_FORK, ...(handBuilt().floorTexts ?? []).slice(1)] });
    click(USUAL_STAIRS);
    expect(sent).toEqual([]);
    expect(strip()).toBeNull();
  });
});

describe('the keyboard', () => {
  it('orders with Enter on the inspect cursor, once however long the key is held', () => {
    open();
    fireEvent.pointerMove(canvas(), point(ALTERNATE_STAIRS));
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    expect(sent).toEqual([ordered('alternate')]);
    flush();
    fireEvent.keyDown(canvas(), { key: 'Enter', repeat: true });
    expect(sent).toEqual([]);
    fireEvent.keyDown(canvas(), { key: 'Enter' });
    expect(sent).toEqual([ordered(null)]);
  });

  it('reaches the strip’s buttons, which work while someone is possessed', async () => {
    open();
    possess(state, 0);
    show();
    expect(screen.getByRole('region', { name: 'Possessed actions' })).toBeTruthy();
    act(() => button(ALTERNATE).focus());
    await userEvent.keyboard('{Enter}');
    expect(sent).toEqual([ordered('alternate')]);
  });

  it('is in the help and the map’s name', () => {
    open();
    expect(CONTROL_GROUPS.flatMap((g) => g.entries).some((e) => /Enter/.test(e.keys) && /fork’s staircase/.test(e.label))).toBe(true);
    expect(canvas().getAttribute('aria-label')).toMatch(/fork’s staircase/);
  });
});

describe('the strip', () => {
  it('has a button for each staircase with its sign, and shows the ordered one as pressed with a check', async () => {
    open();
    expect(button(USUAL).getAttribute('aria-pressed')).toBe('false');
    expect(button(ALTERNATE).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button(ALTERNATE));
    flush();
    expect(button(ALTERNATE).getAttribute('aria-pressed')).toBe('true');
    expect(button(ALTERNATE).textContent).toBe(`✓ ${ALTERNATE}`);
    expect(button(USUAL).textContent).toBe(USUAL);
    act(() => button(ALTERNATE).focus());
    const tip = (await screen.findByRole('tooltip')).textContent;
    for (const line of [`Stairs down: ${STRATA.get(WARREN).name}`, 'Laden Way', 'Risk: A quarter more monsters', 'collapses the stairs']) expect(tip).toContain(line);
  });

  it('goes once the party heads out, with the mark and every promise of a pending order', () => {
    open();
    fireEvent.click(button(ALTERNATE));
    flush();
    step(state, [{ type: 'retreat' }]);
    show();
    expect(state.dungeon.routeOrders).toEqual({ d1: 'alternate' });
    expect(strip()).toBeNull();
    expect(snapshot(state).floor.features.filter((f) => f.ordered)).toEqual([]);
    expect(describeTile(snapshot(state), ALTERNATE_STAIRS)?.things.join(' ')).not.toContain('Your order');
    click(ALTERNATE_STAIRS);
    expect(sent).toEqual([]);
  });

  it('goes once the route is settled', () => {
    open();
    const lead = possess(state, 0);
    possess(state, 1);
    moveEntity(state, lead.id, 'd1', USUAL_STAIRS);
    takeStairs(state, hero(state, 1), 'down');
    moveEntity(state, hero(state, 1).id, 'd1', USUAL_STAIRS);
    takeStairs(state, hero(state, 1), 'down');
    expect(state.dungeon.routes).toBeDefined();
    act(() => useSimStore.getState().receiveSnapshot(snapshot(state, { floor: 'd1' })));
    expect(strip()).toBeNull();
  });
});

describe('the mark on the ordered staircase', () => {
  const overlayAt = (pos: { x: number; y: number }) => {
    const scene = buildScene(snapshot(state), { selected: null, hover: null }, { intern: () => 1, id: () => '' } as never);
    return cellOverlay(scene.codes[pos.y * scene.width + pos.x] as number) & Overlay.Ordered;
  };

  it('is drawn as a check in the tile’s corner and named in its tooltip', () => {
    open();
    const r = tileRect(view(), ALTERNATE_STAIRS);
    const drawn = () => moves.some(([x, y]) => Math.abs(x - (r.x + r.w * 0.52)) < 0.01 && Math.abs(y - (r.y + r.h * 0.18)) < 0.01);
    const note = 'Your order: the party will take these stairs';
    expect(drawn()).toBe(false);
    expect(describeTile(snapshot(state), ALTERNATE_STAIRS)?.things).not.toContain(note);
    fireEvent.click(button(ALTERNATE));
    flush();
    expect([overlayAt(ALTERNATE_STAIRS), overlayAt(USUAL_STAIRS)]).toEqual([Overlay.Ordered, 0]);
    expect(describeTile(snapshot(state), ALTERNATE_STAIRS)?.things).toContain(note);
    expect(describeTile(snapshot(state), USUAL_STAIRS)?.things).not.toContain(note);
  });
});
