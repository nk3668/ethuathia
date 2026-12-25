// @vitest-environment jsdom
/** What the player reads with fork scouting (ETH-417): the top bar's tooltip and the lines on a sign. */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRun, snapshot, step } from '../../src/sim';
import type { RunState, Snapshot } from '../../src/sim';
import { describeTile } from '../../src/ui/map/scene';
import { TopBar } from '../../src/ui/shell/TopBar';
import { useSimStore } from '../../src/ui/stores/simStore';
import { ALTERNATE_STAIRS, forkConfig, handBuilt, start } from '../sim/forkSetup';

const TYPES: [string, string] = ['route.quiet', 'route.laden'];
const CHANDLERY = ['Lives here: Wickfolk, Vermin, Tunnel beasts', 'Guards the end: The Last Chandler'];

/** A real Old Delve run on its first floor, the one above the fork. */
function oldDelve(forkScouting?: 1 | 2): RunState {
  const state = createRun({ party: forkConfig().party, forkRouteTypes: TYPES, ...(forkScouting === undefined ? {} : { forkScouting }) }, 3);
  step(state, []);
  return state;
}

async function topTooltip(snap: Snapshot): Promise<string> {
  useSimStore.getState().reset();
  useSimStore.getState().receiveSnapshot(snap);
  render(<TopBar narrow={false} drawerOpen={false} drawerId="d" onToggleDrawer={() => undefined} />);
  act(() => screen.getByText(/^Floor 1 /).focus());
  return (await screen.findByRole('tooltip')).textContent ?? '';
}

beforeEach(() => useSimStore.getState().reset());
afterEach(cleanup);

describe('the top bar’s floor tooltip', () => {
  it('says nothing of the stairs below without a node', async () => {
    const text = await topTooltip(snapshot(oldDelve()));
    expect(text).not.toContain('Below this stratum');
  });

  it('gives a line for each branch with the Rubbings', async () => {
    const text = await topTooltip(snapshot(oldDelve(1)));
    expect(text).toContain('Below this stratum the stairs part:The Lampless Galleries, by the Quiet Way.The Chandlery, by the Laden Way.');
    expect(text).not.toContain('Lives here');
  });

  it('adds who lives on each branch and who guards it with the Gazetteer', async () => {
    const text = await topTooltip(snapshot(oldDelve(2)));
    expect(text).toContain('Lives here: Delvers, Constructs, Tunnel beasts, BogkinGuards the end: ');
    expect(text).toContain(`The Chandlery, by the Laden Way.${CHANDLERY.join('')}`);
  });
});

describe('a sign on the map', () => {
  const lines = (forkScouting: 1 | 2): string[] => {
    const state = start(handBuilt({ forkRouteTypes: TYPES, forkScouting }));
    step(state, []);
    return (describeTile(snapshot(state), ALTERNATE_STAIRS)?.things ?? []).filter((l) => l.startsWith('Lives here') || l.startsWith('Guards'));
  };

  it('names who lives on the branch and who guards it only with the Gazetteer', () => {
    expect(lines(1)).toEqual([]);
    expect(lines(2)).toEqual(['Lives here: Fungi, Mossfolk, Vermin', 'Guards the end: The Elder Brightcap']);
  });
});
