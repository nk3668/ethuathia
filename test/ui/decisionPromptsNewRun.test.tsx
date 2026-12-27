// @vitest-environment jsdom
/** A new run, Rematch or Start over while a decision prompt holds the run (ETH-226): nothing carries over. */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InlineHost } from '../../src/sim';
import { App } from '../../src/ui/App';
import { resetProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';

let hosts: InlineHost[] = [];
const host = () => hosts.at(-1) as InlineHost;
const sim = () => useSimStore.getState();
const createHost = () => {
  const made = new InlineHost();
  hosts.push(made);
  return made;
};

beforeEach(() => {
  hosts = [];
  resetProfileStore();
  useRunStore.getState().runStarted();
  sim().reset();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  resetProfileStore();
  useRunStore.getState().runStarted();
});

describe('starting a run during a prompt’s pause', () => {
  function held(): void {
    render(<App createHost={createHost} seed={1} />);
    act(() => useRunStore.getState().startNext());
    act(() => sim().holdForPrompts(['fork:d1'], null));
    expect([sim().speed, host().speed]).toEqual([0, 0]);
  }
  const running = () => {
    expect(sim().promptHold).toBeNull();
    expect([sim().speed, host().speed]).toEqual([1, 1]);
  };

  it('starts the next run and a Rematch running, at the speed every run starts at', () => {
    held();
    act(() => useRunStore.getState().startNext());
    running();
    act(() => sim().holdForPrompts(['fork:d1'], null));
    act(() => useRunStore.getState().rematch());
    running();
  });

  it('starts running after Start over, as an import does', () => {
    held();
    act(() => useRunStore.getState().abandonRun());
    expect(sim().promptHold).toBeNull();
    act(() => useRunStore.getState().startNext());
    running();
  });

  it('starts running after a pause the player made, as before', () => {
    held();
    act(() => sim().setSpeed(4));
    act(() => sim().togglePause());
    act(() => useRunStore.getState().startNext());
    running();
  });
});
