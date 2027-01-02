// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { emptyRunResult } from '../../src/sim';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { TrophyRoom } from '../../src/ui/town/TrophyRoom';

afterEach(() => {
  cleanup();
  resetProfileStore();
  useRunStore.setState({ screen: 'prepare', report: null });
});

it('lists only collected trophies, opens their stories, and locks editing during expeditions', () => {
  const monster = 'monster.gran_hollowmoss';
  render(<TrophyRoom />);
  expect(screen.getByText(/hooks are bare/)).toBeTruthy();
  expect(screen.getByText('0 / 17 collected')).toBeTruthy();
  expect(screen.queryByText('Mossbound Bell')).toBeNull();

  act(() => useProfileStore.getState().applyRunResult({
    ...emptyRunResult('wipe'),
    extras: {
      'track.kills': { byMonster: { [monster]: 1 } },
      'run.bossTrophies': [{ monster, depth: 3, party: ['Mira'], survivors: [] }],
    },
  }));
  expect(screen.getByText('1 / 17 collected')).toBeTruthy();
  const collection = screen.getByRole('list', { name: 'Collected trophies' });
  expect(within(collection).getByText('Mossbound Bell')).toBeTruthy();
  expect(within(collection).queryByText('The Unfinished Apology')).toBeNull();
  fireEvent.click(within(collection).getByText('First kill on floor 3'));
  expect(within(collection).getByText(/Mira defeated Gran Hollowmoss. The party was wiped out/)).toBeTruthy();

  const place = screen.getByRole<HTMLSelectElement>('combobox', { name: /Place 1/ });
  expect(place.value).toBe(monster);
  act(() => useRunStore.setState({ screen: 'run', report: null }));
  expect(place.matches(':disabled')).toBe(true);
  expect(useProfileStore.getState().setHonourPlace(0, null)).toBe(false);
  act(() => useRunStore.setState({ screen: 'prepare' }));
  fireEvent.change(place, { target: { value: '' } });
  expect(useProfileStore.getState().profile.codex.trophyRoom.places).toEqual([null, null, null]);
});
