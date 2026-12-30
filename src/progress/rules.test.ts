import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { DAY, day, goIn, withMastered } from './play.testing.ts';
import { changeResult, cleanKeys, isMastered, isShowing, marksDone, nextPattern, nextTempo, setShowing, undoResult } from './rules.ts';
import { localDate, noProgress, type FinishedGo, type Progress } from './types.ts';

type Turn = Partial<Omit<FinishedGo, 'box'>> & { shape?: ShapeId; key?: KeyId };
const play = (p: Progress, ...turns: Turn[]) =>
  turns.reduce(
    (now, { shape = 'major', key = 'G', exercise = 'anyStart', date = DAY, ...more }) => goIn(now, shape, key, exercise, date, more),
    p,
  );
const anyStart = (p: Progress) => p.shapes.major!.exercises.anyStart!;
const keysOf = (p: Progress, shape: ShapeId, exercise: ExerciseId) => cleanKeys(p, shape, exercise).map((k) => k.key).join(' ');

describe('tempo', () => {
  const next = (...turns: Turn[]) => nextTempo(c, play(noProgress(), ...turns), 'major', 'anyStart');

  it('starts at 70, 60 and 70', () => {
    expect(c.exercises.map((e) => nextTempo(c, noProgress(), 'major', e.id))).toEqual([70, 60, 70]);
  });
  it('Clean, hidden, below target: 10 faster, never past the target', () => {
    expect(next({ tempo: 70 })).toBe(80);
    expect(next({ tempo: 90 })).toBe(100);
    expect(next({ tempo: 95 })).toBe(100);
  });
  it('Clean, hidden, at or above target: the same', () => {
    expect(next({ tempo: 100 })).toBe(100);
    expect(next({ tempo: 120 })).toBe(120);
  });
  it('Clean, showing: the same tempo, then hidden', () => {
    const p = play(setShowing(c, noProgress(), 'major', true), { tempo: 70, shapeShown: true });
    expect(nextTempo(c, p, 'major', 'anyStart')).toBe(70);
    expect(isShowing(c, p, 'major')).toBe(false);
  });
  it('Nearly: the same once, slower the second time, then counts again from zero', () => {
    const n = { tempo: 80, result: 'nearly' } as const;
    expect(next(n)).toBe(80);
    expect(next(n, n)).toBe(70);
    expect(next(n, n, { ...n, tempo: 70 })).toBe(70);
    expect(next(n, n, { ...n, tempo: 70 }, { ...n, tempo: 70 })).toBe(60);
  });
  it('Clean and Not yet reset the Nearly count', () => {
    const n = { tempo: 80, result: 'nearly' } as const;
    expect(next(n, { tempo: 80 }, n)).toBe(80);
    expect(next(n, { tempo: 80, result: 'notYet' }, n)).toBe(80);
    expect(next(n, { tempo: 80, shapeShown: true }, n)).toBe(80);
  });
  it('Not yet: 10 slower, but never below 50', () => {
    expect(next({ tempo: 80, result: 'notYet' })).toBe(70);
    expect(next({ tempo: 50, result: 'notYet' })).toBe(50);
  });
  it('carries from key to key, but not to another exercise or shape', () => {
    const p = play(noProgress(), { tempo: 80, key: 'G' }, { tempo: 60, exercise: 'anyOrder', key: 'D' });
    expect(nextTempo(c, p, 'major', 'anyStart')).toBe(90);
    expect(nextTempo(c, p, 'major', 'anyOrder')).toBe(70);
    expect(nextTempo(c, p, 'major', 'inASong')).toBe(70);
    expect(nextTempo(c, p, 'minor', 'anyStart')).toBe(70);
  });
  it('still moves once an exercise has all its clean keys', () => {
    const p = play(withMastered(noProgress(), 'major'), { result: 'notYet' });
    expect(nextTempo(c, p, 'major', 'anyStart')).toBe(90);
  });
});

describe('clean keys', () => {
  it('need a different key and a different date each time', () => {
    const first = play(noProgress(), { key: 'G' });
    expect(cleanKeys(first, 'major', 'anyStart')).toEqual([{ key: 'G', date: DAY }]);
    expect(keysOf(play(first, { key: 'D' }), 'major', 'anyStart')).toBe('G');
    expect(keysOf(play(first, { key: 'G', date: day(1) }), 'major', 'anyStart')).toBe('G');
    expect(keysOf(play(first, { key: 'D', date: day(1) }), 'major', 'anyStart')).toBe('G D');
  });
  it('stop at three', () => {
    const p = play(noProgress(), ...['G', 'D', 'A', 'F'].map((key, i) => ({ key, date: day(i) })));
    expect(keysOf(p, 'major', 'anyStart')).toBe('G D A');
  });
  it('never come from a go with the shape showing, below target, or not Clean', () => {
    const p = play(noProgress(), { shapeShown: true }, { tempo: 90 }, { tempo: 120, result: 'nearly' }, { result: 'notYet' });
    expect(anyStart(p).cleanKeys).toEqual([]);
  });
  it('count above target, and in a key with open strings', () => {
    expect(keysOf(play(noProgress(), { tempo: 110, key: 'E' }), 'major', 'anyStart')).toBe('E');
  });
  it('are kept for each exercise by itself, with their own keys and days', () => {
    const p = play(noProgress(), { key: 'G' }, { key: 'D', exercise: 'anyOrder' }, { key: 'D', date: day(1) });
    expect([keysOf(p, 'major', 'anyStart'), keysOf(p, 'major', 'anyOrder')]).toEqual(['G D', 'D']);
    expect(marksDone(c, p, 'major')).toBe(3);
  });
  it('from version one can share a key, and new ones still need another', () => {
    const p = play(noProgress(), { key: 'G' });
    anyStart(p).cleanKeys.push({ key: 'G', date: day(1) });
    expect(keysOf(play(p, { key: 'G', date: day(2) }), 'major', 'anyStart')).toBe('G G');
    expect(keysOf(play(p, { key: 'A', date: day(2) }), 'major', 'anyStart')).toBe('G G A');
  });
  it('a phone date turned back is just another date', () => {
    const p = play(noProgress(), { key: 'G', date: day(5) }, { key: 'D', date: day(2) });
    expect(keysOf(p, 'major', 'anyStart')).toBe('G D');
  });
});

describe('mastered', () => {
  it('takes all three exercises, in three keys on three dates', () => {
    let p = noProgress();
    const turns = ['G', 'D', 'A'].flatMap((key, i) => c.exercises.map((e) => ({ exercise: e.id, key, date: day(i) })));
    turns.forEach((turn, i) => {
      p = play(p, { shape: 'minor', ...turn });
      expect(isMastered(c, p, 'minor')).toBe(i === turns.length - 1);
    });
    expect(marksDone(c, p, 'minor')).toBe(9);
    expect(isMastered(c, p, 'major')).toBe(false);
  });
  it('does not need the same keys or days for each exercise', () => {
    const at = (exercise: ExerciseId, keys: string, from: number) =>
      keys.split(' ').map((key, i) => ({ shape: 'blues', exercise, key, date: day(from + i) }));
    expect(isMastered(c, play(noProgress(), ...at('anyStart', 'G D A', 0), ...at('anyOrder', 'F C E', 5), ...at('inASong', 'B D F', 9)), 'blues')).toBe(true);
  });
  it('stays after a miss, while the tempo still drops', () => {
    const p = withMastered(noProgress(), 'minor');
    const after = play(p, { shape: 'minor', result: 'notYet', date: day(9) });
    expect(isMastered(c, after, 'minor')).toBe(true);
    expect(cleanKeys(after, 'minor', 'anyStart')).toEqual(cleanKeys(p, 'minor', 'anyStart'));
    expect(nextTempo(c, after, 'minor', 'anyStart')).toBe(90);
  });
  it('keeps the best clean tempo from hidden goes only', () => {
    const p = play(noProgress(), { tempo: 80 }, { tempo: 130, shapeShown: true }, { tempo: 70, key: 'D' }, { tempo: 90, result: 'nearly' });
    expect(anyStart(p).bestClean).toBe(80);
  });
});

describe('the key ring', () => {
  const order = { exercise: 'anyOrder' } as const;
  it('fills with the Major scale, Any order, Clean at 90, hidden', () => {
    expect(play(noProgress(), order).filledKeys).toEqual(['G']);
    expect(play(noProgress(), { ...order, tempo: 100, key: 'F' }).filledKeys).toEqual(['F']);
  });
  it.each<[string, Turn]>([
    ['another exercise', { exercise: 'anyStart' }],
    ['another shape', { shape: 'minor' }],
    ['below 90', { tempo: 80 }],
    ['the shape showing', { shapeShown: true }],
    ['Nearly', { result: 'nearly' }],
  ])('does not fill with %s', (_, turn) => {
    expect(play(noProgress(), { ...order, ...turn }).filledKeys).toEqual([]);
  });
  it('fills after the exercise has all its clean keys, and never empties', () => {
    const keys = c.keyOrder.map((key, i) => ({ ...order, key, date: day(i) }));
    const p = play(noProgress(), ...keys);
    expect(p.filledKeys).toEqual(c.keyOrder);
    expect(play(p, { ...order, result: 'notYet' }).filledKeys).toHaveLength(12);
    expect(play(p, order).filledKeys).toHaveLength(12);
  });
  it('fills more than one key in a day', () => {
    expect(play(noProgress(), order, { ...order, key: 'D' }).filledKeys).toEqual(['G', 'D']);
  });
});

describe('showing the shape', () => {
  it('starts hidden for the Major scale, and showing for the rest', () => {
    expect(c.shapes.filter(({ id }) => isShowing(c, noProgress(), id)).map((s) => s.name)).toEqual([
      'Minor scale',
      'Major pentatonic',
      'Blues scale',
      'Major from the 2',
      'Minor from the 3',
    ]);
  });
  it('stays until the first Clean in any exercise, then hides in every key and exercise', () => {
    const p = play(noProgress(), { shape: 'minor', tempo: 70, shapeShown: true, result: 'nearly' });
    expect(isShowing(c, p, 'minor')).toBe(true);
    const q = play(p, { shape: 'minor', exercise: 'anyOrder', tempo: 60, shapeShown: true });
    expect(isShowing(c, q, 'minor')).toBe(false);
    expect(isShowing(c, setShowing(c, q, 'minor', true), 'minor')).toBe(true);
  });
});

it('song patterns move on after each Clean only, for each shape: A, B, C, A', () => {
  let p = noProgress();
  const seen = [nextPattern(c, p, 'major')];
  for (const [i, result] of (['clean', 'nearly', 'notYet', 'clean', 'clean'] as const).entries()) {
    p = play(p, { exercise: 'inASong', result, key: c.keyOrder[i]! });
    seen.push(nextPattern(c, p, 'major'));
  }
  expect(seen.join('')).toBe('ABBBCA');
  expect(nextPattern(c, p, 'minor')).toBe('A');
});

describe('changing a result', () => {
  it('gives exactly what the new answer would have given', () => {
    const start = play(noProgress(), { tempo: 80 }, { shape: 'minor' });
    for (const exercise of ['anyOrder', 'inASong'] as const)
      for (const shape of ['major', 'minor'])
        for (const first of ['clean', 'nearly', 'notYet'] as const)
          for (const second of ['clean', 'nearly', 'notYet'] as const) {
            const turn = { exercise, shape, result: first };
            expect(changeResult(c, play(start, turn), second)).toEqual(play(start, { ...turn, result: second }));
          }
  });
  it('works on the very first go', () => {
    expect({ ...undoResult(c, play(noProgress(), {})), practice: null }).toEqual(noProgress());
  });
  it('can take back a mastered shape and a filled key', () => {
    const turns = ['G', 'D', 'A'].flatMap((key, i) =>
      (['anyStart', 'inASong', 'anyOrder'] as const).map((exercise) => ({ exercise, key, date: day(i) })),
    );
    const p = play(noProgress(), ...turns);
    expect([isMastered(c, p, 'major'), p.filledKeys]).toEqual([true, ['G', 'D', 'A']]);
    const q = changeResult(c, p, 'nearly');
    expect([isMastered(c, q, 'major'), q.filledKeys]).toEqual([false, ['G', 'D']]);
  });
});

it('never changes the progress it is given', () => {
  const p = withMastered(noProgress(), 'major');
  const copy = structuredClone(p);
  changeResult(c, play(p, { result: 'notYet' }), 'nearly');
  setShowing(c, p, 'major', true);
  expect(p).toEqual(copy);
});

it('uses the phone calendar for dates, not UTC', () => {
  expect(localDate(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
});
