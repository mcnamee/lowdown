import { noProgress, type Progress } from '../progress/types.ts';
import { isNewerError, isOld, readSaved, refuseNewer, toSaved } from './schema.ts';

const DB = 'lowdown';
const STORE = 'saved';
const PROGRESS = 'progress';
const BEFORE_RESTORE = 'before-restore';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Reads the saved record and lets `work` change the store, all in one transaction. Resolves only
 * once the phone confirms the write. Opens the database each time, because iOS can drop an open
 * connection while the app is in the background.
 *
 * Every read and write comes through here, so this is where a record from a newer version is refused.
 * An old page can be left open after the app updates, and it must never save over newer results.
 */
async function withSaved<T>(mode: IDBTransactionMode, work: (raw: unknown, store: IDBObjectStore) => T): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode, { durability: 'strict' });
      const store = tx.objectStore(STORE);
      const read = store.get(PROGRESS);
      let outcome: { value: T } | undefined;
      let error: unknown;
      read.onsuccess = () => {
        try {
          refuseNewer(read.result);
          outcome = { value: work(read.result, store) };
        } catch (thrown) {
          error = thrown;
          tx.abort();
        }
      };
      tx.oncomplete = () => (outcome ? resolve(outcome.value) : reject(new Error('Nothing was read')));
      tx.onabort = () => reject(error ?? tx.error ?? new Error('The save was cancelled'));
    });
  } finally {
    db.close();
  }
}

const read = (raw: unknown): Progress => (raw === undefined ? noProgress() : readSaved(raw));

/**
 * Writes the new record. If the one it replaces is from an older version, that one is kept as it was,
 * under a name of its own. Both happen in one transaction, so it is all or nothing.
 */
function put(store: IDBObjectStore, raw: unknown, progress: Progress): void {
  if (raw !== undefined && isOld(raw)) {
    store.put(raw, `version-${(raw as { version: number }).version}-${new Date().toISOString()}`);
  }
  store.put(toSaved(progress), PROGRESS);
}

/** Throws UnreadableError if there is data this app can't read. The data is left alone. */
export async function loadProgress(): Promise<Progress> {
  const { progress, old } = await withSaved('readonly', (raw) => ({ progress: read(raw), old: raw !== undefined && isOld(raw) }));
  if (!old) return progress;
  // Convert once, on the first open. If the phone can't save it now, the old record is still there to
  // read again next time, and the next save converts it.
  return updateProgress((converted) => converted).catch((error) => {
    // A newer version got there first.
    if (isNewerError(error)) throw error;
    return progress;
  });
}

/**
 * Changes the saved progress and returns the new version. Throws, changing nothing, if the save
 * fails or the old data can't be read.
 */
export const updateProgress = (change: (progress: Progress) => Progress): Promise<Progress> =>
  withSaved('readwrite', (raw, store) => {
    const next = change(read(raw));
    put(store, raw, next);
    return next;
  });

const setAsideName = (now = new Date()) => `set-aside-${now.toISOString()}`;

function isCurrent(raw: unknown): boolean {
  try {
    readSaved(raw);
    return !isOld(raw);
  } catch {
    return false;
  }
}

/** Puts a restored backup in place. Keeps what was there, in case it is ever needed. */
export const replaceProgress = (progress: Progress): Promise<Progress> =>
  withSaved('readwrite', (raw, store) => {
    // One that couldn't be read or converted may be the only copy, so a later restore mustn't replace it.
    if (raw !== undefined) store.put(raw, isCurrent(raw) ? BEFORE_RESTORE : setAsideName());
    store.put(toSaved(progress), PROGRESS);
    return progress;
  });

/** For when saved data is damaged and the player starts anyway. The old data is kept to one side. */
export const setAsideAndStartFresh = (now?: Date): Promise<Progress> =>
  withSaved('readwrite', (raw, store) => {
    if (raw !== undefined) store.put(raw, setAsideName(now));
    const fresh = noProgress();
    store.put(toSaved(fresh), PROGRESS);
    return fresh;
  });
