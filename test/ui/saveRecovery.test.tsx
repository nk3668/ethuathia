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
import { SaveRecoveryDialog } from '../../src/ui/shell/SaveRecoveryDialog';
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
const uploadBackup = (user: ReturnType<typeof userEvent.setup>) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) throw new Error('Expected a backup file input');
  return user.upload(input, new File(['x'], 'backup.json', { type: 'application/json' }));
};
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
    for (const words of ['Parts of your save are damaged', 'Detail for a bug report', '"history" data', 'has not been touched', 'Nothing is being saved', 'keeps a copy']) {
      expect(window_.textContent).toContain(words);
    }
    const names = within(window_).getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(['Load what can be read', 'Import a backup', 'Start over', 'Export the stored save']);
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
    expect(box().textContent).toContain('made by a newer version of the game. Update the game to open it.');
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
    vi.mocked(readTextFile).mockResolvedValueOnce(backupText());
    const { user } = await launch(store);
    await press(user, 'Import a backup');
    await uploadBackup(user);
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

  /** Makes one of the window's three choices, up to the point where the old save is replaced. */
  async function choose(user: ReturnType<typeof userEvent.setup>, choice: string) {
    if (choice === 'load') {
      await press(user, 'Load what can be read');
      await press(user, 'Load and start these fresh');
    } else if (choice === 'import') {
      await press(user, 'Import a backup');
      await user.click(screen.getByRole('textbox', { name: 'Save text' }));
      await user.clear(screen.getByRole('textbox', { name: 'Save text' }));
      await user.paste(backupText());
      await press(user, 'Import text');
    } else {
      await press(user, 'Start over');
      await press(user, 'Delete save and start over');
    }
  }
  const asked = () => screen.getByRole('alertdialog', { name: 'Replace the old save without a copy?' });

  it.each(['load', 'import', 'start over'])('asks when the copy fails, and keeping the old save changes nothing: %s', async (choice) => {
    const store = new LoggedStore(damagedSave());
    store.failCopy = true;
    const { user } = await launch(store);
    await choose(user, choice);
    expect(asked().textContent).toContain('No copy of the old save could be kept');
    expect(asked().textContent).toContain('lost for good');
    expect(asked().textContent).not.toContain('can’t be read');
    expect(document.activeElement).toBe(keepButton());
    vi.mocked(downloadTextFile).mockClear();
    await user.click(within(asked()).getByRole('button', { name: 'Export the stored save' }));
    expect(vi.mocked(downloadTextFile).mock.calls.at(-1)?.[1]).toBe(damagedSave());
    await user.click(keepButton());
    expect(screen.getByRole('alertdialog', { name: 'Your save could not be loaded' })).not.toBeNull();
    expect(box().textContent).toContain('can’t keep a copy');
    expect(box().textContent).not.toContain('keeps a copy');
    expect(useProfileStore.getState().status).toBe('failed');
    await trySaving();
    expect(store.log).toEqual(['keep']);
    expect(store.data).toBe(damagedSave());
  });

  it.each(['load', 'import', 'start over'])('goes ahead without a copy once confirmed: %s', async (choice) => {
    const store = new LoggedStore(damagedSave());
    store.failCopy = true;
    const { user } = await launch(store);
    await choose(user, choice);
    await user.click(loseButton());
    expect(dialog()).toBeNull();
    expect(useProfileStore.getState()).toMatchObject({ status: 'ready', noCopy: false, hasOriginal: false });
    expect(store.original).toBeNull();
    expect(store.log.filter((entry) => entry === 'save')).toEqual(['save']);
    expect(store.data).not.toBe(damagedSave());
  });

  it.each(['load', 'import', 'start over'])('keeps the copy if it works when tried again: %s', async (choice) => {
    const store = new LoggedStore(damagedSave());
    store.failCopy = true;
    const { user } = await launch(store);
    await choose(user, choice);
    store.failCopy = false;
    await user.click(loseButton());
    expect(dialog()).toBeNull();
    expect(store.original).toBe(damagedSave());
    expect(store.log).toEqual(['keep', 'keep', 'save']);
  });

  it.each(['load', 'import', 'start over'])('refuses a changed save even once confirmed: %s', async (choice) => {
    const store = new LoggedStore(damagedSave());
    store.failCopy = true;
    const { user } = await launch(store);
    await choose(user, choice);
    store.data = encodeSave(rich, 9);
    await user.click(loseButton());
    expect(box().textContent).toContain('has changed since the game started');
    expect(store.data).toBe(encodeSave(rich, 9));
    expect(useProfileStore.getState().status).toBe('failed');
  });

  it('can’t be dismissed, and no key gets past it', async () => {
    const store = new LoggedStore(damagedSave());
    const { user } = await launch(store);
    expect(screen.queryByRole('button', { name: /without saving/ })).toBeNull();
    const main = document.querySelector('main');
    expect(main?.closest('[inert]')).not.toBeNull();
    // The top bar is the element before it.
    expect(main?.previousElementSibling?.closest('[inert]')).not.toBeNull();
    // With focus lost from the dialog, the keys reach the window: none may act.
    (document.activeElement as HTMLElement).blur();
    for (const key of ['{Escape}', '?', ' ', '1', 'i', 'c', 'm', 'p', '{Enter}']) await user.keyboard(key);
    expect(useUiStore.getState()).toMatchObject({ helpOpen: false, openWindow: null, startOverOpen: false });
    expect(useRunStore.getState().screen).toBe('prepare');
    expect(dialog()).not.toBeNull();
    expect(store.log).toEqual([]);
  });

  it('holds over a run begun while the save was still loading, and ends it with the choice', async () => {
    let answer: (text: string) => void = () => undefined;
    const store = new LoggedStore(damagedSave());
    const load = store.load.bind(store);
    let first = true;
    store.load = () => {
      if (!first) return load();
      first = false;
      return new Promise((resolve) => (answer = resolve));
    };
    const { user } = await launch(store);
    await press(user, 'Descend');
    await act(async () => answer(damagedSave()));
    const speed = useSimStore.getState().speed;
    (document.activeElement as HTMLElement).blur();
    for (const key of [' ', '3', '?', 'p']) await user.keyboard(key);
    expect(useSimStore.getState().speed).toBe(speed);
    expect(useUiStore.getState().helpOpen).toBe(false);
    await press(user, 'Load what can be read');
    expect(box().textContent).toContain('The run in progress ends now, without banking anything.');
    await press(user, 'Load and start these fresh');
    expect(useRunStore.getState().screen).toBe('prepare');
    expect(dialog()).toBeNull();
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

describe('in-flight save recovery and unwritten retry guards (ETH-440)', () => {
  it.each(['Escape', 'Back'])('discards a pending file import after %s even if Import reopens', async (exit) => {
    const store = new LoggedStore(damagedSave());
    const gate = deferred<string>();
    vi.mocked(readTextFile).mockReturnValueOnce(gate.promise);
    const { user } = await launch(store);
    await press(user, 'Import a backup');
    await uploadBackup(user);
    if (exit === 'Escape') await user.keyboard('{Escape}');
    else await press(user, 'Back');
    await press(user, 'Import a backup');

    await act(async () => gate.resolve(backupText()));
    expect(store.log).toEqual([]);
    expect(store.data).toBe(damagedSave());
    expect(screen.getByRole('alertdialog', { name: 'Import a backup' })).toBeTruthy();
  });

  it.each(['file', 'text'])('lets a newer %s attempt supersede a pending file read', async (source) => {
    const store = new LoggedStore(damagedSave());
    const gate = deferred<string>();
    vi.mocked(readTextFile).mockReturnValueOnce(gate.promise);
    const { user } = await launch(store);
    await press(user, 'Import a backup');
    await uploadBackup(user);

    if (source === 'file') {
      vi.mocked(readTextFile).mockRejectedValueOnce(new Error('read failed'));
      await uploadBackup(user);
    } else {
      await user.click(screen.getByRole('textbox', { name: 'Save text' }));
      await user.paste(NEWER);
      await press(user, 'Import text');
    }

    const error = screen.getByRole('alert').textContent;
    expect(error).toContain(source === 'file' ? 'The selected file could not be read' : 'Import failed');
    await act(async () => gate.resolve(backupText()));
    expect(screen.getByRole('alert').textContent).toBe(error);
    expect(store.log).toEqual([]);
  });

  function deferred<T = void>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  it.each(['load', 'import', 'lose'] as const)(
    'ignores Escape while keepOriginal is in flight on %s',
    async (step) => {
      const store = new LoggedStore(damagedSave());
      const gate = deferred();
      let calls = 0;
      const baseKeep = store.keepOriginal.bind(store);
      store.keepOriginal = (data: string) => {
        calls++;
        if (step === 'lose' && calls === 1) return Promise.reject(new Error('no room'));
        return gate.promise.then(() => baseKeep(data));
      };
      const { user } = await launch(store);
      let title: string;
      if (step === 'load') {
        await press(user, 'Load what can be read');
        title = 'Load what can be read?';
        await press(user, 'Load and start these fresh');
      } else if (step === 'import') {
        await press(user, 'Import a backup');
        title = 'Import a backup';
        const field = screen.getByRole('textbox', { name: 'Save text' });
        await user.click(field);
        await user.paste(backupText());
        await press(user, 'Import text');
      } else {
        await press(user, 'Load what can be read');
        await press(user, 'Load and start these fresh');
        title = 'Replace the old save without a copy?';
        await press(user, 'Replace it and lose the old file');
      }

      expect(screen.getByRole('alertdialog', { name: title })).not.toBeNull();
      await user.keyboard('{Escape}');
      expect(screen.getByRole('alertdialog', { name: title })).not.toBeNull();
      expect(screen.queryByRole('alertdialog', { name: 'Your save could not be loaded' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();

      await act(async () => {
        gate.resolve();
        await gate.promise;
      });
      expect(dialog()).toBeNull();
      expect(store.log).toEqual(['keep', 'save']);
    },
  );

  it('disables unwritten buttons while retrySave is in flight and does not reopen after Escape', async () => {
    const store = new LoggedStore(damagedSave());
    store.failWrite = true;
    const { user } = await launch(store);
    await press(user, 'Load what can be read');
    await press(user, 'Load and start these fresh');
    expect(screen.getByRole('alertdialog', { name: 'Your town is not saved yet' })).not.toBeNull();

    const gate = deferred();
    store.save = () => {
      store.log.push('save');
      return gate.promise;
    };
    await press(user, 'Try again');
    const tryAgain = screen.getByRole('button', { name: 'Try again' });
    const skip = screen.getByRole('button', { name: 'Continue without saving' });
    expect((tryAgain as HTMLButtonElement).disabled).toBe(true);
    expect((skip as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('Writing your save');

    await user.keyboard('{Escape}');
    expect(dialog()).toBeNull();

    await act(async () => {
      gate.reject(new Error('still full'));
      await gate.promise.catch(() => undefined);
    });
    expect(dialog()).toBeNull();
  });

  it('re-enables unwritten buttons when retrySave rejects while still open', async () => {
    const store = new LoggedStore(damagedSave());
    store.failWrite = true;
    const { user } = await launch(store);
    await press(user, 'Load what can be read');
    await press(user, 'Load and start these fresh');

    const gate = deferred();
    store.save = () => gate.promise;
    await press(user, 'Try again');
    expect((screen.getByRole('button', { name: 'Try again' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Continue without saving' }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      gate.reject(new Error('still full'));
      await gate.promise.catch(() => undefined);
    });
    expect(screen.getByRole('alertdialog', { name: 'Your town is not saved yet' }).textContent).toContain('still full');
    expect(screen.queryByRole('status')).toBeNull();
    expect((screen.getByRole('button', { name: 'Try again' }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: 'Continue without saving' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('ignores a late retrySave rejection after the game is superseded while mounted', async () => {
    const store = new LoggedStore(encodeSave(rich, 5));
    await act(async () => void (await bindSaveStore(store).loaded));
    const gate = deferred();
    let first = true;
    store.save = () => {
      if (first) {
        first = false;
        return gate.promise;
      }
      return Promise.resolve();
    };
    const onUnwritten = vi.fn();
    render(
      <SaveRecoveryDialog
        unwritten="Saving failed: disk full"
        onUnwritten={onUnwritten}
        writing={false}
        onWriting={vi.fn()}
        onReplaced={vi.fn()}
        onStartOver={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    await press(user, 'Try again');
    let resetPromise!: Promise<unknown>;
    await act(async () => {
      resetPromise = useProfileStore.getState().hardReset();
    });
    await act(async () => {
      gate.reject(new Error('stale failure'));
      await gate.promise.catch(() => undefined);
      await resetPromise;
    });
    expect(onUnwritten).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Try again' }).disabled).toBe(false);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Continue without saving' }).disabled).toBe(false);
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

/** A store whose save can't be read until `readable` is set; then it is `damagedSave()`. */
class UnreadableStore extends LoggedStore {
  readable = false;
  reads = 0;
  override load(): Promise<string | null> {
    this.reads++;
    return this.readable ? super.load() : Promise.reject(new Error('stream did not contain valid UTF-8'));
  }
}

const question = () => screen.queryByRole('group', { name: 'Replace the old save without a copy?' });
const LOSE = 'Replace it and lose the old file';
const loseButton = () => screen.getByRole('button', { name: LOSE });
const keepButton = () => screen.getByRole('button', { name: 'Keep the old save' });

describe('the plain reason in the window (ETH-309)', () => {
  it.each([
    ['damaged', damagedSave(), 'Parts of your save are damaged, so it could not be loaded.', '"history" data'],
    ['newer', NEWER, 'Your save was made by a newer version of the game. Update the game to open it.', 'save format 99'],
    ['not a save', 'nonsense', 'What is stored can’t be read as a save.', 'not valid save text'],
  ])('%s', async (_name, text, plain, technical) => {
    await launch(new LoggedStore(text));
    const [main, detail] = [screen.getByRole('alert').textContent, box().querySelector('p:last-of-type')?.textContent];
    expect(main).toContain(plain);
    expect(main).not.toContain(technical);
    expect(detail).toContain('Detail for a bug report');
    expect(detail).toContain(technical);
    expect(box().textContent).toContain('keeps a copy');
  });

  it('can’t be read at all, and promises no copy', async () => {
    await launch(new UnreadableStore(damagedSave()));
    expect(screen.getByRole('alert').textContent).toContain('Your save file can’t be read at all.');
    expect(box().textContent).toContain('valid UTF-8');
    expect(box().textContent).toContain('can’t keep a copy');
    expect(box().textContent).not.toContain('keeps a copy');
  });
});

describe('a save that can’t be read at all (ETH-309)', () => {
  async function importInWindow(user: ReturnType<typeof userEvent.setup>) {
    await press(user, 'Import a backup');
    await user.clear(screen.getByRole('textbox', { name: 'Save text' }));
    await user.click(screen.getByRole('textbox', { name: 'Save text' }));
    await user.paste(backupText());
    await press(user, 'Import text');
  }

  it('is not replaced by the store without the confirmation', async () => {
    const store = new UnreadableStore(damagedSave());
    await act(async () => void (await bindSaveStore(store).loaded));
    const state = useProfileStore.getState();
    for (const result of [await state.importSave(backupText()), await state.hardReset(), await state.keepOriginal()]) {
      expect(result).toMatchObject({ ok: false, unchanged: true, noCopy: true });
    }
    expect(store.log).toEqual([]);
    expect(await state.importSave(backupText(), { loseOldSave: true })).toEqual({ ok: true });
    expect(store.log).toEqual(['save']);
  });

  it('asks before an import from the window, with the safe answer first', async () => {
    const store = new UnreadableStore(damagedSave());
    const { user } = await launch(store);
    const reads = store.reads;
    await importInWindow(user);
    expect(screen.getByRole('alertdialog', { name: 'Replace the old save without a copy?' }).textContent).toContain('lost for good');
    expect(document.activeElement).toBe(keepButton());
    // Read again before asking, and once more for the export the question offers.
    expect(store.reads).toBe(reads + 2);
    await user.click(keepButton());
    expect(screen.getByRole('alertdialog', { name: 'Your save could not be loaded' })).not.toBeNull();
    expect(store.log).toEqual([]);

    await importInWindow(user);
    await user.click(loseButton());
    expect(dialog()).toBeNull();
    expect(store.log).toEqual(['save']);
    expect(decodeSave(store.data ?? '')).toMatchObject({ ok: true, profile: { currencies: { renown: 42 } } });
  });

  it('asks before Start over, with the safe answer first', async () => {
    const store = new UnreadableStore(damagedSave());
    const { user } = await launch(store);
    await press(user, 'Start over');
    expect(box().textContent).not.toContain('keeps a copy');
    await press(user, 'Delete save and start over');
    expect(document.activeElement).toBe(keepButton());
    await user.click(keepButton());
    expect(screen.getByRole('alertdialog', { name: 'Your save could not be loaded' })).not.toBeNull();
    expect(store.log).toEqual([]);

    await press(user, 'Start over');
    await press(user, 'Delete save and start over');
    await user.click(loseButton());
    expect(dialog()).toBeNull();
    expect(store.log).toEqual(['save']);
  });

  it('asks in the Save section before an import', async () => {
    const store = new UnreadableStore(damagedSave());
    await act(async () => void (await bindSaveStore(store).loaded));
    render(<SaveOptions />);
    const user = userEvent.setup();
    const paste = async () => {
      await user.click(screen.getByRole('textbox', { name: 'Save text' }));
      await user.clear(screen.getByRole('textbox', { name: 'Save text' }));
      await user.paste(backupText());
      await press(user, 'Import text');
    };
    await paste();
    expect(question()?.textContent).toContain('lost for good');
    expect(document.activeElement).toBe(keepButton());
    await user.click(keepButton());
    expect(question()).toBeNull();
    expect(store.log).toEqual([]);

    await paste();
    await user.click(loseButton());
    expect(question()).toBeNull();
    expect(store.log).toEqual(['save']);
    expect(useProfileStore.getState()).toMatchObject({ status: 'ready', noCopy: false });
  });

  it.each(['import', 'start over'])('copies it without asking when the second read works: %s', async (choice) => {
    const store = new UnreadableStore(damagedSave());
    const { user } = await launch(store);
    store.readable = true;
    if (choice === 'import') await importInWindow(user);
    else {
      await press(user, 'Start over');
      await press(user, 'Delete save and start over');
    }
    expect(dialog()).toBeNull();
    expect(store.log).toEqual(['keep', 'save']);
    expect(store.original).toBe(damagedSave());
  });

  it('goes ahead when confirmed although the read now works and the copy fails', async () => {
    const store = new UnreadableStore(damagedSave());
    store.failCopy = true;
    const { user } = await launch(store);
    await importInWindow(user);
    store.readable = true;
    await user.click(loseButton());
    expect(dialog()).toBeNull();
    expect(store.log).toEqual(['keep', 'keep', 'save']);
    expect(store.data).not.toBe(damagedSave());
  });
});
