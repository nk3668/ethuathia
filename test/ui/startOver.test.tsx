// @vitest-environment jsdom
/**
 * Start over (ETH-399): the confirm dialog, and every way the deleted progress could come back.
 * The runs here go through a real `WorkerHost` on a stand-in port, so a test can deliver a
 * message that was already on its way when the player started over.
 */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeSave, encodeSave, newProfile, startRun } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { downloadTextFile } from '../../src/platform/files';
import { MemorySaveStore } from '../../src/platform';
import { favorKey, InlineHost, validateGame } from '../../src/sim';
import type { HostMessage, HostRequest, RunReport } from '../../src/sim';
import { App } from '../../src/ui/App';
import { WorkerHost } from '../../src/ui/host/workerHost';
import { bindSaveStore, resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { UI_STORAGE_KEY, useUiStore } from '../../src/ui/stores/uiStore';

vi.mock('../../src/platform/files', () => ({ downloadTextFile: vi.fn(), readTextFile: vi.fn() }));

/** One sim worker, as far as the host can tell. It never answers unless the test says so. */
class FakeWorker {
  readonly requests: HostRequest[] = [];
  private listener: ((event: MessageEvent<HostMessage>) => void) | null = null;
  postMessage(request: HostRequest): void {
    this.requests.push(request);
  }
  addEventListener(_type: 'message', listener: (event: MessageEvent<HostMessage>) => void): void {
    this.listener = listener;
  }
  send(message: HostMessage): void {
    this.listener?.({ data: message } as MessageEvent<HostMessage>);
  }
  starts() {
    return this.requests.filter((r) => r.type === 'start');
  }
}

/** A save store whose writes wait until the test lets them through, or can be made to fail. */
class GatedSaveStore extends MemorySaveStore {
  gated = false;
  failing = false;
  writes = 0;
  readonly waiting: (() => void)[] = [];
  override save(data: string): Promise<void> {
    this.writes++;
    if (this.failing) return Promise.reject(new Error('disk full'));
    if (!this.gated) return super.save(data);
    return new Promise((resolve) => {
      this.waiting.push(() => void super.save(data).then(resolve));
    });
  }
}

/** An old game: currencies banked, auto-restart on. */
function oldProfile(): Profile {
  const profile = newProfile();
  return {
    ...profile,
    currencies: { renown: 700, trophies: 3, fragments: 0, favor: {} },
    settings: { ...profile.settings, autoRestart: true },
  };
}

const oldSave = () => encodeSave(oldProfile(), 1);
/** A real finished run's report: the party turns round at once and walks out. */
function finishedRun(): RunReport {
  const host = new InlineHost();
  const reports: RunReport[] = [];
  host.onRunEnded((r) => reports.push(r));
  host.start(startRun(oldProfile(), oldProfile().prepare.choices, 11).config, 11);
  host.send({ type: 'retreat' });
  host.run(5000);
  const report = reports[0];
  if (report === undefined) throw new Error('the run did not end');
  return { ...report, result: { ...report.result, atRisk: { renown: 500, [favorKey('deity.dawn')]: 2 } } };
}

const saved = (store: MemorySaveStore): Profile => {
  const decoded = decodeSave(store.data ?? '');
  if (!decoded.ok) throw new Error(decoded.error);
  return decoded.profile;
};

beforeEach(() => {
  validateGame();
  localStorage.clear();
  resetProfileStore();
  vi.mocked(downloadTextFile).mockClear();
  useSimStore.getState().reset();
  useUiStore.setState({ openWindow: null, startOverOpen: false, selected: null });
  useRunStore.setState({ pastRun: null, report: null, restartAt: null, summaryOpen: false, startError: null });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  resetProfileStore();
  localStorage.clear();
});

function workerAt(workers: readonly FakeWorker[], index: number): FakeWorker {
  const worker = workers[index];
  if (worker === undefined) throw new Error(`no worker ${index}`);
  return worker;
}

/** What the last backup download held. */
function backup(): { name: string; text: string } {
  const [name, text] = vi.mocked(downloadTextFile).mock.calls.at(-1) ?? [];
  if (name === undefined || text === undefined) throw new Error('nothing was downloaded');
  return { name, text };
}

async function launch(store: MemorySaveStore = new MemorySaveStore(oldSave())) {
  const workers: FakeWorker[] = [];
  const createSaveStore = () => store;
  const createHost = () => {
    const worker = new FakeWorker();
    workers.push(worker);
    return new WorkerHost(worker);
  };
  render(<App createHost={createHost} createSaveStore={createSaveStore} seed={11} />);
  await act(async () => undefined);
  return { store, workers, user: userEvent.setup(), worker: () => workerAt(workers, workers.length - 1) };
}

type User = ReturnType<typeof userEvent.setup>;

const dialog = () => screen.queryByRole('alertdialog');
const confirmButton = () => screen.getByRole('button', { name: 'Delete save and start over' });
const selectedTab = () => screen.getByRole('tab', { selected: true }).textContent;

async function openFromCamp(user: User): Promise<HTMLElement> {
  await user.click(screen.getByRole('tab', { name: 'Options' }));
  const button = screen.getByRole('button', { name: 'Start over' });
  await user.click(button);
  return button;
}

async function openFromRun(user: User): Promise<HTMLElement> {
  act(() => useUiStore.getState().setOpenWindow('options'));
  const button = screen.getByRole('button', { name: 'Start over' });
  await user.click(button);
  return button;
}

describe('Start over dialog', () => {
  it('says what goes, starts on Cancel and returns focus when cancelled by button or Escape', async () => {
    const { user, store } = await launch();
    const button = await openFromCamp(user);
    const box = screen.getByRole('alertdialog', { name: 'Start over?' });
    for (const word of ['town', 'currencies', 'roster', 'records', 'loadouts', 'builds', 'can’t be undone', 'settings are kept']) {
      expect(box.textContent).toContain(word);
    }
    expect(box.textContent).not.toContain('run in progress');
    const cancel = within(box).getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancel);

    await user.click(cancel);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);

    await user.click(button);
    await user.keyboard('{Escape}');
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(useProfileStore.getState().profile.currencies.renown).toBe(700);
    expect(store.data).toBe(oldSave());
  });

  it('over a run, keeps the keys to itself and Escape leaves the Options window open', async () => {
    const { user, worker } = await launch();
    await user.click(screen.getByRole('button', { name: 'Descend' }));
    const button = await openFromRun(user);
    expect(dialog()?.textContent).toContain('The run in progress ends now, without banking anything.');

    const before = worker().requests.length;
    await user.keyboard('3?');
    expect(worker().requests.length).toBe(before);
    expect(useUiStore.getState().helpOpen).toBe(false);

    await user.keyboard('{Escape}');
    expect(dialog()).toBeNull();
    expect(useUiStore.getState().openWindow).toBe('options');
    expect(document.activeElement).toBe(button);
    expect(useRunStore.getState().screen).toBe('run');
  });

  it('exports the current progress as a backup', async () => {
    const { user } = await launch();
    await openFromCamp(user);
    await user.click(screen.getByRole('button', { name: 'Export a backup first' }));
    const { name, text } = backup();
    expect(name).toMatch(/^ethuathia-save-.*\.json$/);
    expect(decodeSave(text)).toMatchObject({ ok: true, profile: { currencies: { renown: 700 } } });
    expect(dialog()?.textContent).toContain(`Backup exported as ${name}`);
  });
});

describe('starting over', () => {
  it('writes a new game that a reload loads, opens Embark and keeps this machine’s settings', async () => {
    const { user, store } = await launch();
    act(() => {
      useUiStore.getState().setLogHeight(300);
      useUiStore.getState().setMapCamera('fit');
      useUiStore.getState().setMapVfx(false);
      useUiStore.getState().setAutoPause('death', true);
    });
    const settings = localStorage.getItem(UI_STORAGE_KEY);

    await openFromCamp(user);
    await user.click(confirmButton());

    expect(dialog()).toBeNull();
    expect(selectedTab()).toBe('Embark');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Descend' }));
    expect(saved(store)).toEqual(newProfile());
    expect(saved(store).settings.autoRestart).toBe(false);
    expect(localStorage.getItem(UI_STORAGE_KEY)).toBe(settings);
    expect(useUiStore.getState()).toMatchObject({ logHeight: 300, mapCamera: 'fit', mapVfx: false, autoPause: ['death'] });

    cleanup();
    resetProfileStore();
    await bindSaveStore(store).loaded;
    expect(useProfileStore.getState().profile).toEqual(newProfile());
  });

  it('shows both first-run tips again after they were dismissed', async () => {
    const { user } = await launch(new MemorySaveStore());
    await user.click(screen.getByRole('button', { name: 'Dismiss guide' }));
    await openFromCamp(user);
    await user.click(confirmButton());
    expect(screen.getByRole('button', { name: 'Dismiss guide' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Descend' }));
    await user.click(screen.getByRole('button', { name: 'Dismiss first run tips' }));
    await openFromRun(user);
    await user.click(confirmButton());
    await user.click(screen.getByRole('button', { name: 'Descend' }));
    expect(screen.getByRole('button', { name: 'Dismiss first run tips' })).toBeTruthy();
  });

  it('ends a run for good: its end, already on the way, banks nothing and opens no summary', async () => {
    const { user, store, workers, worker } = await launch();
    await user.click(screen.getByRole('button', { name: 'Descend' }));
    const old = worker();
    act(() => useUiStore.setState({ selected: 1 as never, logActor: 1 as never }));
    await openFromRun(user);
    await user.click(confirmButton());

    expect(workers).toHaveLength(2);
    act(() => {
      old.send({ type: 'runEnded', report: finishedRun() });
      old.send({ type: 'error', message: 'late' });
    });
    expect(useProfileStore.getState().profile).toEqual(newProfile());
    expect(saved(store)).toEqual(newProfile());
    expect(useRunStore.getState()).toMatchObject({ screen: 'prepare', report: null, summaryOpen: false, pastRun: null });
    expect(useSimStore.getState()).toMatchObject({ snapshot: null, error: null });
    expect(useUiStore.getState()).toMatchObject({ openWindow: null, selected: null, logActor: null, drawerOpen: false });
    expect(screen.queryByRole('dialog')).toBeNull();

    // The new game's own runs still work and bank.
    await user.click(screen.getByRole('button', { name: 'Descend' }));
    act(() => worker().send({ type: 'runEnded', report: finishedRun() }));
    expect(useProfileStore.getState().profile.currencies.renown).toBe(500);
  });

  it('drops a pending auto-restart and forgets the old seed for Rematch', async () => {
    const { user, workers, worker } = await launch();
    await user.click(screen.getByRole('button', { name: 'Descend' }));
    act(() => worker().send({ type: 'runEnded', report: finishedRun() }));
    expect(useRunStore.getState().restartAt).not.toBeNull();
    act(() => useRunStore.getState().setSummaryOpen(false));
    await openFromRun(user);
    expect(dialog()?.textContent).not.toContain('run in progress');
    await user.click(confirmButton());

    expect(useRunStore.getState()).toMatchObject({ restartAt: null, report: null });
    expect(workerAt(workers, 1).starts()).toHaveLength(0);
    act(() => useRunStore.getState().rematch());
    expect(workerAt(workers, 1).starts()[0]).toMatchObject({ seed: 12 });
  });

  it('waits for a write already going, so the old profile cannot land last', async () => {
    const store = new GatedSaveStore(oldSave());
    const { user } = await launch(store);
    store.gated = true;
    act(() => useProfileStore.getState().updateSettings({ autoRestart: true }));
    void useProfileStore.getState().save();
    expect(store.waiting).toHaveLength(1);

    await openFromCamp(user);
    await user.click(confirmButton());
    // The new profile isn't written yet, and the dialog doesn't claim it is.
    expect(store.waiting).toHaveLength(1);
    expect(dialog()?.textContent).toContain('Writing the new save…');
    await user.keyboard('{Escape}');
    expect(dialog()).not.toBeNull();

    await act(async () => store.waiting[0]?.());
    expect(saved(store).currencies.renown).toBe(700);
    expect(store.waiting).toHaveLength(2);
    await act(async () => store.waiting[1]?.());
    expect(saved(store)).toEqual(newProfile());
    expect(dialog()).toBeNull();
    expect(useProfileStore.getState().dirty).toBe(false);
  });

  it('says so when the new save cannot be written, stays dirty and can try again', async () => {
    const store = new GatedSaveStore(oldSave());
    const { user } = await launch(store);
    store.failing = true;
    await openFromCamp(user);
    await user.click(confirmButton());

    const box = screen.getByRole('alertdialog', { name: 'The new game is not saved yet' });
    expect(box.textContent).toContain('Saving failed: disk full');
    expect(box.textContent).toContain('your old save is still on this machine');
    expect(document.activeElement).toBe(within(box).getByRole('button', { name: 'Try again' }));
    expect(useProfileStore.getState()).toMatchObject({ dirty: true, profile: newProfile() });
    expect(store.data).toBe(oldSave());

    await user.click(within(box).getByRole('button', { name: 'Try again' }));
    expect(dialog()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Continue without saving' }));
    expect(dialog()).toBeNull();
    expect(selectedTab()).toBe('Embark');

    // Autosave's next turn gets it onto disk.
    store.failing = false;
    await act(async () => useProfileStore.getState().save());
    expect(saved(store)).toEqual(newProfile());
  });

  it('takes a double click as one, on confirm and on Try again', async () => {
    const store = new GatedSaveStore(oldSave());
    const { user, workers } = await launch(store);
    store.failing = true;
    await openFromCamp(user);
    // Both clicks land before React renders again.
    const twice = (button: HTMLElement) =>
      act(async () => {
        button.click();
        button.click();
      });

    await twice(confirmButton());
    expect(workers).toHaveLength(2);
    expect(store.writes).toBe(1);

    await twice(screen.getByRole('button', { name: 'Try again' }));
    expect(store.writes).toBe(2);
  });

  it('backs up a save that failed to load exactly as stored, then replaces it', async () => {
    const broken = '{"format":"ethuathia.save","version":99}';
    const { user, store } = await launch(new MemorySaveStore(broken));
    expect(useProfileStore.getState().status).toBe('failed');
    // The recovery window (ETH-309) opens first; Options is behind it.
    await user.click(screen.getByRole('button', { name: 'Play without saving' }));
    await openFromCamp(user);
    await user.click(screen.getByRole('button', { name: 'Export a backup first' }));
    expect(backup().text).toBe(broken);
    expect(dialog()?.textContent).toContain('keeps a copy of it');
    await user.click(confirmButton());
    expect(useProfileStore.getState().status).toBe('ready');
    expect(saved(store)).toEqual(newProfile());
    expect(store.original).toBe(broken);
  });

  it('refuses a backup, with the reason, when the stored save cannot be read at all', async () => {
    const store = new MemorySaveStore();
    store.load = () => Promise.reject(new Error('locked'));
    const { user, workers } = await launch(store);
    await user.click(screen.getByRole('button', { name: 'Play without saving' }));
    await openFromCamp(user);
    const backup = screen.getByRole('button', { name: /Export a backup first/ });
    expect(backup).toHaveProperty('disabled', true);
    expect(dialog()?.textContent).toContain('there is nothing to back up');
    // What can't be read can't be copied aside, so a second question comes first (ETH-309).
    expect(dialog()?.textContent).not.toContain('keeps a copy');
    await user.click(confirmButton());
    expect(screen.getByRole('alertdialog', { name: 'Replace the old save without a copy?' })).not.toBeNull();
    expect(useProfileStore.getState().status).toBe('failed');
    expect(store.data).toBeNull();
    expect(workers).toHaveLength(1);
  });
});
