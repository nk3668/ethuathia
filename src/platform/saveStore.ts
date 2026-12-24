/**
 * Where the save string lives (docs/ARCHITECTURE.md §6.5). Every backend is local: the game is
 * offline only, so nothing here may reach the network.
 *
 * - `MemorySaveStore`: in memory, for tests and as a fallback when no storage is available.
 * - `IndexedDbSaveStore`: the browser's IndexedDB, for the dev browser tab.
 * - `TauriSaveStore`: `save.json` in the desktop app data folder via Tauri backend commands.
 *
 * A save the game couldn't load is copied aside before it is replaced (ETH-309). The browser keeps
 * the copy in IndexedDB under a second key. So does the desktop app, in its webview's IndexedDB,
 * which is kept on disk between launches: the backend commands only handle `save.json`.
 */
import { invokeTauri, isTauriRuntime } from './tauri';
import type { TauriInvoker } from './tauri';

export interface SaveStore {
  /** A short name for the Options screen, e.g. "browser storage". */
  readonly label: string;
  /** The saved string, or `null` if nothing has been saved yet. */
  load(): Promise<string | null>;
  save(data: string): Promise<void>;
  /** Deletes the save. The kept original stays. */
  clear(): Promise<void>;
  /** Keeps a copy of a save that couldn't be loaded, replacing any earlier one. Rejects if it isn't kept. */
  keepOriginal(data: string): Promise<void>;
  /** The kept copy, or `null` if there is none. */
  loadOriginal(): Promise<string | null>;
}

export class MemorySaveStore implements SaveStore {
  readonly label = 'memory (not kept after closing)';
  data: string | null;
  original: string | null = null;

  constructor(initial: string | null = null) {
    this.data = initial;
  }

  load(): Promise<string | null> {
    return Promise.resolve(this.data);
  }

  save(data: string): Promise<void> {
    this.data = data;
    return Promise.resolve();
  }

  clear(): Promise<void> {
    this.data = null;
    return Promise.resolve();
  }

  keepOriginal(data: string): Promise<void> {
    this.original = data;
    return Promise.resolve();
  }

  loadOriginal(): Promise<string | null> {
    return Promise.resolve(this.original);
  }
}

const DB_VERSION = 1;
const OBJECT_STORE = 'saves';
const ORIGINAL_KEY = 'original';

/** One save string under a fixed key in an IndexedDB object store. */
export class IndexedDbSaveStore implements SaveStore {
  readonly label = 'browser storage';
  private db: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly factory: IDBFactory = indexedDB,
    private readonly dbName = 'ethuathia',
    private readonly key = 'profile',
  ) {}

  async load(): Promise<string | null> {
    const value = await this.request('readonly', (store) => store.get(this.key));
    return typeof value === 'string' ? value : null;
  }

  async save(data: string): Promise<void> {
    await this.request('readwrite', (store) => store.put(data, this.key));
  }

  async clear(): Promise<void> {
    await this.request('readwrite', (store) => store.delete(this.key));
  }

  async keepOriginal(data: string): Promise<void> {
    // `strict` waits for the disk, since the save this copies is about to be overwritten.
    await this.request('readwrite', (store) => store.put(data, ORIGINAL_KEY), { durability: 'strict' });
    if ((await this.loadOriginal()) !== data) throw new Error('The copy did not read back.');
  }

  async loadOriginal(): Promise<string | null> {
    const value = await this.request('readonly', (store) => store.get(ORIGINAL_KEY));
    return typeof value === 'string' ? value : null;
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = this.factory.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(OBJECT_STORE)) req.result.createObjectStore(OBJECT_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Could not open the save database.'));
      req.onblocked = () => reject(new Error('The save database is blocked by another open copy of the game.'));
    }).catch((error: unknown) => {
      this.db = null;
      throw error;
    });
    return this.db;
  }

  /** Runs one request in its own transaction and resolves when the transaction commits. */
  private async request(
    mode: IDBTransactionMode,
    make: (store: IDBObjectStore) => IDBRequest,
    options?: IDBTransactionOptions,
  ): Promise<unknown> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OBJECT_STORE, mode, options);
      const req = make(tx.objectStore(OBJECT_STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error ?? new Error('The save database failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('The save was cancelled.'));
    });
  }
}

/** Saves to `save.json` in the app data folder through Tauri backend commands (docs/ARCHITECTURE.md §8.4). */
export class TauriSaveStore implements SaveStore {
  readonly label = 'app data folder';

  constructor(
    private readonly invoke: TauriInvoker = invokeTauri,
    /** Where the kept original goes: the webview's IndexedDB, or `null` without one. */
    private readonly originals: IndexedDbSaveStore | null = typeof indexedDB === 'undefined' ? null : new IndexedDbSaveStore(indexedDB),
  ) {}

  async load(): Promise<string | null> {
    const value = await this.invoke<string | null>('load_save');
    return typeof value === 'string' ? value : null;
  }

  async save(data: string): Promise<void> {
    await this.invoke('write_save', { data });
  }

  async clear(): Promise<void> {
    await this.invoke('clear_save');
  }

  async keepOriginal(data: string): Promise<void> {
    if (!this.originals) throw new Error('This system has no storage for the copy.');
    await this.originals.keepOriginal(data);
  }

  loadOriginal(): Promise<string | null> {
    return this.originals ? this.originals.loadOriginal() : Promise.resolve(null);
  }
}

/**
 * The backend for this environment: `TauriSaveStore` inside Tauri, `IndexedDbSaveStore` when the
 * browser has IndexedDB, otherwise `MemorySaveStore`.
 */
export function createSaveStore(): SaveStore {
  if (isTauriRuntime()) return new TauriSaveStore();
  if (typeof indexedDB !== 'undefined') return new IndexedDbSaveStore(indexedDB);
  return new MemorySaveStore();
}
