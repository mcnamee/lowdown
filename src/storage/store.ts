import { noProgress, type Progress } from '../progress/types.ts';
import { readSaved, toSaved } from './schema.ts';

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

/** Throws UnreadableError if there is data this app can't read. The data is left alone. */
export const loadProgress = (): Promise<Progress> => withSaved('readonly', read);

/**
 * Changes the saved progress and returns the new version. Throws, changing nothing, if the save
 * fails or the old data can't be read.
 */
export const updateProgress = (change: (progress: Progress) => Progress): Promise<Progress> =>
  withSaved('readwrite', (raw, store) => {
    const next = change(read(raw));
    store.put(toSaved(next), PROGRESS);
    return next;
  });

/** Puts a restored backup in place. Keeps what was there, in case it is ever needed. */
export const replaceProgress = (progress: Progress): Promise<Progress> =>
  withSaved('readwrite', (raw, store) => {
    if (raw !== undefined) store.put(raw, BEFORE_RESTORE);
    store.put(toSaved(progress), PROGRESS);
    return progress;
  });

/** For when saved data can't be read and the player starts anyway. The old data is kept to one side. */
export const setAsideAndStartFresh = (now = new Date()): Promise<Progress> =>
  withSaved('readwrite', (raw, store) => {
    if (raw !== undefined) store.put(raw, `set-aside-${now.toISOString()}`);
    const fresh = noProgress();
    store.put(toSaved(fresh), PROGRESS);
    return fresh;
  });
