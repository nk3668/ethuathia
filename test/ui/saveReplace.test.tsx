// @vitest-environment jsdom
/**
 * Replacing the stored save (ETH-309): it is read again first, in case it was changed while the game
 * was open; an import ends the run; and what the player is told while and after it is written.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decodeSave, encodeSave, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { MemorySaveStore } from '../../src/platform';
import { InlineHost, validateGame } from '../../src/sim';
import { App } from '../../src/ui/App';
import { bindSaveStore, resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { richProfile } from '../meta/richProfile';

/** A store whose reads and writes can be made to fail, or writes to wait. */
class TestStore extends MemorySaveStore {
  failRead = false;
  failWrite = false;
  gated = false;
  writes = 0;
  readonly waiting: (() => void)[] = [];
  override load(): Promise<string | null> {
    return this.failRead ? Promise.reject(new Error('locked')) : super.load();
  }
  override save(data: string): Promise<void> {
    this.writes++;
    if (this.failWrite) return Promise.reject(new Error('disk full'));
    if (!this.gated) return super.save(data);
    return new Promise((resolve) => this.waiting.push(() => void super.save(data).then(resolve)));
  }
}

validateGame();
const rich = richProfile();

function broken(change: (slices: Record<string, { data: unknown } | undefined>) => void): string {
  const envelope = JSON.parse(encodeSave(rich, 5)) as { slices: Record<string, { data: unknown } | undefined> };
  change(envelope.slices);
  return JSON.stringify(envelope);
}
const DAMAGED = broken((s) => void (s.history = { data: null }));
const OTHER_DAMAGED = broken((s) => void (s.mastery = { data: null }));
const REPAIRED = encodeSave({ ...rich, currencies: { ...rich.currencies, renown: 9999 } }, 8);
const BACKUP = encodeSave(rich, 6);
const CHANGED = 'The stored save has changed since the game started, and it can now be loaded.';

async function failedStore(text = DAMAGED): Promise<TestStore> {
  const store = new TestStore(text);
  await act(async () => void (await bindSaveStore(store).loaded));
  return store;
}

const state = () => useProfileStore.getState();
const CHOICES = {
  load: () => state().recoverSave(),
  import: () => state().importSave(BACKUP),
  'start over': () => state().hardReset(),
};
const names = Object.keys(CHOICES) as (keyof typeof CHOICES)[];

async function launch(store: TestStore) {
  const hosts: InlineHost[] = [];
  const createHost = () => {
    const host = new InlineHost();
    hosts.push(host);
    return host;
  };
  const createSaveStore = () => store;
  render(<App createHost={createHost} createSaveStore={createSaveStore} seed={11} />);
  await act(async () => undefined);
  return { hosts, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;
const press = (user: User, name: string) => user.click(screen.getByRole('button', { name }));
const dialog = () => screen.queryByRole('alertdialog');
const textBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Save text' });
const status = () => screen.getAllByRole('status').map((el) => el.textContent).join(' | ');
const ENDS = 'Importing ends the run in progress, without banking anything.';

async function importText(user: User, text: string) {
  await user.clear(textBox());
  await user.click(textBox());
  await user.paste(text);
  await press(user, 'Import text');
}

beforeEach(() => {
  localStorage.clear();
  resetProfileStore();
  useSimStore.getState().reset();
  useUiStore.setState({ openWindow: null, startOverOpen: false, selected: null, justImported: false });
  useRunStore.setState({ pastRun: null, report: null, restartAt: null, summaryOpen: false, startError: null });
});

afterEach(() => {
  cleanup();
  resetProfileStore();
});

describe('a stored save changed while the game is open (ETH-309)', () => {
  it.each(names)('is left alone once it loads cleanly: %s', async (name) => {
    const store = await failedStore();
    store.data = REPAIRED;
    const result = await act(() => CHOICES[name]());
    expect(result).toMatchObject({ ok: false, unchanged: true });
    expect(result.ok ? '' : result.error).toContain(CHANGED);
    expect(result.ok ? '' : result.error).toContain('close the game and open it again');
    expect(store.data).toBe(REPAIRED);
    expect(store.original).toBeNull();
    expect(state().status).toBe('failed');
  });

  it.each(names)('is read again even after a copy was made: %s', async (name) => {
    const store = await failedStore();
    await act(() => state().keepOriginal());
    store.data = REPAIRED;
    expect(await act(() => CHOICES[name]())).toMatchObject({ ok: false, unchanged: true });
    expect(store.data).toBe(REPAIRED);
  });

  it.each(names)('has its present text copied if it still doesn’t load: %s', async (name) => {
    const store = await failedStore();
    store.data = OTHER_DAMAGED;
    expect(await act(() => CHOICES[name]())).toEqual({ ok: true });
    expect(store.original).toBe(OTHER_DAMAGED);
  });

  it.each(names)('has the startup text copied if nothing is stored any more: %s', async (name) => {
    const store = await failedStore();
    store.data = null;
    expect(await act(() => CHOICES[name]())).toEqual({ ok: true });
    expect(store.original).toBe(DAMAGED);
  });

  it.each(names)('has the startup text copied if it can’t be read now: %s', async (name) => {
    const store = await failedStore();
    store.failRead = true;
    expect(await act(() => CHOICES[name]())).toEqual({ ok: true });
    expect(store.original).toBe(DAMAGED);
    expect(state()).toMatchObject({ status: 'ready', unreadable: false });
  });

  it('is checked again when a failed write is tried again', async () => {
    const store = await failedStore();
    store.failWrite = true;
    await act(() => state().recoverSave());
    store.failWrite = false;
    store.data = REPAIRED;
    const result = await act(() => state().retrySave());
    expect(result.ok ? '' : result.error).toContain(CHANGED);
    expect(store.data).toBe(REPAIRED);

    store.data = OTHER_DAMAGED;
    expect(await act(() => state().retrySave())).toEqual({ ok: true });
    expect(store.original).toBe(OTHER_DAMAGED);
    // Replaced now, so later writes go straight through.
    store.data = REPAIRED;
    expect(await act(() => state().retrySave())).toEqual({ ok: true });
  });

  it('is said in the window, which stays', async () => {
    const store = new TestStore(DAMAGED);
    const { user } = await launch(store);
    store.data = REPAIRED;
    await press(user, 'Load what can be read');
    await press(user, 'Load and start these fresh');
    expect(screen.getByRole('alertdialog').textContent).toContain(CHANGED);
    expect(store.data).toBe(REPAIRED);
  });
});

describe('importing from the Save section (ETH-309)', () => {
  /** Starts a real run, then opens the Options window over it. */
  async function running(user: User) {
    await press(user, 'Descend');
    act(() => useUiStore.getState().setOpenWindow('options'));
  }

  const profileOf = (): Profile => state().profile;

  it.each([
    ['the blank town after a failed load', DAMAGED],
    ['a healthy game', encodeSave(newProfile(), 5)],
  ])('ends a run on %s, so it can’t land on the imported town', async (_name, stored) => {
    const store = new TestStore(stored);
    const { user, hosts } = await launch(store);
    if (stored === DAMAGED) await press(user, 'Play without saving');
    await running(user);
    expect(document.body.textContent).toContain(ENDS);
    const old = hosts[0] as InlineHost;

    await importText(user, BACKUP);
    expect(useRunStore.getState().screen).toBe('prepare');
    // Plays the old run to its end, if anything is left of it: a disposed host has none.
    await act(async () => {
      try {
        old.send({ type: 'retreat' });
        old.run(5000);
      } catch (error) {
        expect(String(error)).toContain('No run has been started');
      }
    });
    expect(profileOf().adventurers).toEqual(rich.adventurers);
    expect(profileOf().history).toEqual(rich.history);
    // The camp is built afresh, on Options, where the outcome is said.
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Options');
    expect(status()).toContain('Save imported.');
    expect(document.body.textContent).not.toContain(ENDS);
  });

  it.each([
    ['is not a save', 'nope', 'This is not a save'],
    ['can’t go ahead', BACKUP, CHANGED],
  ])('leaves the run going when the import %s', async (_name, text, why) => {
    const store = new TestStore(DAMAGED);
    const { user, hosts } = await launch(store);
    await press(user, 'Play without saving');
    await running(user);
    store.data = REPAIRED;
    await importText(user, text);
    expect(status()).toContain(why);
    expect(useRunStore.getState().screen).toBe('run');
    expect(hosts).toHaveLength(1);
  });

  it('rebuilds the camp after an import made there', async () => {
    const { user } = await launch(new TestStore(encodeSave(newProfile(), 5)));
    await user.click(screen.getByRole('tab', { name: 'Options' }));
    const before = textBox();
    expect(document.body.textContent).not.toContain(ENDS);
    await importText(user, BACKUP);
    expect(textBox()).not.toBe(before);
    expect(textBox().value).toBe('');
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Options');
  });

  it('says when it is imported but not saved yet, and why', async () => {
    const store = new TestStore(encodeSave(newProfile(), 5));
    const { user } = await launch(store);
    await user.click(screen.getByRole('tab', { name: 'Options' }));
    store.failWrite = true;
    await importText(user, BACKUP);
    expect(status()).toContain('Save imported, but it isn’t saved yet. Saving failed: disk full');
    expect(status()).not.toContain('Save imported.');

    store.failWrite = false;
    await act(() => state().save());
    expect(status()).toContain('Save imported.');
  });
});

describe('the recovery window while it writes (ETH-309)', () => {
  it.each(['load', 'import'])('stays up until the write settles: %s', async (choice) => {
    const store = new TestStore(DAMAGED);
    store.gated = true;
    const { user } = await launch(store);
    if (choice === 'load') {
      await press(user, 'Load what can be read');
      await press(user, 'Load and start these fresh');
    } else {
      await press(user, 'Import a backup');
      await user.click(textBox());
      await user.paste(BACKUP);
      await press(user, 'Import text');
    }
    const box = screen.getByRole('alertdialog', { name: 'Writing your save' });
    expect(within(box).getByRole('status').textContent).toBe('Writing the new save…');
    expect(within(box).getByRole('button')).toHaveProperty('disabled', true);
    await act(async () => store.waiting[0]?.());
    expect(dialog()).toBeNull();
  });

  it('names the sections the save doesn’t hold apart from the damaged ones', async () => {
    const text = broken((s) => {
      delete s.adventurers;
      delete s.currencies;
      s.settings = { data: null };
    });
    const decoded = decodeSave(text);
    expect(decoded.ok ? null : decoded.recovery?.missing).toEqual(['currencies', 'adventurers']);
    // A roster the save lacks reuses no id the history names, either.
    expect(decoded.ok ? 0 : decoded.recovery?.profile.adventurers.nextId).toBe(3);

    const { user } = await launch(new TestStore(text));
    await press(user, 'Load what can be read');
    const lists = within(screen.getByRole('alertdialog'))
      .getAllByRole('list')
      .map((list) => within(list).getAllByRole('listitem').map((li) => li.textContent));
    expect(lists).toEqual([['Your auto-restart setting'], ['Your Renown, Trophies, Favor and Chart Fragments', 'Your roster and graveyard']]);
    expect(screen.getByRole('alertdialog').textContent).toContain('The save holds nothing for these');
    expect(screen.getByRole('alertdialog').textContent).toContain('Everything not listed here loads from the save.');
  });
});

describe('the second half of a double click (ETH-309)', () => {
  const cases = [
    ['Load what can be read', 'Load and start these fresh'],
    ['Start over', 'Delete save and start over'],
  ] as const;

  it.each(cases)('after %s does not confirm; the keyboard still does', async (open, confirm) => {
    const store = new TestStore(DAMAGED);
    const { user } = await launch(store);
    await press(user, open);
    const button = screen.getByRole('button', { name: confirm });
    await act(async () => void fireEvent.click(button, { detail: 2 }));
    expect(store.writes).toBe(0);
    expect(store.original).toBeNull();

    button.focus();
    await user.keyboard('{Enter}');
    expect(store.writes).toBe(1);
  });
});
