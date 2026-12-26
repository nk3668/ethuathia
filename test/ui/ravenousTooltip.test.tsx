// @vitest-environment jsdom
/** The Ravenous Omen's line on a meal's tooltip during a run (ETH-053). */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ITEM_FIELD_RATION } from '../../src/content';
import { createRun, snapshot } from '../../src/sim';
import { ExplainCard } from '../../src/ui/codex/Explain';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };

function show(rank: number, screenName: 'run' | 'prepare') {
  const state = createRun({ party: [HERO], depth: 1, floorTexts: [['######', '#<@..#', '######']], monsters: false, omens: rank === 0 ? [] : [{ id: 'omen.ravenous', rank }] }, 1);
  useSimStore.setState({ snapshot: snapshot(state) });
  useRunStore.setState({ screen: screenName, report: null });
  render(<ExplainCard id={ITEM_FIELD_RATION.id} reveal />);
}

afterEach(() => {
  cleanup();
  useSimStore.getState().reset();
  useRunStore.setState({ screen: 'run', report: null });
});

describe('a meal tooltip under the Ravenous Omen', () => {
  it('names the Omen and the numbers in force during a run', () => {
    show(1, 'run');
    expect(screen.getByText('Ravenous Omen: in this run it gives only Regenerating (1 HP a turn) for 5 turns.')).toBeTruthy();
  });

  it('keeps the usual numbers outside a run, and without the Omen', () => {
    show(1, 'prepare');
    expect(screen.queryByText(/Ravenous/)).toBeNull();
    cleanup();
    show(0, 'run');
    expect(screen.queryByText(/Ravenous/)).toBeNull();
  });
});
