/** The save in IndexedDB, as the JSON text that export and import also use; the Album beside it. */
const DB = 'numebois';
const STORE = 'kv';
export const SAVE_KEY = 'numebois:save';
/** Apart from the save, written at every answer: the Album only changes with a new painting. */
export const ALBUM_KEY = 'numebois:album';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB indisponible'));
  });
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = action(transaction.objectStore(STORE));
        transaction.oncomplete = () => {
          db.close();
          resolve(request.result);
        };
        transaction.onerror = () => {
          db.close();
          reject(transaction.error ?? new Error('écriture impossible'));
        };
      }),
  );
}

export function readSave(): Promise<string | undefined> {
  return read(SAVE_KEY);
}

export function readAlbum(): Promise<string | undefined> {
  return read(ALBUM_KEY);
}

function read(key: string): Promise<string | undefined> {
  return run<unknown>('readonly', (store) => store.get(key)).then((value) =>
    typeof value === 'string' ? value : undefined,
  );
}

let writing: Promise<unknown> = Promise.resolve();
let trial = false;

/**
 * The parent's trial (#219): from now on nothing is written, neither the save nor the Album, until
 * the page reloads on them as they were.
 */
export function startTrial(): void {
  trial = true;
}

export function inTrial(): boolean {
  return trial;
}

/** Writes one after the other, so the last save always wins. */
export function writeSave(json: string): Promise<void> {
  return write(SAVE_KEY, json);
}

export function writeAlbum(json: string): Promise<void> {
  return write(ALBUM_KEY, json);
}

function write(key: string, json: string, keep = false): Promise<void> {
  if (trial) return Promise.resolve();
  const next = writing
    .catch(() => undefined)
    .then(() => run('readwrite', (store) => (keep ? store.add(json, key) : store.put(json, key))))
    .then(() => undefined);
  writing = next;
  return next;
}

/**
 * Keeps a save or an Album written by an older version beside it (`numebois:save:v5`), before the
 * game writes it upgraded; the first copy of a version stays.
 */
export function keepOriginal(key: string, json: string, version: number): Promise<void> {
  return write(`${key}:v${version}`, json, true).catch(() => undefined);
}

/** Asks the browser not to evict the save when space runs low. */
export function persistStorage(): void {
  void navigator.storage?.persist?.().catch(() => false);
}
