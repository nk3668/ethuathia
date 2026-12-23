// @vitest-environment jsdom
/**
 * The `.` key steps a run (ETH-384): with no run going, on the Prepare screen or the run summary,
 * it does nothing, so the next run doesn't start paused.
 */
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SimHost } from '../../src/sim';
import { useKeymap } from '../../src/ui/input/useKeymap';
import { useRunStore } from '../../src/ui/stores/runStore';
import { bindHost, useSimStore } from '../../src/ui/stores/simStore';

const step = vi.fn();
const setSpeed = vi.fn();
const off = () => () => undefined;
const host = { step, setSpeed, onEvents: off, onSnapshot: off, onError: off } as unknown as SimHost;
let unbind: () => void;

beforeEach(() => {
  step.mockReset();
  setSpeed.mockReset();
  useSimStore.getState().reset();
  useSimStore.setState({ speed: 4 });
  unbind = bindHost(host);
});
afterEach(() => {
  cleanup();
  unbind();
  useRunStore.getState().runStarted();
});

const pressStep = () => act(() => void fireEvent.keyDown(window, { code: 'Period', key: '.' }));

describe('the step key', () => {
  it('does nothing on the Prepare screen', () => {
    useRunStore.getState().openPrepare();
    // What the worker host does before any run has started.
    step.mockImplementation(() => {
      throw new Error('No run has been started');
    });
    renderHook(() => useKeymap());
    pressStep();
    expect(step).not.toHaveBeenCalled();
    expect(useSimStore.getState().speed).toBe(4);
  });

  it('still pauses and steps during a run', () => {
    useRunStore.getState().runStarted();
    renderHook(() => useKeymap());
    pressStep();
    expect(step).toHaveBeenCalledTimes(1);
    expect(useSimStore.getState().speed).toBe(0);
  });
});
