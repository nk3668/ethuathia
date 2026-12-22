// @vitest-environment jsdom
/**
 * The top bar's floor tooltip on the climb out (ETH-365): it says monsters are Roused only in a
 * dungeon that sends them, read from the snapshot's `dungeonId`.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, sendsRoused } from '../../src/content';
import { createRun, snapshot } from '../../src/sim';
import type { Snapshot } from '../../src/sim';
import { TopBar } from '../../src/ui/shell/TopBar';
import { useSimStore } from '../../src/ui/stores/simStore';

const PARTY = ['Mira', 'Oren'].map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));

const PLAIN = "No monster's base stats grow, but a few more of them are marked variants.";
const ROUSED =
  'A few more of them are marked variants, and some are Roused: monsters of that floor, strengthened by how much deeper the party went.';

const runSnapshot = (dungeonId: string): Snapshot => snapshot(createRun({ party: PARTY, dungeonId }, 1));

/** The floor tooltip's text for a snapshot. */
async function floorTooltip(snap: Snapshot): Promise<string> {
  useSimStore.getState().receiveSnapshot(snap);
  render(<TopBar narrow={false} drawerOpen={false} drawerId="d" onToggleDrawer={() => undefined} />);
  act(() => screen.getByText(/^Floor 1 /).focus());
  return (await screen.findByRole('tooltip')).textContent ?? '';
}

beforeEach(() => {
  useSimStore.getState().reset();
});
afterEach(cleanup);

describe('sendsRoused', () => {
  it('is true for the Underfold only', () => {
    expect(sendsRoused(DUNGEON_OLD_DELVE)).toBe(false);
    expect(sendsRoused(DUNGEON_UNDERFOLD)).toBe(true);
  });
});

describe('the snapshot’s dungeon id', () => {
  it.each([DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id])('is the run’s own, %s', (id) => {
    expect(runSnapshot(id).domains.floors.dungeonId).toBe(id);
  });

  it('is the Old Delve when the config names none', () => {
    expect(snapshot(createRun({ party: PARTY }, 1)).domains.floors.dungeonId).toBe(DUNGEON_OLD_DELVE.id);
  });
});

describe('the floor tooltip on the climb out', () => {
  it('says no base stats grow in the Old Delve', async () => {
    const text = await floorTooltip(runSnapshot(DUNGEON_OLD_DELVE.id));
    expect(text).toContain('for your 2 living adventurers. ' + PLAIN);
    expect(text).not.toContain('Roused');
  });

  it('says some monsters are Roused in the Underfold', async () => {
    const text = await floorTooltip(runSnapshot(DUNGEON_UNDERFOLD.id));
    expect(text).toContain('for your 2 living adventurers. ' + ROUSED);
    expect(text).not.toContain('base stats grow');
  });

  it('keeps the plain wording for a dungeon it has no def for', async () => {
    const snap = runSnapshot(DUNGEON_UNDERFOLD.id);
    const floors = { ...snap.domains.floors, dungeonId: 'dungeon.not_registered' };
    const text = await floorTooltip({ ...snap, domains: { ...snap.domains, floors } });
    expect(text).toContain(PLAIN);
  });
});
