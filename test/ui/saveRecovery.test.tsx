// @vitest-environment jsdom
/**
 * A save that can't be loaded (ETH-309): the window at startup and each of its choices, nothing
 * written before one, and the old save copied aside before the first write.
 */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeSave, encodeSave, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { downloadTextFile, readTextFile } from '../../src/platform/files';
import { MemorySaveStore } from '../../src/platform';
import { emptyRunResult, InlineHost, validateGame } from '../../src/sim';
import { App } from '../../src/ui/App';
import { SaveOptions } from '../../src/ui/shell/SaveOptions';
import { bindSaveStore, resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { richProfile } from '../meta/richProfile';

vi.mock('../../src/platform/files', () => ({ downloadTextFile: vi.fn(), readTextFile: vi.fn() }));

/** Records each write in order, and can be made to fail either kind. */
class LoggedStore extends MemorySaveStore {
  readonly log: string[] = [];
  failCopy = false;
  failWrite = false;
  override save(data: string): Promise<void> {
    this.log.push('save');
    return this.failWrite ? Promise.reject(new Error('disk full')) : super.save(data);
  }
  override keepOriginal(data: string): Promise<void> {
    this.log.push('keep');
    return this.failCopy ? Promise.reject(new Error('no room')) : super.keepOriginal(data);
  }
}

validateGame();
const rich = richProfile();

/** The rich save with its run history damaged. */
function damagedSave(...keys: string[]): string {
  const envelope = JSON.parse(encodeSave(rich, 5)) as { slices: Record<string, { data: unknown }> };
  for (const key of keys.length > 0 ? keys : ['history']) (envelope.slices[key] as { data: unknown }).data = null;
  return JSON.stringify(envelope);
}
const NEWER = '{"format":"ethuathia.save","version":99}';
const backupText = () => encodeSave({ ...newProfile(), currencies: { renown: 42, trophies: 0, fragments: 0, favor: {} } }, 6);

async function launch(store: MemorySaveStore = new LoggedStore(damagedSave())) {
  const createSaveStore = () => store;
  const createHost = () => new InlineHost();
  const view = render(<App createHost={createHost} createSaveStore={createSaveStore} seed={11} />);
  await act(async () => undefined);
  return { view, user: userEvent.setup() };
}

const dialog = () => screen.queryByRole('alertdialog');
const box = () => screen.getByRole('alertdialog');
const press = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(screen.getByRole('button', { name }));
const banner = () => screen.queryByRole('button', { name: 'Choose what to do' });
const stored = (store: MemorySaveStore): Profile => {
  const decoded = decodeSave(store.data ?? '');
  if (!decoded.ok) throw new Error(decoded.error);
  return decoded.profile;
};
/** Everything that asks for a save: the timer's save, a forced one, and the window closing. */
const trySaving = () =>
  act(async () => {
    useProfileStore.getState().applyRunResult(emptyRunResult('victory'));
    await useProfileStore.getState().save();
    await useProfileStore.getState().save(true);
    await useProfileStore.getState().retrySave();
    window.dispatchEvent(new Event('beforeunload'));
    window.dispatchEvent(new Event('pagehide'));
  });

beforeEach(() => {
  localStorage.clear();
  resetProfileStore();
  vi.mocked(downloadTextFile).mockClear();
  useSimStore.getState().reset();
  useUiStore.setState({ openWindow: null, startOverOpen: false, selected: null });
  useRunStore.setState({ pastRun: null, report: null, restartAt: null, summaryOpen: false, startError: null });
});

afterEach(() => {
  cleanup();
  resetProfileStore();
});

describe('the window for a save that cannot be loaded (ETH-309)', () => {
  it('opens at startup, says why and that nothing is saved, and offers every choice', async () => {
    const store = new LoggedStore(damagedSave());
    const { user } = await launch(store);
    const window_ = screen.getByRole('alertdialog', { name: 'Your save could not be loaded' });
    for (const words of ['"history" data', 'has not been touched', 'Nothing is being saved', 'keeps a copy']) {
      expect(window_.textContent).toContain(words);
    }
    const names = within(window_).getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(['Load what can be read', 'Import a backup', 'Start over', 'Export the stored save', 'Play without saving']);
    expect(document.activeElement).toBe(within(window_).getByRole('button', { name: 'Load what can be read' }));
    // Escape decides nothing.
    await user.keyboard('{Escape}');
    expect(dialog()).not.toBeNull();
    await press(user, 'Export the stored save');
    expect(vi.mocked(downloadTextFile).mock.calls.at(-1)?.[1]).toBe(damagedSave());
    await trySaving();
    expect(store.log).toEqual([]);
    expect(store.data).toBe(damagedSave());
  });

  it('writes nothing when the game closes or unmounts before a choice', async () => {
    const store = new LoggedStore(damagedSave());
    const { view } = await launch(store);
    await trySaving();
    view.unmount();
    await act(async () => undefined);
    expect(store.log).toEqual([]);
    expect(store.data).toBe(damagedSave());
  });

  it('does not open for a healthy save or a new player', async () => {
    await launch(new LoggedStore(encodeSave(rich, 5)));
    expect(dialog()).toBeNull();
    cleanup();
    resetProfileStore();
    await launch(new LoggedStore());
    expect(dialog()).toBeNull();
    expect(banner()).toBeNull();
  });

  it('names what would start fresh, then loads the rest, copying the old save first', async () => {
    const store = new LoggedStore(damagedSave('currencies', 'upgrades'));
    const { user } = await launch(store);
    await press(user, 'Load what can be read');
    const items = within(box()).getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual([
      'Your Renown, Trophies, Favor and Chart Fragments',
      'Your Town upgrades (what you spent on them is not refunded)',
    ]);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Back' }));
    await press(user, 'Back');
    expect(within(box()).queryByRole('listitem')).toBeNull();
    expect(store.log).toEqual([]);

    await press(user, 'Load what can be read');
    await press(user, 'Load and start these fresh');
    expect(dialog()).toBeNull();
    expect(store.log).toEqual(['keep', 'save']);
    expect(store.original).toBe(damagedSave('currencies', 'upgrades'));
    expect(stored(store)).toEqual({ ...rich, currencies: newProfile().currencies, upgrades: newProfile().upgrades });
    expect(useProfileStore.getState()).toMatchObject({ status: 'ready', error: null, recovery: null, hasOriginal: true });
  });

  it('does not offer to load part of a newer save', async () => {
    await launch(new LoggedStore(NEWER));
    expect(box().textContent).toContain('newer version');
    expect(box().textContent).toContain('No part of it can be loaded on its own.');
    expect(screen.queryByRole('button', { name: 'Load what can be read' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Import a backup' }));
  });

  it('imports a backup from text, refusing a wrong one without writing', async () => {
    const store = new LoggedStore(NEWER);
    const { user } = await launch(store);
    await press(user, 'Import a backup');
    const field = screen.getByRole('textbox', { name: 'Save text' });
    await user.type(field, 'nope');
    await press(user, 'Import text');
    expect(box().textContent).toContain('Import failed: This is not a save');
    expect(store.log).toEqual([]);

    await user.clear(field);
    await user.click(field);
    await user.paste(backupText());
    await press(user, 'Import text');
    expect(dialog()).toBeNull();
    expect(store.log).toEqual(['keep', 'save']);
    expect(store.original).toBe(NEWER);
    expect(stored(store).currencies.renown).toBe(42);
  });

  it('imports a backup from a file', async () => {
    const store = new LoggedStore(damagedSave());
    vi.mocked(readTextFile).mockResolvedValue(backupText());
    const { user } = await launch(store);
    await press(user, 'Import a backup');
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input as HTMLInputElement, new File(['x'], 'backup.json', { type: 'application/json' }));
    expect(dialog()).toBeNull();
    expect(store.original).toBe(damagedSave());
    expect(stored(store).currencies.renown).toBe(42);
  });

  it('starts over through its confirmation, and Cancel comes back', async () => {
    const store = new LoggedStore(damagedSave());
    const { user } = await launch(store);
    await press(user, 'Start over');
    expect(screen.getByRole('alertdialog', { name: 'Start over?' }).textContent).toContain('keeps a copy of it');
    await press(user, 'Cancel');
    expect(screen.getByRole('alertdialog', { name: 'Your save could not be loaded' })).not.toBeNull();
    expect(store.log).toEqual([]);

    await press(user, 'Start over');
    await press(user, 'Delete save and start over');
    expect(dialog()).toBeNull();
    expect(store.log).toEqual(['keep', 'save']);
    expect(store.original).toBe(damagedSave());
    expect(stored(store)).toEqual(newProfile());
  });

  it.each(['load', 'import', 'start over'])('changes nothing when the copy fails: %s', async (choice) => {
    const store = new LoggedStore(damagedSave());
    store.failCopy = true;
    const { user } = await launch(store);
    if (choice === 'load') {
      await press(user, 'Load what can be read');
      await press(user, 'Load and start these fresh');
    } else if (choice === 'import') {
      await press(user, 'Import a backup');
      await user.click(screen.getByRole('textbox', { name: 'Save text' }));
      await user.paste(backupText());
      await press(user, 'Import text');
    } else {
      await press(user, 'Start over');
      await press(user, 'Delete save and start over');
    }
    expect(box().textContent).toContain('Your old save could not be copied aside, so nothing was changed: no room');
    expect(useProfileStore.getState().status).toBe('failed');
    await trySaving();
    expect(store.log).toEqual(['keep']);
    expect(store.data).toBe(damagedSave());
  });

  it('keeps the warning up while playing without saving, and reopens from it', async () => {
    const store = new LoggedStore(damagedSave());
    const { user } = await launch(store);
    expect(banner()).toBeNull();
    await press(user, 'Play without saving');
    expect(dialog()).toBeNull();
    expect(document.body.textContent).toContain('Nothing is being saved: your save could not be loaded.');
    await press(user, 'Descend');
    expect(banner()).not.toBeNull();
    await trySaving();
    expect(store.log).toEqual([]);

    await press(user, 'Choose what to do');
    await press(user, 'Load what can be read');
    expect(box().textContent).toContain('The run in progress ends now, without banking anything.');
    await press(user, 'Load and start these fresh');
    expect(useRunStore.getState().screen).toBe('prepare');
    expect(banner()).toBeNull();
    expect(stored(store).currencies).toEqual(rich.currencies);
  });

  it('says when the choice is loaded but not yet written, and tries again', async () => {
    const store = new LoggedStore(damagedSave());
    store.failWrite = true;
    const { user } = await launch(store);
    await press(user, 'Load what can be read');
    await press(user, 'Load and start these fresh');
    const unwritten = screen.getByRole('alertdialog', { name: 'Your town is not saved yet' });
    expect(unwritten.textContent).toContain('Saving failed: disk full');
    expect(store.data).toBe(damagedSave());
    expect(store.original).toBe(damagedSave());

    store.failWrite = false;
    await press(user, 'Try again');
    expect(dialog()).toBeNull();
    expect(stored(store).currencies).toEqual(rich.currencies);
  });

  it('takes a double click on a choice as one', async () => {
    const store = new LoggedStore(damagedSave());
    const { user } = await launch(store);
    await press(user, 'Load what can be read');
    const button = screen.getByRole('button', { name: 'Load and start these fresh' });
    await act(async () => {
      button.click();
      button.click();
    });
    expect(store.log).toEqual(['keep', 'save']);
  });
});

describe('the kept old save (ETH-309)', () => {
  it('survives a restart and can be exported from Options', async () => {
    const store = new LoggedStore(damagedSave());
    const first = await launch(store);
    await press(first.user, 'Load what can be read');
    await press(first.user, 'Load and start these fresh');
    cleanup();
    resetProfileStore();
    expect(useProfileStore.getState().hasOriginal).toBe(false);

    await act(async () => void (await bindSaveStore(store).loaded));
    render(<SaveOptions />);
    await press(userEvent.setup(), 'Export the kept old save');
    const [name, text] = vi.mocked(downloadTextFile).mock.calls.at(-1) ?? [];
    expect(name).toMatch(/^ethuathia-old-save-.*\.json$/);
    expect(text).toBe(damagedSave());
  });

  it('is not offered when nothing was kept', async () => {
    await act(async () => void (await bindSaveStore(new MemorySaveStore(encodeSave(rich, 5))).loaded));
    render(<SaveOptions />);
    expect(screen.queryByRole('button', { name: 'Export the kept old save' })).toBeNull();
  });

  it('is copied when an import beats a load of a damaged save', async () => {
    const store = new LoggedStore(damagedSave());
    const { loaded } = bindSaveStore(store);
    expect(await useProfileStore.getState().importSave(backupText())).toEqual({ ok: true });
    await loaded;
    expect(store.log).toEqual(['keep', 'save']);
    expect(store.original).toBe(damagedSave());
    expect(useProfileStore.getState().profile.currencies.renown).toBe(42);
  });

  it('is not replaced by a healthy save when Start over beats its load', async () => {
    const store = new LoggedStore(encodeSave(rich, 5));
    const { loaded } = bindSaveStore(store);
    await useProfileStore.getState().hardReset();
    await loaded;
    expect(store.original).toBeNull();
  });
});
