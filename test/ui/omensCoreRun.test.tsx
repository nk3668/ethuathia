// @vitest-environment jsdom
/** ETH-067 during a run: the Short Leash log lines and floor timer, and a hunter's map tooltip. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OMEN_SHORT_LEASH } from '../../src/content';
import { createRun, getEntity, perceiveParty, snapshot, spawnMonster, step, waitDecide } from '../../src/sim';
import type { EntityId } from '../../src/sim';
import { describeTile } from '../../src/ui/map/scene';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import { TopBar } from '../../src/ui/shell/TopBar';
import { useSimStore } from '../../src/ui/stores/simStore';

const BRAM = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['########', '#<@....#', '########'];

beforeEach(() => useSimStore.getState().reset());
afterEach(cleanup);

const lineFor = (type: 'floorTimeLow' | 'huntersArrived', extra: object): string => {
  const entry = FLOORS_LOG_TEXT[type] as unknown as { text: (e: object) => string };
  return entry.text({ type, floor: 'd2', depth: 2, turn: 1, ...extra });
};
const topBar = () => <TopBar narrow={false} drawerOpen={false} drawerId="d" onToggleDrawer={() => undefined} />;

describe('Short Leash in a run', () => {
  it('logs the warning and the hunters', () => {
    expect(lineFor('floorTimeLow', { left: 50 })).toBe('Time runs short on floor 2: 50 turns before hunters come.');
    expect(lineFor('huntersArrived', {})).toBe('Hunters have taken up the party’s trail on floor 2.');
  });

  it('shows the floor’s time in the top bar in words and numbers, and nothing without the Omen', () => {
    const state = createRun({ party: [BRAM], depth: 1, floorTexts: [ROOM], monsters: false, omens: [{ id: OMEN_SHORT_LEASH.id, rank: 3 }] }, 1);
    const show = (turns: number) => {
      while (state.turn < turns) step(state, [], { decide: waitDecide });
      useSimStore.getState().receiveSnapshot(snapshot(state));
      cleanup();
      render(topBar());
    };
    show(70);
    expect(screen.getByText(/Turn 70/).textContent).toContain('230 turns left here');
    show(300);
    expect(screen.getByText(/Turn 300/).textContent).toContain('Time is up: hunters are coming');
    cleanup();
    useSimStore.getState().reset();
    useSimStore.getState().receiveSnapshot(snapshot(createRun({ party: [BRAM], depth: 1 }, 1)));
    render(topBar());
    expect(screen.getByText(/Turn 0/).textContent).not.toMatch(/turns? left|Time is up/);
  });

  it.each([false, true])('shows a hunter’s empty rewards without promising loot (elite %s)', (elite) => {
    const state = createRun({ party: [BRAM], depth: 1, floorTexts: [ROOM] }, 1);
    const pos = { x: 5, y: 1 };
    const floor = getEntity(state, state.party[0] as EntityId)?.floor ?? '';
    spawnMonster(state, 'monster.pollen_mites', floor, pos, elite ? { templates: ['template.barbed'] } : undefined, { hunter: true });
    perceiveParty(state);
    const text = describeTile(snapshot(state), pos)?.things.join(' ');
    expect(text).toContain('Hunter: it tracks the party, and its death pays no XP, Trophies or loot');
    expect(text).not.toContain('better loot');
    if (elite) expect(text).toContain('Elite (underlined letter)');
  });
});
