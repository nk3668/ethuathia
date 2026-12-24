// @vitest-environment jsdom
/**
 * Runs on floors a bonus section has grown (ETH-296), end to end through the real stores, in both
 * dungeons: one settlement per run, auto-restart off and on, Rematch and a manual descent. The
 * app's configs roll each section on its chance (ETH-406), so the host here forces every type.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTRACTS, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD } from '../../src/content';
import { applyRunResult, chosenContracts, decodeSave, encodeSave, inDungeon, openSectionsOf } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { MemorySaveStore } from '../../src/platform';
import { InlineHost, validateGame } from '../../src/sim';
import type { RunConfig, RunReport, SimEvent } from '../../src/sim';
import { App } from '../../src/ui/App';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { AUTO_RESTART_MS, useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { buildHeadlessProfile } from '../../tools/headless/config';

/** The clock at the first Descend, so the first run's seed. In both dungeons the party opens a gate early in it. */
const SEED = 4;

/** A chart the profile starts with, and one bought between runs. */
const FIRST_CHART = 'upgrade.vault_plans';
const LATER_CHART = 'upgrade.rootpaths';

class SectionHost extends InlineHost {
  readonly starts: { config: RunConfig; seed: number }[] = [];
  readonly reports: RunReport[] = [];
  gatesOpened = 0;

  constructor() {
    super();
    this.listen();
  }

  private listen(): void {
    this.onEvents((events: readonly SimEvent[]) => {
      this.gatesOpened += events.filter((e) => e.type === 'gateOpened').length;
    });
    this.onRunEnded((report) => this.reports.push(report));
  }

  override start(config: RunConfig, seed: number): void {
    const forced: RunConfig = { ...config, bonusSections: 'all' };
    this.starts.push({ config: forced, seed });
    super.start(forced, seed);
  }
}

/** A company that can take either dungeon, with one access chart. */
function startingProfile(dungeonId: string): Profile {
  const base = buildHeadlessProfile('progressed', [FIRST_CHART]);
  return {
    ...base,
    milestones: { unlocked: [...base.milestones.unlocked, { id: DUNGEON_UNDERFOLD.id, run: 1 }] },
    prepare: { ...base.prepare, choices: { ...base.prepare.choices, dungeon: { dungeonId } } },
  };
}

async function launch(dungeonId: string) {
  const store = new MemorySaveStore(encodeSave(startingProfile(dungeonId), 1));
  const createSaveStore = () => store;
  let host: SectionHost | undefined;
  const createHost = () => (host = new SectionHost());
  render(<App createHost={createHost} createSaveStore={createSaveStore} />);
  await act(async () => undefined);
  if (host === undefined) throw new Error('App did not create a host');
  return { store, host };
}

const profile = () => useProfileStore.getState().profile;

const press = (name: string) => act(() => void fireEvent.click(screen.getByRole('button', { name })));

function lastStart(host: SectionHost): { config: RunConfig; seed: number } {
  const start = host.starts.at(-1);
  if (start === undefined) throw new Error('no run was started');
  return start;
}

/** Plays until the party opens a gate, so the floor it is on has grown. */
function playIntoSection(host: SectionHost): void {
  for (let i = 0; i < 60 && host.gatesOpened === 0 && host.reports.length === 0; i++) act(() => void host.run(25));
  expect(host.gatesOpened, 'the party opened no gate').toBeGreaterThan(0);
  expect(host.reports).toHaveLength(0);
}

/** Calls the retreat, plays the run out, and checks it was settled once and only once. */
function retreatAndSettle(host: SectionHost): void {
  const before = profile();
  const ended = host.reports.length;
  act(() => {
    host.send({ type: 'retreat' });
    host.run(8000);
  });
  expect(host.reports).toHaveLength(ended + 1);
  const report = host.reports[ended] as RunReport;
  // Nothing more happens to a finished run, however long it is left.
  act(() => void host.run(200));
  expect(host.reports).toHaveLength(ended + 1);

  const after = profile();
  expect(after.currencies).toEqual(applyRunResult(before, report.result).currencies);
  expect(after.currencies.renown).toBeGreaterThan(before.currencies.renown);
  expect(after.history.totals.runs).toBe(before.history.totals.runs + 1);
  expect(after.history.recent).toHaveLength(before.history.recent.length + 1);
  const party = lastStart(host).config.party.map((m) => m.recordId as string);
  expect(Object.keys(after.adventurers.records).sort()).toEqual(Object.keys(before.adventurers.records).sort());
  for (const [id, record] of Object.entries(after.adventurers.records)) {
    const was = before.adventurers.records[id as keyof typeof before.adventurers.records];
    expect(record.history.runs, id).toBe((was?.history.runs ?? 0) + (party.includes(id) ? 1 : 0));
  }
  expect(useRunStore.getState().report).toBe(report);
}

/** The run just started goes into `dungeonId`, with contracts it offers and the charts owned now. */
function expectCurrentChoices(host: SectionHost, dungeonId: string): void {
  const { config } = lastStart(host);
  expect(config.dungeonId).toBe(dungeonId);
  expect(config.openSections).toEqual(openSectionsOf(profile()));
  expect(config.contracts).toEqual(chosenContracts(profile(), profile().prepare.choices.contracts, dungeonId).map((c) => c.id));
  expect(config.contracts?.length).toBeGreaterThan(0);
  for (const id of config.contracts ?? []) expect(inDungeon(CONTRACTS.get(id), dungeonId), id).toBe(true);
}

/** Buys `LATER_CHART` between runs (attached: its Lost Chart and price are not what is tested). */
function addChart(): void {
  act(() => {
    useProfileStore.setState((s) => ({
      profile: { ...s.profile, upgrades: { ...s.profile.upgrades, owned: [...s.profile.upgrades.owned, LATER_CHART] } },
      dirty: true,
    }));
  });
}

beforeEach(() => {
  validateGame();
  localStorage.clear();
  resetProfileStore();
  useSimStore.getState().reset();
  useRunStore.getState().runStarted();
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(SEED);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  resetProfileStore();
  localStorage.clear();
});

describe.each([DUNGEON_OLD_DELVE.id, DUNGEON_UNDERFOLD.id])('runs with bonus sections in %s', (dungeonId) => {
  it('settles each run once, waits with auto-restart off and starts one run with it on', async () => {
    const { store, host } = await launch(dungeonId);
    press('Descend');
    expect(lastStart(host).seed).toBe(SEED);
    expectCurrentChoices(host, dungeonId);
    playIntoSection(host);
    retreatAndSettle(host);

    // Off (the default): the game waits.
    act(() => void vi.advanceTimersByTime(AUTO_RESTART_MS * 10));
    expect(host.starts).toHaveLength(1);
    expect(useRunStore.getState().restartAt).toBeNull();

    addChart();
    act(() => useProfileStore.getState().updateSettings({ autoRestart: true }));
    act(() => void vi.advanceTimersByTime(AUTO_RESTART_MS - 1));
    expect(host.starts).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(1));
    expect(host.starts).toHaveLength(2);
    act(() => void vi.advanceTimersByTime(AUTO_RESTART_MS * 10));
    expect(host.starts).toHaveLength(2);
    expect(lastStart(host).seed).not.toBe(SEED);
    expect(lastStart(host).config.openSections).toContain('section.elder_grove');
    expectCurrentChoices(host, dungeonId);
    // Starting it settled nothing.
    expect(profile().history.totals.runs).toBe(1);

    act(() => void host.run(100));
    retreatAndSettle(host);
    act(() => useProfileStore.getState().updateSettings({ autoRestart: false }));

    await act(() => useProfileStore.getState().save());
    const saved = decodeSave(store.data ?? '');
    if (!saved.ok) throw new Error(saved.error);
    expect(saved.profile.history.totals.runs).toBe(2);
    expect(saved.profile.currencies).toEqual(profile().currencies);
  });

  // There is no mid-run load in the shipped UI: the run is dropped, and nothing of it is settled.
  it('opens on Prepare after a reload inside a section, with nothing settled', async () => {
    const { store, host } = await launch(dungeonId);
    press('Descend');
    playIntoSection(host);
    const before = profile();
    // What a page going away does: autosave writes, and everything in memory is lost.
    await act(async () => void window.dispatchEvent(new Event('pagehide')));
    cleanup();
    resetProfileStore();
    useSimStore.getState().reset();

    const createSaveStore = () => store;
    let next: SectionHost | undefined;
    render(<App createHost={() => (next = new SectionHost())} createSaveStore={createSaveStore} />);
    await act(async () => undefined);
    if (next === undefined) throw new Error('App did not create a host');
    expect(useRunStore.getState().screen).toBe('prepare');
    expect(useSimStore.getState().snapshot).toBeNull();
    expect(next.starts).toHaveLength(0);
    expect(profile().currencies).toEqual(before.currencies);
    expect(profile().history).toEqual(before.history);

    press('Descend');
    act(() => void next?.run(100));
    retreatAndSettle(next);
    expect(profile().history.totals.runs).toBe(1);
  });

  it('replays the seed on Rematch with the charts owned now, and descends by hand on a fresh one', async () => {
    const { host } = await launch(dungeonId);
    press('Descend');
    const floor = useSimStore.getState().snapshot?.floor;
    playIntoSection(host);
    retreatAndSettle(host);
    const first = lastStart(host);

    addChart();
    act(() => void vi.advanceTimersByTime(1000));
    act(() => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rematch' })));
    expect(host.starts).toHaveLength(2);
    expect(lastStart(host).seed).toBe(first.seed);
    expect(useSimStore.getState().snapshot?.floor.terrain).toEqual(floor?.terrain);
    expect(lastStart(host).config.openSections).toContain('section.elder_grove');
    expectCurrentChoices(host, dungeonId);
    // The same adventurers go again.
    expect(lastStart(host).config.party.map((m) => m.recordId)).toEqual(first.config.party.map((m) => m.recordId));
    act(() => void host.run(100));
    retreatAndSettle(host);

    act(() => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Continue' })));
    expect(useRunStore.getState().screen).toBe('prepare');
    expect(host.starts).toHaveLength(2);
    act(() => void vi.advanceTimersByTime(1000));
    press('Descend');
    expect(host.starts).toHaveLength(3);
    expect(lastStart(host).seed).not.toBe(first.seed);
    expectCurrentChoices(host, dungeonId);
    act(() => void host.run(100));
    retreatAndSettle(host);
    expect(profile().history.totals.runs).toBe(3);
  });
});
