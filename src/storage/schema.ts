import type {
  CleanKey,
  ExerciseProgress,
  FinishedGo,
  FinishedLickGo,
  LickDay,
  LickProgress,
  LicksProgress,
  LickStep,
  PlayedGo,
  Practice,
  Progress,
  Run,
  ShapeProgress,
  Topic,
} from '../progress/types.ts';
import { bool, boxId, date, exerciseId, list, object, oneOf, orNull, record, result, tempo, text, UnreadableError, whole } from './readers.ts';
import { fromVersionTwo } from './versionTwo.ts';

export { UnreadableError } from './readers.ts';

/**
 * Saved data carries a version. To change the format:
 * 1. Add one to CURRENT_VERSION and update the readers below.
 * 2. Add migrations[old version], which turns that version's data into the next one's.
 * 3. Keep the old fixtures in storage.test.ts and add a new one. Never edit an old migration.
 */
export const CURRENT_VERSION = 4;

type Migration = (progress: unknown) => unknown;
const migrations: Record<number, Migration> = {
  // How this works arrived. Nobody had seen it, whatever they had played.
  1: (progress) => ({ ...(progress as object), explained: [] }),
  // Results are kept for each shape, not for each shape in each key.
  2: fromVersionTwo,
  // Licks arrived. Everything else stays exactly as it was.
  3: (progress) => ({
    ...(progress as object),
    licks: { each: {}, chosen: null, waiting: [], goCount: 0, today: null, last: null },
  }),
};

export interface Saved {
  version: number;
  progress: unknown;
}

export function migrate(saved: unknown, steps = migrations, current = CURRENT_VERSION): unknown {
  const { version, progress } = object(saved, 'saved data');
  const from = whole(version, 'version', 1);
  if (from > current) throw new UnreadableError('newer', `Version ${from} is newer than this app`);
  let data = progress;
  for (let v = from; v < current; v++) {
    const step = steps[v];
    if (!step) throw new UnreadableError('invalid', `No migration from version ${v}`);
    try {
      data = step(data);
    } catch (error) {
      if (error instanceof UnreadableError) throw error;
      throw new UnreadableError('invalid', `Migration from version ${v} failed: ${String(error)}`);
    }
  }
  return data;
}

const isNewer = (saved: unknown): boolean => {
  const version = (saved as Partial<Saved> | null | undefined)?.version;
  return typeof version === 'number' && version > CURRENT_VERSION;
};

/** Throws if saved data is from a newer version of the app, which this one must never write over. */
export function refuseNewer(saved: unknown): void {
  if (isNewer(saved)) throw new UnreadableError('newer', 'Saved by a newer version of the app');
}

/** Whether this is the refusal to touch data from a newer version. */
export const isNewerError = (error: unknown): boolean => error instanceof UnreadableError && error.reason === 'newer';

/** Whether saved data is from an older version of the app. */
export const isOld = (saved: unknown): boolean => (saved as Saved).version < CURRENT_VERSION;

/** Migrates and checks saved data. Throws UnreadableError rather than guess. */
export const readSaved = (saved: unknown): Progress => readProgress(migrate(saved));

export const toSaved = (progress: Progress): Saved => ({ version: CURRENT_VERSION, progress });

// Readers. Each copies only the fields it knows and checks them on the way.

function topic(value: unknown): Topic {
  return value === 'sitsOnTheSix' || value === 'newNames' || value === 'yourLick' ? value : exerciseId(value);
}

function cleanKey(value: unknown): CleanKey {
  const clean = object(value, 'clean key');
  return { key: text(clean.key, 'key'), date: date(clean.date) };
}

function exerciseProgress(value: unknown): ExerciseProgress {
  const e = object(value, 'exercise progress');
  return {
    nextTempo: tempo(e.nextTempo),
    nearlies: whole(e.nearlies, 'nearlies', 0, 1),
    cleanKeys: list(e.cleanKeys, 'clean keys').map(cleanKey),
    bestClean: orNull(e.bestClean, tempo),
  };
}

function shapeProgress(value: unknown): ShapeProgress {
  const s = object(value, 'shape progress');
  return {
    showing: bool(s.showing, 'showing'),
    pattern: text(s.pattern, 'pattern'),
    keys: record(s.keys, 'keys', (go) => whole(go, 'last go', 1)),
    exercises: Object.fromEntries(
      Object.entries(object(s.exercises, 'exercises')).map(([id, e]) => [exerciseId(id), exerciseProgress(e)]),
    ),
    masteredBefore: bool(s.masteredBefore, 'mastered before'),
  };
}

function playedGo(value: unknown): PlayedGo {
  const go = object(value, 'go');
  return {
    shape: text(go.shape, 'shape'),
    key: text(go.key, 'key'),
    exercise: exerciseId(go.exercise),
    cleanKey: bool(go.cleanKey, 'clean key'),
  };
}

function practice(value: unknown): Practice {
  const p = object(value, 'practice');
  return {
    date: date(p.date),
    key: text(p.key, 'key'),
    pickedKey: bool(p.pickedKey, 'picked key'),
    shape: text(p.shape, 'shape'),
    visit: bool(p.visit, 'visit'),
    shapeFirst: bool(p.shapeFirst, 'shape first'),
    goes: list(p.goes, 'goes').map(playedGo),
    done: bool(p.done, 'done'),
  };
}

function run(value: unknown): Run {
  const r = object(value, 'run');
  return {
    shape: text(r.shape, 'shape'),
    day: date(r.day),
    played: date(r.played),
    quietDays: whole(r.quietDays, 'quiet days'),
    moved: bool(r.moved, 'moved'),
  };
}

function finishedGo(value: unknown): FinishedGo {
  const go = object(value, 'last go');
  return {
    box: boxId(go.box),
    exercise: exerciseId(go.exercise),
    tempo: tempo(go.tempo),
    shapeShown: bool(go.shapeShown, 'shape shown'),
    result: result(go.result),
    date: date(go.date),
  };
}

const RATED = ['bass', 'drums'] as const;
const lickId = (value: unknown) => text(value, 'lick');

const lickStep = (value: unknown): LickStep =>
  typeof value === 'number' ? whole(value, 'bar') : oneOf(['hear', ...RATED] as const, value, 'step');

function lickProgress(value: unknown): LickProgress {
  const l = object(value, 'lick progress');
  return {
    step: lickStep(l.step),
    bars: list(l.bars, 'bars').map((bar) => whole(bar, 'bar')),
    bassDone: bool(l.bassDone, 'bass done'),
    loopTempo: tempo(l.loopTempo),
    nextTempo: tempo(l.nextTempo),
    nearlies: whole(l.nearlies, 'nearlies', 0, 1),
    bestBass: orNull(l.bestBass, tempo),
    bestDrums: orNull(l.bestDrums, tempo),
    cleanDays: list(l.cleanDays, 'clean days').map(date),
    key: text(l.key, 'key'),
    lastGo: whole(l.lastGo, 'last go', 1),
    run: orNull(l.run, (value) => {
      const r = object(value, 'run');
      return { day: date(r.day), quietDays: whole(r.quietDays, 'quiet days'), moved: bool(r.moved, 'moved') };
    }),
  };
}

function lickDay(value: unknown): LickDay {
  const d = object(value, 'lick day');
  return {
    date: date(d.date),
    lick: lickId(d.lick),
    visit: bool(d.visit, 'visit'),
    played: bool(d.played, 'played'),
    goes: list(d.goes, 'goes').map((step) => oneOf(RATED, step, 'step')),
    done: bool(d.done, 'done'),
  };
}

function finishedLickGo(value: unknown): FinishedLickGo {
  const go = object(value, 'last lick go');
  return {
    lick: lickId(go.lick),
    key: text(go.key, 'key'),
    step: oneOf(RATED, go.step, 'step'),
    tempo: tempo(go.tempo),
    notesShown: bool(go.notesShown, 'notes shown'),
    result: result(go.result),
    date: date(go.date),
  };
}

function licksProgress(value: unknown): LicksProgress {
  const l = object(value, 'licks');
  return {
    each: record(l.each, 'each lick', lickProgress),
    chosen: orNull(l.chosen, lickId),
    waiting: list(l.waiting, 'waiting licks').map(lickId),
    goCount: whole(l.goCount, 'lick go count'),
    today: orNull(l.today, lickDay),
    last: orNull(l.last, (value) => {
      const last = object(value, 'last lick');
      const before = object(last.before, 'before');
      return {
        go: finishedLickGo(last.go),
        before: {
          goCount: whole(before.goCount, 'lick go count'),
          today: orNull(before.today, lickDay),
          lick: orNull(before.lick, lickProgress),
        },
      };
    }),
  };
}

const keyList = (value: unknown) => [...new Set(list(value, 'filled keys').map((key) => text(key, 'key')))];

function readProgress(value: unknown): Progress {
  const p = object(value, 'progress');
  return {
    explained: [...new Set(list(p.explained, 'explained').map(topic))],
    hadOldNames: bool(p.hadOldNames, 'had old names'),
    goCount: whole(p.goCount, 'go count'),
    practiceDays: whole(p.practiceDays, 'practice days'),
    lastPractised: orNull(p.lastPractised, date),
    shapes: record(p.shapes, 'shapes', shapeProgress),
    filledKeys: keyList(p.filledKeys),
    chosenShape: orNull(p.chosenShape, (shape) => text(shape, 'chosen shape')),
    waitingShapes: list(p.waitingShapes, 'waiting shapes').map((shape) => text(shape, 'waiting shape')),
    run: orNull(p.run, run),
    practice: orNull(p.practice, practice),
    last: orNull(p.last, (value) => {
      const last = object(value, 'last');
      const before = object(last.before, 'before');
      return {
        go: finishedGo(last.go),
        before: {
          practiceDays: whole(before.practiceDays, 'practice days'),
          lastPractised: orNull(before.lastPractised, date),
          filledKeys: keyList(before.filledKeys),
          run: orNull(before.run, run),
          practice: practice(before.practice),
          shape: orNull(before.shape, shapeProgress),
        },
      };
    }),
    licks: licksProgress(p.licks),
  };
}
