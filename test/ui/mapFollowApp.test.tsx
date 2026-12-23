// @vitest-environment jsdom
/**
 * The map follows the party across floors (ETH-381), from the app down to the sim's own snapshot:
 * a host that holds a real run, which the tests change by hand (stairs, deaths).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRun, ensureFloor, moveEntity, snapshot } from '../../src/sim';
import type { Command, EntityId, RunState, SimHost, Snapshot, Speed, ViewOptions } from '../../src/sim';
import { App } from '../../src/ui/App';
import { useFollowStore } from '../../src/ui/stores/followStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { followTarget } from '../../src/ui/map/camera';

const PARTY = ['Mira', 'Oren', 'Tamsin'].map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));
const FLOORS = [
  ['#########', '#@@@...>#', '#########'],
  ['#########', '#<......#', '#########'],
];

class HandHost implements SimHost {
  state!: RunState;
  views: ViewOptions[] = [];
  private view: ViewOptions = {};
  commands: Command[] = [];
  /** Set to answer `setView` only at the next `answer()`, as a worker does. */
  defer = false;
  private pending: ViewOptions | null = null;
  private listeners: ((s: Snapshot) => void)[] = [];
  private seeds = 0;

  start(): void {
    this.state = createRun({ party: PARTY, depth: 2, floorTexts: FLOORS }, ++this.seeds);
    ensureFloor(this.state, 'd2');
    this.publish();
  }
  setView(view: ViewOptions): void {
    this.views.push(view);
    if (this.defer) {
      this.pending = view;
      return;
    }
    this.view = view;
    if (this.state !== undefined) this.publish();
  }
  answer(): void {
    this.view = this.pending ?? this.view;
    this.pending = null;
    this.publish();
  }
  publish(): void {
    const snap = snapshot(this.state, this.view);
    for (const listener of this.listeners) listener(snap);
  }
  onSnapshot(listener: (s: Snapshot) => void) {
    this.listeners.push(listener);
    return () => void (this.listeners = this.listeners.filter((l) => l !== listener));
  }
  send = (command: Command) => void this.commands.push(command);
  setSpeed = (_speed: Speed) => undefined;
  disposed = false;
  onEvents = () => () => undefined;
  onError = () => () => undefined;
  onRunEnded = () => () => undefined;
  dispose(): void {
    this.disposed = true;
  }
}

let host: HandHost;

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  localStorage.clear();
  useSimStore.getState().reset();
  useSimStore.getState().setSpeed(1);
  useUiStore.setState({ selected: null, mapCamera: 'follow', mapFocus: null, targeting: null });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  delete (window as Partial<Window>).matchMedia;
});

let unmount: () => void;

function boot(): [EntityId, EntityId, EntityId] {
  ({ unmount } = render(<App createHost={() => (host = new HandHost())} seed={1} />));
  fireEvent.click(screen.getByRole('button', { name: 'Descend' }));
  return host.state.party as [EntityId, EntityId, EntityId];
}

const shown = () => useSimStore.getState().snapshot?.floor.id;
const selected = () => useUiStore.getState().selected;
const select = (id: EntityId | null) => act(() => useUiStore.getState().select(id));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const change = (fn: () => void) =>
  act(() => {
    fn();
    host.publish();
  });
const descend = (...ids: EntityId[]) =>
  change(() => {
    ids.forEach((id, i) => moveEntity(host.state, id, 'd2', { x: 1 + i, y: 1 }));
    // What taking the stairs would record; the floor tags number the floors reached.
    host.state.domains.floors.deepest = 2;
  });
const kill = (...ids: EntityId[]) =>
  change(() => {
    for (const id of ids) {
      const actor = host.state.entities[id]?.actor;
      if (actor !== undefined) actor.hp = 0;
    }
  });

describe('the map follows the party', () => {
  it('moves on when the selected adventurer dies and the others take the stairs', () => {
    const [mira, oren, tamsin] = boot();
    select(mira);
    kill(mira);
    descend(oren, tamsin);
    expect(shown()).toBe('d1');
    wait(2100);
    expect(shown()).toBe('d2');
    expect(selected()).toBeNull();
  });

  it('goes with another member who takes the stairs first, with nobody selected', () => {
    const [, oren] = boot();
    descend(oren);
    expect(shown()).toBe('d2');
  });

  it('stays with the selected adventurer when another takes the stairs', () => {
    const [mira, oren] = boot();
    select(mira);
    descend(oren);
    expect(shown()).toBe('d1');
  });
});

const chip = () => screen.getByRole('button', { name: /(Following|Showing|fell)\b.*Floor/ });
const party = () => within(screen.getByRole('region', { name: 'Party' }));
const followed = () => useFollowStore.getState().followed;

/** The camera scrolls to the adventurer whose floor the map shows. */
const agree = () => {
  const snap = useSimStore.getState().snapshot;
  expect(snap && followTarget(snap, followed())?.id).toBe(followed());
};

describe('the camera and the view', () => {
  it('answer with the same adventurer through a death, and keep a highlight the player is looking at', () => {
    const [mira, oren, tamsin] = boot();
    select(mira);
    agree();
    kill(mira);
    descend(oren, tamsin);
    agree();
    const focus = { floor: 'd1', pos: { x: 1, y: 1 } };
    act(() => useUiStore.getState().focusMap(focus));
    wait(2100);
    agree();
    expect(selected()).toBeNull();
    expect(useUiStore.getState().mapFocus).toEqual(focus);
  });
});

describe('with a host that answers later', () => {
  it('waits on the old floor without jumping or asking again', () => {
    const [mira, oren] = boot();
    host.defer = true;
    const views = host.views.length;
    descend(oren);
    // Followed has moved on; the snapshot, and any more of the old view, are still of the first floor.
    const stale = () => {
      const snap = useSimStore.getState().snapshot;
      expect(followed()).toBe(oren);
      expect(snap?.floor.id).toBe('d1');
      // Nowhere to scroll, so the camera stays put rather than jumping to whoever is left.
      expect(snap && followTarget(snap, followed())).toBeNull();
      expect(chip().textContent).toBe('Following 2 Oren · Floor 2');
      expect(host.views.slice(views)).toEqual([{ follow: oren }]);
    };
    stale();
    change(() => 0);
    stale();
    act(() => host.answer());
    expect(shown()).toBe('d2');
    expect(followed()).not.toBe(mira);
    agree();
    expect(host.views.slice(views)).toEqual([{ follow: oren }]);
  });
});

describe('while the map is paused or between runs', () => {
  it('freezes the hold while paused', () => {
    const [mira, oren, tamsin] = boot();
    kill(mira);
    descend(oren, tamsin);
    wait(500);
    act(() => useSimStore.getState().setSpeed(0));
    wait(60_000);
    expect(followed()).toBe(mira);
    expect(shown()).toBe('d1');
    act(() => useSimStore.getState().setSpeed(1));
    wait(1400);
    expect(followed()).toBe(mira);
    wait(200);
    expect(followed()).toBe(oren);
    expect(shown()).toBe('d2');
  });

  it('keeps counting through new snapshots', () => {
    const [mira, oren, tamsin] = boot();
    kill(mira);
    descend(oren, tamsin);
    for (let i = 0; i < 3; i++) {
      wait(500);
      change(() => 0);
    }
    wait(499);
    change(() => 0);
    expect(followed()).toBe(mira);
    expect(shown()).toBe('d1');
    wait(1);
    expect(followed()).toBe(oren);
    expect(shown()).toBe('d2');
  });

  it('takes a selection during the hold at once, and keeps to it', () => {
    const [mira, , tamsin] = boot();
    select(mira);
    kill(mira);
    wait(1000);
    descend(tamsin);
    select(tamsin);
    expect(shown()).toBe('d2');
    wait(5000);
    expect(selected()).toBe(tamsin);
    expect(followed()).toBe(tamsin);
  });

  it('starts a new run with nobody selected', () => {
    const [mira, oren] = boot();
    select(oren);
    descend(oren);
    act(() => useRunStore.getState().startNext());
    expect(selected()).toBeNull();
    expect(followed()).toBe(mira);
    expect(shown()).toBe('d1');
  });

  it('leaves no timer behind when unmounted during a hold', () => {
    const [mira] = boot();
    const idle = vi.getTimerCount();
    kill(mira);
    expect(vi.getTimerCount()).toBe(idle + 1);
    unmount();
    expect(host.disposed).toBe(true);
    const views = host.views.length;
    wait(10_000);
    expect(host.views.length).toBe(views);
    expect(followed()).toBeNull();
  });

  it('tells the host only when the followed adventurer changes', () => {
    const [mira, oren] = boot();
    const views = host.views.length;
    change(() => 0);
    change(() => 0);
    select(mira);
    expect(host.views.length).toBe(views);
    select(oren);
    expect(host.views.slice(views)).toEqual([{ follow: oren }]);
  });
});

describe('possessing with nobody selected', () => {
  it('takes the adventurer the map follows', () => {
    const [, oren] = boot();
    descend(oren);
    act(() => void fireEvent.keyDown(window, { code: 'KeyP' }));
    expect(selected()).toBe(oren);
    expect(host.commands).toEqual([{ type: 'possess', actor: oren }]);
  });
});

describe('the follow chip', () => {
  it('says who is followed on which floor, and a click follows the next living one', () => {
    const [, oren, tamsin] = boot();
    expect(chip().textContent).toBe('Following 1 Mira · Floor 1');
    // The slot badge is for the eye; screen readers hear the name.
    expect(screen.getByRole('button', { name: 'Following Mira · Floor 1' })).toBe(chip());
    kill(oren);
    fireEvent.click(chip());
    expect(selected()).toBe(tamsin);
    expect(followed()).toBe(tamsin);
    expect(chip().textContent).toBe('Following 3 Tamsin · Floor 1');
  });

  it('counts from the followed member when nobody is selected, as the keys do', () => {
    const [, oren, tamsin] = boot();
    descend(oren);
    expect(chip().textContent).toBe('Following 2 Oren · Floor 2');
    act(() => void fireEvent.keyDown(window, { code: 'BracketRight' }));
    expect(selected()).toBe(tamsin);
    expect(shown()).toBe('d1');
  });

  it('returns from Whole floor to following', () => {
    const [, oren] = boot();
    act(() => useUiStore.getState().setMapCamera('fit'));
    expect(chip().textContent).toBe('Showing 1 Mira · Floor 1');
    fireEvent.click(chip());
    expect(useUiStore.getState().mapCamera).toBe('follow');
    expect(selected()).toBe(oren);
  });

  it('explains itself in its tooltip', () => {
    const [mira] = boot();
    act(() => chip().focus());
    const tip = () => screen.getByRole('tooltip').textContent;
    wait(1000);
    expect(tip()).toContain('Picked automatically');
    expect(tip()).toContain('Click: select and follow 2 Oren, the next living adventurer.');
    expect(tip()).toContain('Key: E or ]');
    select(mira);
    expect(tip()).toContain('Shown because you selected Mira.');
  });

  it('says the followed member fell, during the hold and when looked at again', () => {
    const [mira, oren, tamsin] = boot();
    kill(mira);
    descend(oren, tamsin);
    expect(chip().textContent).toBe('1 Mira fell · Floor 1 · moving on');
    wait(2100);
    expect(chip().textContent).toBe('Following 2 Oren · Floor 2');
    select(mira);
    wait(5000);
    expect(shown()).toBe('d1');
    expect(chip().textContent).toBe('1 Mira fell here · Floor 1');
    select(null);
    expect(shown()).toBe('d2');
  });

  it('hides after a sim error', () => {
    boot();
    act(() => useSimStore.getState().hostFailed('broke'));
    expect(screen.queryByRole('button', { name: /Following/ })).toBeNull();
  });
});

describe('floor tags on the party cards', () => {
  it('appear only while the party is split, marking the floor on the map in words', () => {
    const [mira, oren, tamsin] = boot();
    expect(party().queryByText(/Floor \d/)).toBeNull();
    select(mira);
    descend(oren);
    const tags = () => party().getAllByText(/Floor \d/).map((tag) => tag.textContent);
    expect(tags()).toEqual(['◉ Floor 1, on the map', 'Floor 2', '◉ Floor 1, on the map']);
    select(oren);
    expect(tags()).toEqual(['Floor 1', '◉ Floor 2, on the map', 'Floor 1']);
    descend(mira, tamsin);
    expect(party().queryByText(/Floor \d/)).toBeNull();
  });

  it('mark only the fallen left behind, on compact cards too', () => {
    window.matchMedia = (query: string) =>
      ({ matches: query.includes('max-width'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
    const [mira, oren, tamsin] = boot();
    kill(mira);
    descend(oren, tamsin);
    const tags = () => party().queryAllByText(/Floor \d/).map((tag) => tag.textContent);
    // Still the floor the map shows: hers only, since the living are together elsewhere.
    expect(tags()).toEqual(['◉ Floor 1, on the map']);
    wait(2100);
    expect(tags()).toEqual(['Floor 1']);
    // Once the others are back where she lies, there is nothing to tell apart.
    change(() => [oren, tamsin].forEach((id, i) => moveEntity(host.state, id, 'd1', { x: 4 + i, y: 1 })));
    expect(tags()).toEqual([]);
  });
});
