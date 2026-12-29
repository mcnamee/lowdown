import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { applyResult } from '../progress/rules.ts';
import { noProgress, type Progress } from '../progress/types.ts';
import { makeBackup, readBackup } from './backup.ts';
import { migrate, readSaved, toSaved, UnreadableError } from './schema.ts';
import { loadProgress, replaceProgress, setAsideAndStartFresh, updateProgress } from './store.ts';

const clean = (date: string) => (p: Progress) =>
  applyResult(c, p, { box: 'home:G', exercise: 'anyStart', tempo: 100, shapeShown: false, result: 'clean', date });
const some = clean('2026-03-02')(clean('2026-03-01')(noProgress()));

/** Exactly what version 1 of the app writes. Never edit it: it stands for data on a real phone. */
const VERSION_1 = `{"version":1,"progress":{"goCount":1,"practiceDays":1,"lastPractised":"2026-03-01","boxes":{"home:G":
{"showing":false,"lastGo":1,"pattern":"A","exercises":{"anyStart":{"nextTempo":100,"nearlies":0,"cleanDays":["2026-03-01"],
"bestClean":100}}}},"practice":{"date":"2026-03-01","box":"home:G","goes":[{"exercise":"anyStart","result":"clean",
"countedClean":true}],"done":false},"last":{"go":{"box":"home:G","exercise":"anyStart","tempo":100,"shapeShown":false,
"result":"clean","date":"2026-03-01"},"before":{"practiceDays":0,"lastPractised":null,"practice":null,"box":null}}}}`;

async function raw(key: string | null, put?: unknown): Promise<unknown> {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const open = indexedDB.open('lowdown', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('saved');
    open.onsuccess = () => resolve(open.result);
  });
  const store = db.transaction('saved', 'readwrite').objectStore('saved');
  const request = key === null ? store.getAllKeys() : put === undefined ? store.get(key) : store.put(put, key);
  return new Promise((resolve) => {
    request.onsuccess = () => {
      db.close();
      resolve(request.result);
    };
  });
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('versions', () => {
  it('reads version 1 data', () => {
    expect(readSaved(JSON.parse(VERSION_1))).toEqual(clean('2026-03-01')(noProgress()));
  });
  it('runs each migration in order, from any old version', () => {
    const steps = {
      1: (p: unknown) => [...(p as string[]), 'one to two'],
      2: (p: unknown) => [...(p as string[]), 'two to three'],
    };
    expect(migrate({ version: 1, progress: [] }, steps, 3)).toEqual(['one to two', 'two to three']);
    expect(migrate({ version: 2, progress: [] }, steps, 3)).toEqual(['two to three']);
    expect(migrate({ version: 3, progress: [] }, steps, 3)).toEqual([]);
  });
  it('refuses newer data, a gap, and a migration that breaks', () => {
    expect(() => migrate({ version: 9, progress: {} })).toThrow(expect.objectContaining({ reason: 'newer' }));
    expect(() => migrate({ version: 1, progress: {} }, {}, 2)).toThrow(UnreadableError);
    const broken = { 1: () => { throw new Error('oops'); } };
    expect(() => migrate({ version: 1, progress: {} }, broken, 2)).toThrow(UnreadableError);
  });
});

describe('the store', () => {
  it('starts empty and keeps every update', async () => {
    expect(await loadProgress()).toEqual(noProgress());
    await Promise.all([updateProgress(clean('2026-03-01')), updateProgress(clean('2026-03-02'))]);
    expect(await loadProgress()).toEqual(some);
  });
  it('changes nothing when a change throws', async () => {
    await replaceProgress(some);
    await expect(updateProgress(() => { throw new Error('no'); })).rejects.toThrow('no');
    expect(await loadProgress()).toEqual(some);
  });
  it('reports a failed write and keeps the old data', async () => {
    await replaceProgress(some);
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await expect(updateProgress(clean('2026-04-01'))).rejects.toThrow('full');
    put.mockRestore();
    expect(await loadProgress()).toEqual(some);
  });
  it('leaves data it cannot read alone until the player starts fresh, then keeps a copy', async () => {
    const bad = { version: 1, progress: { goCount: 'lots' } };
    await raw('progress', bad);
    await expect(loadProgress()).rejects.toThrow(UnreadableError);
    await expect(updateProgress(clean('2026-03-01'))).rejects.toThrow(UnreadableError);
    expect(await raw('progress')).toEqual(bad);
    await setAsideAndStartFresh(new Date('2026-03-01T00:00:00Z'));
    expect(await loadProgress()).toEqual(noProgress());
    expect(await raw('set-aside-2026-03-01T00:00:00.000Z')).toEqual(bad);
  });
  it('keeps what was there before a restore', async () => {
    await replaceProgress(some);
    await replaceProgress(noProgress());
    expect(await raw('before-restore')).toEqual(toSaved(some));
  });
});

describe('backups', () => {
  const now = new Date('2026-03-02T09:00:00Z');
  it('come back exactly as they were', async () => {
    const backup = readBackup(c, await makeBackup(some, now).text());
    expect(backup).toEqual({ savedAt: now, progress: some });
  });

  const good = () => JSON.parse(JSON.stringify({ app: 'lowdown', savedAt: now.toISOString(), ...toSaved(some) }));
  type Loose = Record<string, any>;
  const change = (edit: (file: Loose) => void) => {
    const file = good();
    edit(file);
    return JSON.stringify(file);
  };
  it.each<[string, string]>([
    ['empty', ''],
    ['a photo', '\u0089PNG'],
    ['cut short', JSON.stringify(good()).slice(0, 200)],
    ['null', 'null'],
    ['a list', '[]'],
    ['another app', change((f) => (f.app = 'other'))],
    ['no date', change((f) => delete f.savedAt)],
    ['no version', change((f) => delete f.version)],
    ['a newer version', change((f) => (f.version = 99))],
    ['no progress', change((f) => delete f.progress)],
    ['no boxes', change((f) => delete f.progress.boxes)],
    ['an unknown box', change((f) => (f.progress.boxes['attic:G'] = f.progress.boxes['home:G']))],
    ['a tempo in words', change((f) => (f.progress.boxes['home:G'].exercises.anyStart.nextTempo = '100'))],
    ['a date that does not exist', change((f) => (f.progress.boxes['home:G'].exercises.anyStart.cleanDays[0] = '2026-02-31'))],
    ['one date counted twice', change((f) => (f.progress.boxes['home:G'].exercises.anyStart.cleanDays = ['2026-03-01', '2026-03-01']))],
    ['an unknown exercise', change((f) => (f.progress.boxes['home:G'].exercises.solo = {}))],
    ['an unknown result', change((f) => (f.progress.last.go.result = 'amazing'))],
  ])('refuses %s', (_, text) => {
    expect(() => readBackup(c, text)).toThrow(UnreadableError);
  });
  it('drops fields it does not know', () => {
    const text = change((f) => (f.progress.extra = 'x'));
    expect(readBackup(c, text).progress).toEqual(some);
  });
});
