// @vitest-environment jsdom
/**
 * Replacing the stored save (ETH-309): it is read again when the player makes the choice, in case it
 * was changed while the game was open; the writes after that are unconditional; an import ends the
 * run; and what the player is told while and after it is written.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decodeSave, encodeSave, newProfile, SAVE_VERSION } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { MemorySaveStore } from '../../src/platform';
import { InlineHost, validateGame } from '../../src/sim';
import { App } from '../../src/ui/App';
import { bindSaveStore, resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import type { ChoiceOptions, ChoiceResult } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { richProfile } from '../meta/richProfile';

/** A store whose reads and writes can be made to fail, or writes to wait. */
class TestStore extends MemorySaveStore {
  failRead = false;
  failWrite = false;
  gated = false;
  /** The write lands, and then reports an error. */
  failAfter = false;
  writes = 0;
  readonly waiting: (() => void)[] = [];
  override load(): Promise<string | null> {
    return this.failRead ? Promise.reject(new Error('locked')) : super.load();
  }
  override save(data: string): Promise<void> {
    this.writes++;
    if (this.failWrite) return Promise.reject(new Error('disk full'));
    const put = () => super.save(data).then(() => (this.failAfter ? Promise.reject(new Error('flush failed')) : undefined));
    if (!this.gated) return put();
    return new Promise((resolve, reject) => this.waiting.push(() => void put().then(resolve, reject)));
  }
}

/** Lets every held write through, including those queued behind it. */
async function release(store: TestStore) {
  store.gated = false;
  await act(async () => {
    while (store.waiting.length > 0) store.waiting.shift()?.();
  });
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
const NEWER = JSON.stringify({ ...(JSON.parse(BACKUP) as object), version: SAVE_VERSION + 1 });
const CHANGED = 'The stored save has changed since the game started, so nothing was changed.';
const NOW_READS = 'The stored save couldn’t be read when the game started, but it can now.';
const REOPEN = 'Close the game and open it again';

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
  useUiStore.setState({ openWindow: null, startOverOpen: false, selected: null, justImported: false, importWriting: null, importNotice: null });
  useRunStore.setState({ pastRun: null, report: null, restartAt: null, summaryOpen: false, startError: null });
});

afterEach(() => {
  cleanup();
  resetProfileStore();
});

const refusal = (result: ChoiceResult) => (result.ok ? '' : result.error);
const renownIn = (text: string | null) => {
  const decoded = decodeSave(text ?? '');
  return decoded.ok ? decoded.profile.currencies.renown : null;
};
const spend = (renown: number) => useProfileStore.setState((s) => ({ profile: { ...s.profile, currencies: { ...s.profile.currencies, renown } }, dirty: true }));

describe('choosing after a failed load, when the startup text is held (ETH-309)', () => {
  it.each(names)('copies it and goes on while the stored text is the same: %s', async (name) => {
    const store = await failedStore();
    expect(await act(() => CHOICES[name]())).toEqual({ ok: true });
    expect(store.original).toBe(DAMAGED);
    expect(state().status).toBe('ready');
  });

  it.each(
    names.flatMap((name) =>
      [
        ['loads cleanly', REPAIRED],
        ['is damaged otherwise', OTHER_DAMAGED],
        ['is from a newer game', NEWER],
      ].map(([how, text]) => [name, how as string, text as string] as const),
    ),
  )('changes nothing when the stored text differs: %s, it %s', async (name, _how, text) => {
    const store = await failedStore();
    store.data = text;
    const result = await act(() => CHOICES[name]());
    expect(result).toMatchObject({ ok: false, unchanged: true });
    expect(refusal(result)).toContain(CHANGED);
    expect(refusal(result)).toContain(REOPEN);
    expect(store.data).toBe(text);
    expect(store.original).toBeNull();
    expect(state().status).toBe('failed');
  });

  it.each(names)('is read again even after a copy was made: %s', async (name) => {
    const store = await failedStore();
    await act(() => state().keepOriginal());
    store.data = REPAIRED;
    expect(await act(() => CHOICES[name]())).toMatchObject({ ok: false, unchanged: true });
    expect(store.data).toBe(REPAIRED);
    expect(store.original).toBe(DAMAGED);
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

describe('choosing after a save that couldn’t be read at launch (ETH-309)', () => {
  async function unreadStore(stored: string): Promise<TestStore> {
    const store = new TestStore(stored);
    store.failRead = true;
    await act(async () => void (await bindSaveStore(store).loaded));
    return store;
  }
  const choices = {
    import: (options?: ChoiceOptions) => state().importSave(BACKUP, options),
    'start over': (options?: ChoiceOptions) => state().hardReset(options),
  };
  const both = Object.keys(choices) as (keyof typeof choices)[];

  it.each(both)('changes nothing once it loads cleanly, and asks to reopen: %s', async (name) => {
    const store = await unreadStore(REPAIRED);
    store.failRead = false;
    const result = await act(() => choices[name]());
    expect(result).toMatchObject({ ok: false, unchanged: true });
    expect(refusal(result)).toContain(NOW_READS);
    expect(refusal(result)).toContain('close the game and open it again');
    expect(store.data).toBe(REPAIRED);
    expect(store.original).toBeNull();
  });

  it.each(both)('copies it and goes on if it now reads but doesn’t load: %s', async (name) => {
    const store = await unreadStore(DAMAGED);
    store.failRead = false;
    expect(await act(() => choices[name]())).toEqual({ ok: true });
    expect(store.original).toBe(DAMAGED);
  });

  it.each(both)('asks before losing it while it still can’t be read: %s', async (name) => {
    const store = await unreadStore(DAMAGED);
    expect(await act(() => choices[name]())).toMatchObject({ ok: false, unreadable: true });
    expect(store.data).toBe(DAMAGED);
    expect(await act(() => choices[name]({ loseUnreadable: true }))).toEqual({ ok: true });
    expect(store.data).not.toBe(DAMAGED);
    expect(store.original).toBeNull();
  });

  it('leaves an earlier kept copy alone when the old file is lost and an autosave is queued', async () => {
    const store = new TestStore(DAMAGED);
    store.original = OTHER_DAMAGED;
    store.failRead = true;
    await act(async () => void (await bindSaveStore(store).loaded));
    store.gated = true;
    let first: Promise<ChoiceResult> | undefined;
    let queued: Promise<void> | undefined;
    await act(async () => {
      first = state().hardReset({ loseUnreadable: true });
    });
    // What can be read by now is the game's own new save, never a thing to keep.
    store.failRead = false;
    act(() => spend(7));
    await act(async () => {
      queued = state().save();
    });
    await release(store);
    await act(async () => void (await Promise.all([first, queued])));
    expect(store.original).toBe(OTHER_DAMAGED);
    expect(renownIn(store.data)).toBe(7);
    expect(state()).toMatchObject({ error: null, dirty: false });
  });
});

describe('choosing while the save is still loading (ETH-309)', () => {
  /** A store whose first read never answers. */
  class SlowStore extends TestStore {
    private asked = false;
    override load(): Promise<string | null> {
      if (this.asked) return super.load();
      this.asked = true;
      return new Promise(() => undefined);
    }
  }

  it.each([
    ['a save that loads is not copied', REPAIRED, null],
    ['one that doesn’t load is copied', DAMAGED, DAMAGED],
  ])('%s', async (_name, stored, kept) => {
    const store = new SlowStore(stored);
    act(() => void bindSaveStore(store));
    expect(await act(() => state().hardReset())).toEqual({ ok: true });
    expect(store.original).toBe(kept);
  });
});

describe('writing what was chosen (ETH-309)', () => {
  /** Makes a choice whose first write is held. */
  async function held(choice: () => Promise<ChoiceResult> = CHOICES.load) {
    const store = await failedStore();
    store.gated = true;
    let first: Promise<ChoiceResult> | undefined;
    await act(async () => {
      first = choice();
    });
    return { store, first: first as Promise<ChoiceResult> };
  }

  /** Later saves reach the store, and no error is left. */
  async function savesStillWork(store: TestStore) {
    act(() => spend(31));
    await act(() => state().save());
    expect(renownIn(store.data)).toBe(31);
    expect(state()).toMatchObject({ error: null, dirty: false });
    expect(store.original).toBe(DAMAGED);
  }

  it('writes an autosave queued behind the first write', async () => {
    const { store, first } = await held();
    act(() => spend(7));
    let queued: Promise<void> | undefined;
    await act(async () => {
      queued = state().save();
    });
    await release(store);
    await act(async () => void (await Promise.all([first, queued])));
    expect(renownIn(store.data)).toBe(7);
    await savesStillWork(store);
  });

  it.each([
    ['a second import', () => state().importSave(REPAIRED), 9999],
    ['Start over', () => state().hardReset(), newProfile().currencies.renown],
  ])('stores the last choice: %s during a slow first write', async (_name, again, renown) => {
    const { store, first } = await held(CHOICES.import);
    let second: Promise<ChoiceResult> | undefined;
    await act(async () => {
      second = again();
    });
    await release(store);
    expect(await act(() => Promise.all([first, second]))).toEqual([{ ok: true }, { ok: true }]);
    expect(renownIn(store.data)).toBe(renown);
    await savesStillWork(store);
  });

  it.each(names)('tries again after a write that landed but reported an error: %s', async (name) => {
    const store = await failedStore();
    store.failAfter = true;
    await act(() => CHOICES[name]());
    expect(state().error).toContain('flush failed');
    store.failAfter = false;
    expect(await act(() => state().retrySave())).toEqual({ ok: true });
    await savesStillWork(store);
  });

  it('retries without reading again, even over a file repaired since', async () => {
    const store = await failedStore();
    store.failWrite = true;
    await act(() => state().recoverSave());
    store.failWrite = false;
    store.data = REPAIRED;
    expect(await act(() => state().retrySave())).toEqual({ ok: true });
    expect(store.data).not.toBe(REPAIRED);
    expect(store.original).toBe(DAMAGED);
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

describe('an import from the Save section onto slow storage (ETH-309)', () => {
  const WRITING = 'Writing the imported save…';
  const tab = () => screen.getByRole('tab', { selected: true }).textContent;
  const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name: new RegExp(`^${name}`) });
  const openTab = (user: User, name: string) => user.click(screen.getByRole('tab', { name }));

  async function importing() {
    const store = new TestStore(encodeSave(newProfile(), 5));
    const { user } = await launch(store);
    await openTab(user, 'Options');
    const before = textBox();
    store.gated = true;
    await importText(user, BACKUP);
    return { store, user, before };
  }

  it('rebuilds the camp at once, says it is writing and holds the import controls', async () => {
    const { store, user, before } = await importing();
    expect(textBox()).not.toBe(before);
    expect(tab()).toBe('Options');
    expect(status()).toContain(WRITING);
    expect(status()).not.toContain('Save imported');
    await user.click(textBox());
    await user.paste(REPAIRED);
    expect(button('Import text').disabled).toBe(true);
    expect(button('Import from file').disabled).toBe(true);

    await release(store);
    expect(status()).toContain('Save imported.');
    expect(status()).not.toContain(WRITING);
    expect(button('Import text').disabled).toBe(false);
    expect(renownIn(store.data)).toBe(rich.currencies.renown);
  });

  it('says why when the slow write fails', async () => {
    const { store } = await importing();
    store.failAfter = true;
    await release(store);
    expect(status()).toContain('Save imported, but it isn’t saved yet. Saving failed: flush failed');
  });

  it('says nothing later, and moves nobody, once the player has descended', async () => {
    const { store, user } = await importing();
    await press(user, 'Descend');
    await release(store);
    expect(useRunStore.getState().screen).toBe('run');
    expect(useUiStore.getState().justImported).toBe(false);
    act(() => useUiStore.getState().setOpenWindow('options'));
    expect(status()).not.toContain('Save imported');
    expect(status()).not.toContain(WRITING);
  });

  it.each(['before', 'after'])('keeps a player on the tab they went to, and drops the outcome: released %s the next visit', async (when) => {
    const { store, user } = await importing();
    await openTab(user, 'Embark');
    if (when === 'before') await release(store);
    expect(tab()).toContain('Embark');
    await openTab(user, 'Options');
    if (when === 'after') {
      expect(status()).toContain(WRITING);
      await release(store);
    }
    expect(status()).not.toContain('Save imported');
    expect(status()).not.toContain(WRITING);
  });

  it('drops the outcome after a visit elsewhere once it was said', async () => {
    const { store, user } = await importing();
    await release(store);
    await openTab(user, 'Embark');
    await openTab(user, 'Options');
    expect(status()).not.toContain('Save imported');
  });

  it('says nothing about it after Start over', async () => {
    const { store, user } = await importing();
    await press(user, 'Start over');
    await press(user, 'Delete save and start over');
    await release(store);
    await openTab(user, 'Options');
    expect(status()).not.toContain('Save imported');
    expect(status()).not.toContain(WRITING);
    expect(renownIn(store.data)).toBe(newProfile().currencies.renown);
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
