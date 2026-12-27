/** Decision prompts (ETH-226) in the hosts: stopping on the step a prompt opens, and the save migration. */
import { describe, expect, it } from 'vitest';
import { deserialize, InlineHost, PacedRunner, readHostRequest, serialize, SNAPSHOT_INTERVAL_MS, STATE_VERSION, step } from '../../src/sim';
import type { HostUpdate, RunState, SimEvent, Speed } from '../../src/sim';
import { handBuilt, start } from './forkSetup';

const CONFIG = () => handBuilt({ prompts: true });
const opened = (events: readonly SimEvent[]) => events.filter((e) => e.type === 'promptOpened');

function paced(speed: Speed, kinds: ('fork' | 'reach')[] = ['fork']) {
  let time = 0;
  const updates: HostUpdate[] = [];
  const runner = new PacedRunner(
    (u) => updates.push(u),
    () => (time += 0.01),
  );
  runner.setPromptHold(kinds);
  runner.start(CONFIG(), 1);
  runner.setSpeed(speed);
  /** Pumps as a worker's timer would for `ms`, or until the runner goes idle. */
  const drive = (ms: number) => {
    const end = time + ms;
    while (time < end) {
      const delay = runner.pump();
      if (delay === null) return;
      time += delay;
    }
  };
  return { runner, updates, drive };
}

describe('a paced host', () => {
  it('stops on the step that opens a prompt, and sends it at once', () => {
    for (const speed of [1, 8] as const) {
      const { runner, updates, drive } = paced(speed);
      drive(20_000);
      expect(runner.speed).toBe(0);
      expect(runner.pump()).toBeNull();
      const last = updates.at(-1) as HostUpdate;
      expect(last.held).toEqual(['fork:d1']);
      // Nothing ran past the step that opened it.
      expect(opened(last.events).map((e) => e.turn)).toEqual([last.events.at(-1)?.turn]);
      expect(last.snapshot.turn).toBe(last.events.at(-1)?.turn);
      expect(last.snapshot.domains.prompts.open).toHaveLength(1);
    }
  });

  it('goes on when resumed, and stops for that prompt only once', () => {
    const { runner, updates, drive } = paced(8);
    drive(20_000);
    const at = updates.length;
    runner.setSpeed(8);
    drive(SNAPSHOT_INTERVAL_MS * 3);
    expect(runner.speed).toBe(8);
    expect(updates.slice(at).filter((u) => u.held !== undefined)).toEqual([]);
  });

  it('never stops at Max, for a kind that isn’t held, or on a single step', () => {
    for (const { runner, updates, drive } of [paced('max'), paced(4, ['reach']), paced(4, [])]) {
      drive(200);
      expect(runner.speed).not.toBe(0);
      expect(updates.some((u) => u.held !== undefined)).toBe(false);
      expect(opened(updates.flatMap((u) => u.events))).toHaveLength(1);
    }
    const stepped = paced(0);
    stepped.runner.stepOnce();
    expect(stepped.updates.some((u) => u.held !== undefined)).toBe(false);
  });

  it('doesn’t stop for a fork the player ordered before it was asked', () => {
    const { runner, updates, drive } = paced(0);
    const actor = updates[0]?.snapshot.party[0]?.id as number;
    runner.send({ type: 'possess', actor });
    runner.stepOnce();
    runner.send({ type: 'orderRoute', floor: 'd1', route: 'alternate' });
    runner.stepOnce();
    runner.send({ type: 'release', actor });
    expect(opened(updates.flatMap((u) => u.events))).toEqual([]);
    runner.setSpeed(4);
    drive(1000);
    expect(opened(updates.flatMap((u) => u.events))).toHaveLength(1);
    expect(updates.some((u) => u.held !== undefined)).toBe(false);
    expect(runner.speed).toBe(4);
  });

  it('takes the kinds over the worker protocol', () => {
    expect(readHostRequest({ type: 'setPromptHold', kinds: ['fork', 'cache'] })).toEqual({ type: 'setPromptHold', kinds: ['fork', 'cache'] });
    expect(readHostRequest({ type: 'setPromptHold', kinds: ['nonsense'] })).toBe('setPromptHold needs a list of prompt kinds');
    expect(readHostRequest({ type: 'setPromptHold', kinds: 'fork' })).toBe('setPromptHold needs a list of prompt kinds');
  });
});

describe('an inline host', () => {
  it('stops a run on the same step, after the events and snapshot', () => {
    const host = new InlineHost();
    const calls: string[] = [];
    host.onEvents(() => calls.push('events'));
    host.onSnapshot(() => calls.push('snapshot'));
    host.onHeld((ids) => calls.push(`held ${ids.join()}`));
    host.setPromptHold(['fork']);
    host.start(CONFIG(), 1);
    expect(host.run(50)).toBeLessThan(50);
    expect(calls).toEqual(['snapshot', 'events', 'snapshot', 'held fork:d1']);
    expect(host.speed).toBe(0);
  });
});

describe('a save from before decision prompts', () => {
  it('loads with nothing to ask', () => {
    const state = start(handBuilt());
    const raw = JSON.parse(serialize(state)) as { version: number; state?: unknown } & Record<string, unknown>;
    raw.version = 73;
    delete (raw.domains as Record<string, unknown>).prompts;
    const loaded: RunState = deserialize(JSON.stringify(raw));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.domains.prompts).toEqual({});
    expect(step(loaded, []).filter((e) => e.type === 'promptOpened')).toEqual([]);
  });
});
