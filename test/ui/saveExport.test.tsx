// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeSave, encodeSave, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { MemorySaveStore } from '../../src/platform';
import type { AutosaveTarget } from '../../src/platform';
import { downloadTextFile } from '../../src/platform/files';
import { SaveOptions } from '../../src/ui/shell/SaveOptions';
import { bindSaveStore, resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';

vi.mock('../../src/platform/files', () => ({ downloadTextFile: vi.fn(), readTextFile: vi.fn() }));

const quiet: AutosaveTarget = {
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  setInterval: () => 0,
  clearInterval: () => undefined,
};

/** A save from a newer game, spaced unlike `encodeSave`, so a re-encoding would show. */
const BROKEN = '{ "format":"ethuathia.save",  "version":99, "note":"é ✓" }';

const rich = (): Profile => ({ ...newProfile(), currencies: { renown: 321, trophies: 0, fragments: 0, favor: {} } });

beforeEach(() => {
  resetProfileStore();
  vi.mocked(downloadTextFile).mockClear();
});
afterEach(() => {
  cleanup();
  resetProfileStore();
});

const button = (name: 'Export as text' | 'Export to file') => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const textBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Save text' });
const downloaded = () => vi.mocked(downloadTextFile).mock.calls.at(-1)?.[1];
const AS_STORED = 'an export is a copy of it exactly as it is stored';

async function bind(store: MemorySaveStore) {
  await act(async () => void (await bindSaveStore(store, { target: quiet }).loaded));
}

async function expectDisabled(reason: string) {
  for (const name of ['Export as text', 'Export to file'] as const) {
    expect(button(name)).toHaveProperty('disabled', true);
    await act(async () => (button(name).parentElement as HTMLElement).focus());
    expect((await screen.findByRole('tooltip')).textContent).toBe(reason);
    await act(async () => (button(name).parentElement as HTMLElement).blur());
  }
}

describe('exporting from Options (ETH-402)', () => {
  it('exports a loaded save from the profile', async () => {
    const user = userEvent.setup();
    await bind(new MemorySaveStore(encodeSave(rich(), 5)));
    render(<SaveOptions />);

    await user.click(button('Export as text'));
    expect(decodeSave(textBox().value)).toMatchObject({ ok: true, profile: { currencies: { renown: 321 } } });
    await user.click(button('Export to file'));
    expect(decodeSave(downloaded() ?? '')).toMatchObject({ ok: true, profile: { currencies: { renown: 321 } } });
    expect(document.body.textContent).not.toContain(AS_STORED);
  });

  it('exports the stored text exactly after a failed load, and says so', async () => {
    const user = userEvent.setup();
    await bind(new MemorySaveStore(BROKEN));
    expect(useProfileStore.getState().status).toBe('failed');
    render(<SaveOptions />);

    await screen.findByText(new RegExp(AS_STORED));
    await user.click(button('Export as text'));
    expect(textBox().value).toBe(BROKEN);
    await user.click(button('Export to file'));
    expect(downloaded()).toBe(BROKEN);
  });

  it('disables both exports, with the reason, when the stored save cannot be read', async () => {
    const store = new MemorySaveStore();
    store.load = () => Promise.reject(new Error('locked'));
    await bind(store);
    render(<SaveOptions />);
    await act(async () => undefined);

    await expectDisabled('The stored save can’t be read, so there is nothing to back up.');
    expect(document.body.textContent).not.toContain(AS_STORED);
  });

  it('waits for the load, and switches to the stored text if it fails while Options is open', async () => {
    const user = userEvent.setup();
    const reads: ((text: string) => void)[] = [];
    const store = new MemorySaveStore();
    store.load = () => new Promise<string>((resolve) => reads.push(resolve));
    let loaded: Promise<void> = Promise.resolve();
    act(() => void (loaded = bindSaveStore(store, { target: quiet }).loaded));
    render(<SaveOptions />);
    await expectDisabled('Still loading your save.');

    await act(async () => {
      reads[0]?.(BROKEN);
      await loaded;
    });
    await expectDisabled('Reading the stored save.');

    await act(async () => reads[1]?.(BROKEN));
    await user.click(button('Export as text'));
    expect(textBox().value).toBe(BROKEN);
  });

  it('goes back to the profile after an import, ignoring a stored read still on its way', async () => {
    const user = userEvent.setup();
    const reads: ((text: string) => void)[] = [];
    const store = new MemorySaveStore();
    // Only the second read, the one Options makes, is held back.
    let calls = 0;
    store.load = () => (++calls === 2 ? new Promise((resolve) => reads.push(resolve)) : Promise.resolve(BROKEN));
    await bind(store);
    render(<SaveOptions />);

    await act(async () => void (await useProfileStore.getState().importSave(encodeSave(rich(), 5))));
    await act(async () => reads[0]?.(BROKEN));

    expect(document.body.textContent).not.toContain(AS_STORED);
    await user.click(button('Export to file'));
    expect(decodeSave(downloaded() ?? '')).toMatchObject({ ok: true, profile: { currencies: { renown: 321 } } });
  });
});
