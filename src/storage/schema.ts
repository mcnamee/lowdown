import type { BoxId, ExerciseId } from '../data/types.ts';
import type { BoxProgress, ExerciseProgress, FinishedGo, LocalDate, Practice, Progress, Result } from '../progress/types.ts';

/**
 * Saved data carries a version. To change the format:
 * 1. Add one to CURRENT_VERSION and update the readers below.
 * 2. Add migrations[old version], which turns that version's data into the next one's.
 * 3. Keep the old fixtures in storage.test.ts and add a new one. Never edit an old migration.
 */
export const CURRENT_VERSION = 2;

type Migration = (progress: unknown) => unknown;
const migrations: Record<number, Migration> = {
  // How this works arrived. Nobody had seen it, whatever they had played.
  1: (progress) => ({ ...(progress as object), explained: [] }),
};

export interface Saved {
  version: number;
  progress: unknown;
}

export class UnreadableError extends Error {
  readonly reason: 'invalid' | 'newer';
  constructor(reason: 'invalid' | 'newer', detail: string) {
    super(detail);
    this.name = 'UnreadableError';
    this.reason = reason;
  }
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
      throw new UnreadableError('invalid', `Migration from version ${v} failed: ${String(error)}`);
    }
  }
  return data;
}

/** Migrates and checks saved data. Throws UnreadableError rather than guess. */
export const readSaved = (saved: unknown): Progress => readProgress(migrate(saved));

export const toSaved = (progress: Progress): Saved => ({ version: CURRENT_VERSION, progress });

// Readers. Each copies only the fields it knows and checks them on the way.

function fail(what: string): never {
  throw new UnreadableError('invalid', `Bad ${what}`);
}

function object(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(what);
  return value as Record<string, unknown>;
}

const list = (value: unknown, what: string): unknown[] => (Array.isArray(value) ? value : fail(what));

const whole = (value: unknown, what: string, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : fail(what);

const bool = (value: unknown, what: string): boolean => (typeof value === 'boolean' ? value : fail(what));

const oneOf = <T extends string>(options: readonly T[], value: unknown, what: string): T =>
  options.includes(value as T) ? (value as T) : fail(what);

// Wider than the app's own limits, so changing those never makes old data unreadable.
const tempo = (value: unknown): number => whole(value, 'tempo', 1, 400);

function date(value: unknown): LocalDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('date');
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value) ? value : fail('date');
}

const orNull = <T>(value: unknown, read: (value: unknown) => T): T | null => (value === null ? null : read(value));

const EXERCISES: readonly ExerciseId[] = ['anyStart', 'anyOrder', 'inASong'];
const RESULTS: readonly Result[] = ['clean', 'nearly', 'notYet'];
const exerciseId = (value: unknown) => oneOf(EXERCISES, value, 'exercise');
const result = (value: unknown) => oneOf(RESULTS, value, 'result');

// A practice needs a box the app can open, and boxes are only ever added, so this checks the form alone.
const boxId = (value: unknown): BoxId =>
  typeof value === 'string' && /^[A-Za-z]+:[A-Za-z]+$/.test(value) ? (value as BoxId) : fail('box');

function exerciseProgress(value: unknown): ExerciseProgress {
  const e = object(value, 'exercise progress');
  const cleanDays = list(e.cleanDays, 'clean days').map(date);
  if (new Set(cleanDays).size !== cleanDays.length) fail('clean days');
  return {
    nextTempo: tempo(e.nextTempo),
    nearlies: whole(e.nearlies, 'nearlies', 0, 1),
    cleanDays,
    bestClean: orNull(e.bestClean, tempo),
  };
}

function boxProgress(value: unknown): BoxProgress {
  const b = object(value, 'box progress');
  return {
    showing: bool(b.showing, 'showing'),
    lastGo: whole(b.lastGo, 'last go'),
    pattern: typeof b.pattern === 'string' ? b.pattern : fail('pattern'),
    exercises: Object.fromEntries(
      Object.entries(object(b.exercises, 'exercises')).map(([id, e]) => [exerciseId(id), exerciseProgress(e)]),
    ),
  };
}

function practice(value: unknown): Practice {
  const p = object(value, 'practice');
  return {
    date: date(p.date),
    box: boxId(p.box),
    goes: list(p.goes, 'goes').map((value) => {
      const go = object(value, 'go');
      return {
        exercise: exerciseId(go.exercise),
        result: result(go.result),
        countedClean: bool(go.countedClean, 'counted clean'),
      };
    }),
    done: bool(p.done, 'done'),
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

function readProgress(value: unknown): Progress {
  const p = object(value, 'progress');
  return {
    explained: [...new Set(list(p.explained, 'explained').map(exerciseId))],
    goCount: whole(p.goCount, 'go count'),
    practiceDays: whole(p.practiceDays, 'practice days'),
    lastPractised: orNull(p.lastPractised, date),
    boxes: Object.fromEntries(Object.entries(object(p.boxes, 'boxes')).map(([id, b]) => [boxId(id), boxProgress(b)])),
    practice: orNull(p.practice, practice),
    last: orNull(p.last, (value) => {
      const last = object(value, 'last');
      const before = object(last.before, 'before');
      return {
        go: finishedGo(last.go),
        before: {
          practiceDays: whole(before.practiceDays, 'practice days'),
          lastPractised: orNull(before.lastPractised, date),
          practice: orNull(before.practice, practice),
          box: orNull(before.box, boxProgress),
        },
      };
    }),
  };
}
