// @vitest-environment jsdom
/**
 * The `.` key and the Step button step a run (ETH-384): with no run going, on the Prepare screen or
 * after one has ended, they do nothing, so the next run doesn't start paused.
 */
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunReport, SimHost } from '../../src/sim';
import { useKeymap } from '../../src/ui/input/useKeymap';
import { SpeedControls } from '../../src/ui/shell/SpeedControls';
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

  it('neither the key nor the button does anything once the run has ended', () => {
    useRunStore.getState().runStarted();
    // Review log after a run: still the run screen, with its report.
    useRunStore.setState({ report: {} as RunReport });
    renderHook(() => useKeymap());
    render(<SpeedControls />);
    pressStep();
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Step 1 turn' });
    expect(button.disabled).toBe(true);
    expect(document.body.textContent).toContain('The run has ended');
    fireEvent.click(button);
    expect(step).not.toHaveBeenCalled();
    expect(useSimStore.getState().speed).toBe(4);
  });

  it('steps from the button during a run', () => {
    useRunStore.getState().runStarted();
    render(<SpeedControls />);
    fireEvent.click(screen.getByRole('button', { name: 'Step 1 turn' }));
    expect(step).toHaveBeenCalledTimes(1);
    expect(useSimStore.getState().speed).toBe(0);
  });
});
