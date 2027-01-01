import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { BoxId, ExerciseId } from '../data/types.ts';
import { chooseKey, startPractice, todaysPractice } from '../progress/practice.ts';
import { applyResult, isMastered, isShowing, nextPattern, nextTempo } from '../progress/rules.ts';
import { randomDays, randomLicks } from '../progress/play.testing.ts';
import { heardLick, todaysLick } from '../progress/licks.ts';
import { noLicks, noProgress, type Progress } from '../progress/types.ts';
import { makeBackup, readBackup } from './backup.ts';
// Weeks of practice, written by the two live versions themselves. Never edit these.
import lastOfOne from './fixtures/version-1.json';
import lastOfTwo from './fixtures/version-2.json';
import lastOfThree from './fixtures/version-3.json';
import { CURRENT_VERSION, migrate, readSaved, toSaved, UnreadableError } from './schema.ts';
import { loadProgress, replaceProgress, setAsideAndStartFresh, updateProgress } from './store.ts';

const clean = (date: string, box: BoxId = 'major:G') => (p: Progress) => {
  const ready = startPractice(c, p, date);
  return applyResult(c, ready, ready.practice!, { box, exercise: 'anyStart', tempo: 100, shapeShown: false, result: 'clean', date });
};
const some = clean('2026-03-02', 'major:D')(clean('2026-03-01')(noProgress()));

/** Exactly what version 1 of the app writes after one go. Never edit it: it stands for data on a real phone. */
const VERSION_1 = `{"version":1,"progress":{"goCount":1,"practiceDays":1,"lastPractised":"2026-03-01","boxes":{"home:G":
{"showing":false,"lastGo":1,"pattern":"A","exercises":{"anyStart":{"nextTempo":100,"nearlies":0,"cleanDays":["2026-03-01"],
"bestClean":100}}}},"practice":{"date":"2026-03-01","box":"home:G","goes":[{"exercise":"anyStart","result":"clean",
"countedClean":true}],"done":false},"last":{"go":{"box":"home:G","exercise":"anyStart","tempo":100,"shapeShown":false,
"result":"clean","date":"2026-03-01"},"before":{"practiceDays":0,"lastPractised":null,"practice":null,"box":null}}}}`;

/** The same, from version 2, after How this works for Any start. Never edit it either. */
const VERSION_2 = VERSION_1.replace('{"version":1,"progress":{', '{"version":2,"progress":{"explained":["anyStart"],');

/** What both become. Weeks of results are in the fixtures. */
const BOTH: Progress = {
  explained: [],
  hadOldNames: true,
  goCount: 1,
  practiceDays: 1,
  lastPractised: '2026-03-01',
  shapes: {
    major: {
      showing: false,
      pattern: 'A',
      keys: { G: 1 },
      exercises: {
        anyStart: { nextTempo: 100, nearlies: 0, cleanKeys: [{ key: 'G', date: '2026-03-01' }], bestClean: 100 },
      },
      masteredBefore: false,
    },
  },
  filledKeys: [],
  chosenShape: null,
  waitingShapes: [],
  run: null,
  practice: null,
  last: null,
  licks: { each: {}, chosen: null, waiting: [], goCount: 0, today: null, last: null },
};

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
/** Old records the store has put to one side, by what their name starts with. */
const kept = async (start: string) => {
  const names = ((await raw(null)) as string[]).filter((name) => name.startsWith(start));
  return Promise.all(names.map((name) => raw(name)));
};
const fullPhone = () =>
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  vi.restoreAllMocks();
});

describe('versions', () => {
  it('reads version 1 data, with How this works still to come', () => {
    expect(readSaved(JSON.parse(VERSION_1))).toEqual(BOTH);
  });
  it('reads version 2 data', () => {
    expect(readSaved(JSON.parse(VERSION_2))).toEqual({ ...BOTH, explained: ['anyStart'] });
  });
  it('reads its own data as it is', () => {
    expect(readSaved(JSON.parse(JSON.stringify(toSaved(some))))).toEqual(some);
  });
  it('has nothing to announce to someone who never finished a go', () => {
    const empty = { goCount: 0, practiceDays: 0, lastPractised: null, boxes: {}, practice: null, last: null };
    expect(readSaved({ version: 1, progress: empty })).toEqual(noProgress());
    const setUp = { showing: true, lastGo: 0, pattern: 'A', exercises: {} };
    expect(readSaved({ version: 1, progress: { ...empty, boxes: { 'home:A': setUp } } })).toEqual(noProgress());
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

/** What was in an old record, worked out here and not by the app. */
interface OldBox { showing: boolean; lastGo: number; pattern: string; exercises: Partial<Record<ExerciseId, { nextTempo: number; cleanDays: string[]; bestClean: number | null }>> }
const OLD = { major: 'home', minor: 'basement', majorFromTwo: 'nextDoor' };
const EXERCISES: ExerciseId[] = ['anyStart', 'anyOrder', 'inASong'];

describe.each([
  ['the first release', lastOfOne],
  ['the second release', lastOfTwo],
])('weeks of results from %s', (_, saved) => {
  const old = saved.progress as unknown as { boxes: Record<string, OldBox>; goCount: number; practiceDays: number; lastPractised: string; explained?: string[] };
  const now = readSaved(saved);
  const boxesOf = (shape: string) =>
    Object.entries(old.boxes).filter(([id, box]) => id.startsWith(`${shape}:`) && box.lastGo > 0);

  it.each(Object.entries(OLD))('%s keeps everything it had', (shape, was) => {
    const boxes = boxesOf(was);
    if (boxes.length === 0) return expect(now.shapes[shape]).toBeUndefined();
    const mastered = boxes.some(([, box]) => EXERCISES.every((e) => (box.exercises[e]?.cleanDays.length ?? 0) >= 2));
    if (mastered) expect(isMastered(c, now, shape)).toBe(true);
    expect(now.shapes[shape]!.masteredBefore).toBe(mastered);
    for (const e of EXERCISES) {
      const played = boxes.flatMap(([id, box]) => (box.exercises[e] ? [{ key: id.split(':')[1]!, ...box.exercises[e] }] : []));
      const after = now.shapes[shape]!.exercises[e]!;
      const days = played.flatMap(({ key, cleanDays }) => cleanDays.map((date) => ({ key, date })));
      expect(after.cleanKeys).toHaveLength(Math.min(3, days.length));
      for (const clean of after.cleanKeys) expect(days).toContainEqual(clean);
      expect(after.bestClean).toBe(Math.max(...played.map((x) => x.bestClean ?? 0)) || null);
      expect(nextTempo(c, now, shape, e)).toBe(Math.max(...played.map((x) => x.nextTempo)));
    }
    expect(isShowing(c, now, shape)).toBe(!boxes.some(([, box]) => !box.showing));
    const last = boxes.sort(([, a], [, b]) => b.lastGo - a.lastGo)[0]![1];
    expect(nextPattern(c, now, shape)).toBe(shape === 'minor' ? 'A' : last.pattern);
    expect(now.shapes[shape]!.keys).toEqual(Object.fromEntries(boxes.map(([id, box]) => [id.split(':')[1]!, box.lastGo])));
  });

  it('keeps the days, the count and what was explained, and starts a fresh practice', () => {
    expect(now).toMatchObject({
      goCount: old.goCount,
      practiceDays: old.practiceDays,
      lastPractised: old.lastPractised,
      explained: old.explained ?? [],
      hadOldNames: true,
      practice: null,
      last: null,
    });
    expect(todaysPractice(c, now, old.lastPractised).goes).toEqual([]);
  });

  it('fills the keys that were earned', () => {
    const earned = boxesOf('home').filter(([, box]) => (box.exercises.anyOrder?.cleanDays.length ?? 0) > 0);
    expect([...now.filledKeys].sort()).toEqual(earned.map(([id]) => id.split(':')[1]!).sort());
    expect(earned.length).toBeGreaterThan(0);
  });

  it('is the same after being saved and read again', () => {
    expect(readSaved(JSON.parse(JSON.stringify(toSaved(now))))).toEqual(now);
  });
});

/** Every field a version 3 record has, listed by hand so nothing can go missing without a test saying so. */
const THREE_HAS = ['chosenShape', 'explained', 'filledKeys', 'goCount', 'hadOldNames', 'last', 'lastPractised', 'practice', 'practiceDays', 'run', 'shapes', 'waitingShapes'];

/** Before and after must match, field by field, with licks added beside them and nothing else. */
function expectUntouched(old: { version: number; progress: object }) {
  const before = JSON.stringify(old);
  const { licks, ...rest } = readSaved(old);
  expect(licks).toEqual(noLicks());
  expect(Object.keys(rest).sort()).toEqual(THREE_HAS);
  for (const name of THREE_HAS) expect([name, rest[name as keyof typeof rest]]).toEqual([name, old.progress[name as keyof object]]);
  expect(JSON.stringify(old)).toBe(before);
}

describe('results from the third release', () => {
  it('ten weeks of them come through exactly as they were', () => {
    expect(Object.keys(lastOfThree.progress).sort()).toEqual(THREE_HAS);
    expect(lastOfThree.progress).toMatchObject({ goCount: 441, practiceDays: 73 });
    expectUntouched(lastOfThree);
  });
  it('so do hundreds of made-up histories', () => {
    const starts = [noProgress(), readSaved(lastOfOne), readSaved(lastOfTwo), readSaved(lastOfThree)];
    for (let seed = 1; seed <= 400; seed++) {
      const { licks, ...three } = randomDays(seed, starts[seed % 4]!, 1 + (seed % 20));
      expect(licks).toEqual(noLicks());
      expectUntouched(JSON.parse(JSON.stringify({ version: 3, progress: three })));
    }
  });
  it('and the player carries on where they left off', () => {
    const { licks: _, ...before } = readSaved(lastOfThree);
    const now = readSaved(lastOfThree);
    const day = now.practice!.date;
    expect(todaysPractice(c, now, day)).toEqual(before.practice);
    expect(todaysLick(c, now, day)).toMatchObject({ lick: 'earlyBird', visit: false, done: false });
  });
  it('nothing done on a lick changes any of it', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const { licks: _, ...before } = readSaved(lastOfThree);
      const { licks, ...after } = randomLicks(seed, readSaved(lastOfThree), 12);
      expect(after).toEqual(before);
      expect(licks.goCount).toBeGreaterThan(0);
    }
  });
});

describe('results with licks', () => {
  it('come back exactly as they were, from the phone and from a backup', async () => {
    for (let seed = 1; seed <= 150; seed++) {
      const p = randomLicks(seed, readSaved(lastOfThree), 1 + (seed % 25));
      expect(readSaved(JSON.parse(JSON.stringify(toSaved(p))))).toEqual(p);
      if (seed % 10 === 0) expect(readBackup(c, await makeBackup(p).text()).progress).toEqual(p);
    }
  });
});

it('weeks of results give the shapes and keys a player would expect', () => {
  const one = readSaved(lastOfOne);
  // Any order: six clean days over G, A and D. Any start: three. In a song: one.
  expect(EXERCISES.map((e) => one.shapes.major!.exercises[e]!.cleanKeys.length)).toEqual([3, 3, 1]);
  expect([...one.filledKeys].sort()).toEqual(['A', 'D', 'G']);
  expect(todaysPractice(c, one, '2026-08-20')).toMatchObject({ key: 'Eb', shape: 'minor', visit: false });
  const two = readSaved(lastOfTwo);
  expect(c.shapes.filter(({ id }) => isMastered(c, two, id)).map((s) => s.name)).toEqual(['Major scale', 'Minor scale']);
  expect(todaysPractice(c, two, '2026-10-05')).toMatchObject({ shape: 'pentatonic', visit: false });
});

describe('converting a box', () => {
  const box = (change: Partial<OldBox> = {}): OldBox => ({ showing: false, lastGo: 1, pattern: 'B', exercises: {}, ...change });
  const exercise = (cleanDays: string[], change = {}) => ({ nextTempo: 80, nearlies: 1, cleanDays, bestClean: 80, ...change });
  const convert = (boxes: Record<string, OldBox>) =>
    readSaved({
      version: 2,
      progress: { explained: [], goCount: 9, practiceDays: 3, lastPractised: '2026-01-09', boxes, practice: null, last: null },
    });
  const passed = { anyStart: exercise(['2026-01-01', '2026-01-02']), anyOrder: exercise(['2026-01-01', '2026-01-02']), inASong: exercise(['2026-01-01', '2026-01-02']) };

  it('a mastered box masters its shape, though it has two days and not three', () => {
    const p = convert({ 'nextDoor:Gb': box({ exercises: passed }) });
    expect(isMastered(c, p, 'majorFromTwo')).toBe(true);
    expect(p.shapes.majorFromTwo!.exercises.anyStart!.cleanKeys).toEqual([
      { key: 'Gb', date: '2026-01-01' },
      { key: 'Gb', date: '2026-01-02' },
    ]);
    // Another shape's box fills no key.
    expect(p.filledKeys).toEqual([]);
  });
  it('a mastered Major scale box fills its key', () => {
    expect(convert({ 'home:E': box({ exercises: passed }) }).filledKeys).toEqual(['E']);
  });
  it('days from different keys add up to a mastered shape, even with no box mastered', () => {
    const days = (a: string, b: string) => ({ anyStart: exercise([a]), anyOrder: exercise([a]), inASong: exercise([b]) });
    const p = convert({
      'basement:A': box({ exercises: days('2026-01-01', '2026-01-01') }),
      'basement:D': box({ exercises: days('2026-01-02', '2026-01-03') }),
      'basement:G': box({ exercises: days('2026-01-04', '2026-01-04') }),
    });
    expect(isMastered(c, p, 'minor')).toBe(true);
    expect(p.shapes.minor!.masteredBefore).toBe(false);
  });
  it('is hidden if it was hidden in any key', () => {
    expect(convert({ 'basement:A': box({ showing: true }), 'basement:D': box() }).shapes.minor!.showing).toBe(false);
    expect(convert({ 'basement:A': box({ showing: true }), 'basement:G': box({ showing: true }) }).shapes.minor!.showing).toBe(true);
  });
  it('the Major scale stays hidden if it only showed for open strings', () => {
    expect(convert({ 'home:F': box({ showing: true }) }).shapes.major!.showing).toBe(false);
    expect(convert({ 'home:F': box({ showing: true }), 'home:G': box({ showing: true }) }).shapes.major!.showing).toBe(true);
  });
  it('the Minor scale starts its new song patterns from A, and the others carry on', () => {
    const p = convert({ 'basement:A': box({ pattern: 'C' }), 'home:G': box({ lastGo: 5, pattern: 'C' }), 'home:A': box({ lastGo: 2 }) });
    expect([nextPattern(c, p, 'minor'), nextPattern(c, p, 'major')]).toEqual(['A', 'C']);
  });
  it('refuses a box it does not know, rather than drop its results', () => {
    expect(() => convert({ 'attic:G': box() })).toThrow(UnreadableError);
    expect(() => convert({ 'home:H': box() })).toThrow(UnreadableError);
  });
});

describe('the store', () => {
  it.each([JSON.parse(VERSION_1), lastOfOne, lastOfTwo, lastOfThree])('converts an old record once, and keeps it as it was', async (old) => {
    await raw('progress', old);
    const loaded = await loadProgress();
    expect(loaded).toEqual(readSaved(old));
    expect(await raw('progress')).toEqual(toSaved(loaded));
    expect(await kept(`version-${old.version}`)).toEqual([old]);
    // The next open and the next save leave the copy alone.
    expect(await loadProgress()).toEqual(loaded);
    await updateProgress(clean('2026-12-01'));
    expect(await kept('version-')).toEqual([old]);
  });
  it('a conversion the phone cannot save still opens, and the old record is untouched', async () => {
    await raw('progress', lastOfTwo);
    const full = fullPhone();
    expect(await loadProgress()).toEqual(readSaved(lastOfTwo));
    full.mockRestore();
    expect(await raw(null)).toEqual(['progress']);
    expect(await raw('progress')).toEqual(lastOfTwo);
    // The next save does it, with the copy.
    await updateProgress(clean('2026-12-01'));
    expect(await raw('progress')).toMatchObject({ version: CURRENT_VERSION, progress: { goCount: lastOfTwo.progress.goCount + 1 } });
    expect(await kept('version-2')).toEqual([lastOfTwo]);
  });
  it.each([1, 2])('a conversion cut off at write %i leaves the old record as it was', async (writes) => {
    await raw('progress', lastOfOne);
    const put = IDBObjectStore.prototype.put;
    let count = 0;
    const cutOff = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      const request = put.apply(this, args);
      // The app is closed after this write is asked for, and before the phone has it all.
      if (++count === writes) this.transaction.abort();
      return request;
    });
    expect(await loadProgress()).toEqual(readSaved(lastOfOne));
    cutOff.mockRestore();
    expect(await raw(null)).toEqual(['progress']);
    expect(await raw('progress')).toEqual(lastOfOne);
    expect(await loadProgress()).toEqual(readSaved(lastOfOne));
    expect(await kept('version-1')).toEqual([lastOfOne]);
  });
  it('a conversion that fails is reported, and the old record is untouched', async () => {
    const broken = structuredClone(lastOfTwo) as { progress: { boxes: Record<string, unknown> } };
    broken.progress.boxes['home:G'] = { showing: 'yes' };
    await raw('progress', broken);
    await expect(loadProgress()).rejects.toThrow(UnreadableError);
    await expect(updateProgress(clean('2026-12-01'))).rejects.toThrow(UnreadableError);
    expect(await raw(null)).toEqual(['progress']);
    expect(await raw('progress')).toEqual(broken);
    // Restoring twice keeps it too.
    await replaceProgress(some);
    await replaceProgress(noProgress());
    expect(await kept('set-aside-')).toEqual([broken]);
  });
  it('starts empty and keeps every update', async () => {
    expect(await loadProgress()).toEqual(noProgress());
    await Promise.all([updateProgress(clean('2026-03-01')), updateProgress(clean('2026-03-02', 'major:D'))]);
    expect(await loadProgress()).toEqual(some);
  });
  it('changes nothing when a change throws', async () => {
    await replaceProgress(some);
    await expect(updateProgress(() => { throw new Error('no'); })).rejects.toThrow('no');
    expect(await loadProgress()).toEqual(some);
  });
  it('reports a failed write and keeps the old data', async () => {
    await replaceProgress(some);
    const full = fullPhone();
    await expect(updateProgress(clean('2026-04-01'))).rejects.toThrow('full');
    full.mockRestore();
    expect(await loadProgress()).toEqual(some);
  });
  it('leaves data it cannot read alone until the player starts fresh, then keeps a copy', async () => {
    const bad = { version: CURRENT_VERSION, progress: { goCount: 'lots' } };
    await raw('progress', bad);
    await expect(loadProgress()).rejects.toThrow(UnreadableError);
    await expect(updateProgress(clean('2026-03-01'))).rejects.toThrow(UnreadableError);
    expect(await raw('progress')).toEqual(bad);
    await setAsideAndStartFresh(new Date('2026-03-01T00:00:00Z'));
    expect(await loadProgress()).toEqual(noProgress());
    expect(await raw('set-aside-2026-03-01T00:00:00.000Z')).toEqual(bad);
  });
  it.each<[string, () => Promise<unknown>]>([
    ['opening', loadProgress],
    ['a save or a choice', () => updateProgress(clean('2026-12-01'))],
    ['a restore', () => replaceProgress(some)],
    ['starting fresh', () => setAsideAndStartFresh()],
  ])('%s leaves a record from a newer version untouched', async (_, act) => {
    // Once with something this version can read, and once with something it can't.
    for (const progress of [some, { licks: 'all of them' }]) {
      const newer = { version: CURRENT_VERSION + 1, progress };
      await raw('progress', newer);
      await expect(act()).rejects.toMatchObject({ name: 'UnreadableError', reason: 'newer' });
      expect(await raw('progress')).toEqual(newer);
      expect(await raw(null)).toEqual(['progress']);
    }
  });
  it('a newer version that saves during the conversion wins', async () => {
    await raw('progress', lastOfTwo);
    const newer = { version: CURRENT_VERSION + 1, progress: {} };
    const get = IDBObjectStore.prototype.get;
    let reads = 0;
    const between = vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, key) {
      // The second read is the conversion's own. By then the other page has saved.
      if (++reads === 2) this.put(newer, 'progress');
      return get.call(this, key);
    });
    await expect(loadProgress()).rejects.toMatchObject({ reason: 'newer' });
    between.mockRestore();
    expect(reads).toBe(2);
    expect(await raw(null)).toEqual(['progress']);
  });
  it('keeps what was there before a restore', async () => {
    await replaceProgress(some);
    await replaceProgress(noProgress());
    expect(await raw('before-restore')).toEqual(toSaved(some));
  });
});

describe('backups', () => {
  const now = new Date('2026-03-02T09:00:00Z');
  const file = (saved: object) => JSON.stringify({ app: 'lowdown', savedAt: now.toISOString(), ...saved });

  it('come back exactly as they were', async () => {
    const busy = chooseKey(c, some, '2026-03-02', 'Gb');
    expect(readBackup(c, await makeBackup(busy, now).text())).toEqual({ savedAt: now, progress: busy });
  });
  it.each([JSON.parse(VERSION_1), JSON.parse(VERSION_2), lastOfOne, lastOfTwo, lastOfThree])('from an older version are converted the same way', (old) => {
    expect(readBackup(c, file(old))).toEqual({ savedAt: now, progress: readSaved(old) });
  });

  const good = () => JSON.parse(file(toSaved(some)));
  type Loose = Record<string, any>;
  const change = (edit: (file: Loose) => void, from: () => Loose = good) => {
    const file = from();
    edit(file);
    return JSON.stringify(file);
  };
  const old = () => JSON.parse(file(JSON.parse(VERSION_2)));
  const licked = () => JSON.parse(file(toSaved(heardLick(c, some, { day: '2026-03-02', lick: 'earlyBird', key: 'D' }))));
  const anyStart = (f: Loose) => f.progress.shapes.major.exercises.anyStart;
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
    ['no shapes', change((f) => delete f.progress.shapes)],
    ['an unknown shape', change((f) => (f.progress.shapes.attic = f.progress.shapes.major))],
    ['an unknown shape for today', change((f) => (f.progress.practice.shape = 'attic'))],
    ['an unknown chosen shape', change((f) => (f.progress.chosenShape = 'attic'))],
    ['an unknown key', change((f) => f.progress.filledKeys.push('H'))],
    ['an unknown clean key', change((f) => (anyStart(f).cleanKeys[0].key = 'H'))],
    ['a tempo in words', change((f) => (anyStart(f).nextTempo = '100'))],
    ['a date that does not exist', change((f) => (anyStart(f).cleanKeys[0].date = '2026-02-31'))],
    ['an unknown exercise', change((f) => (f.progress.shapes.major.exercises.solo = {}))],
    ['no list of what was explained', change((f) => delete f.progress.explained)],
    ['something unknown explained', change((f) => (f.progress.explained = ['solo']))],
    ['an unknown result', change((f) => (f.progress.last.go.result = 'amazing'))],
    ['no licks', change((f) => delete f.progress.licks, licked)],
    ['an unknown lick', change((f) => (f.progress.licks.each.attic = f.progress.licks.each.earlyBird), licked)],
    ['an unknown lick for today', change((f) => (f.progress.licks.today.lick = 'attic'), licked)],
    ['an unknown chosen lick', change((f) => (f.progress.licks.chosen = 'attic'), licked)],
    ['an unknown waiting lick', change((f) => f.progress.licks.waiting.push('attic'), licked)],
    ['a bar the lick does not have', change((f) => f.progress.licks.each.earlyBird.bars.push(2), licked)],
    ['an unknown step', change((f) => (f.progress.licks.each.earlyBird.step = 'encore'), licked)],
    ['an unknown key for a lick', change((f) => (f.progress.licks.each.earlyBird.key = 'H'), licked)],
    ['a clean day that does not exist', change((f) => (f.progress.licks.each.earlyBird.cleanDays = ['2026-02-31']), licked)],
    ['an old one with no boxes', change((f) => delete f.progress.boxes, old)],
    ['an old one with an unknown box', change((f) => (f.progress.boxes['attic:G'] = f.progress.boxes['home:G']), old)],
    ['an old one with a tempo in words', change((f) => (f.progress.boxes['home:G'].exercises.anyStart.nextTempo = '100'), old)],
    ['an old one with a bad date', change((f) => (f.progress.boxes['home:G'].exercises.anyStart.cleanDays = ['2026-02-31']), old)],
  ])('refuses %s', (_, text) => {
    expect(() => readBackup(c, text)).toThrow(UnreadableError);
  });
  it('drops fields it does not know', () => {
    const text = change((f) => (f.progress.extra = 'x'));
    expect(readBackup(c, text).progress).toEqual(some);
  });
});
